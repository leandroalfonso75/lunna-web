<script setup lang="ts">
import { onMounted, ref, watchEffect } from 'vue'
import CancelSubscription from '../components/billing/CancelSubscription.vue'
import CardForm from '../components/billing/CardForm.vue'
import DeleteAccount from '../components/settings/DeleteAccount.vue'
import { useToast } from '../composables/useToast'
import { apiErrorMessage } from '../lib/apiErrors'
import { usePageHeader } from '../composables/usePageHeader'
import { brl, cycleLabel, dateBR } from '../lib/subscription'
import { useSessionStore } from '../stores/session'
import type { Plan, Subscription, SubscriptionPayment } from '../types/api'

/**
 * Assinatura da empresa: situação, plano, ciclo e preço, fim do teste. Abre mesmo com a assinatura inativa (é para onde
 * o Lunna manda quando o teste venceu ou a conta foi bloqueada). Pagamento só com cartão de crédito, pelo Asaas:
 * o administrador cadastra ou troca o cartão aqui; a primeira cobrança é no fim do teste (ou na hora, se já acabou).
 * No fim, para administradores, a área "Excluir conta" (a mesma do fim de Configurações › Empresa).
 */
const { $api } = useNuxtApp()
const session = useSessionStore()
const auth = useAuth()
const settingsApi = useSettings()

const subscription = ref<Subscription | null>(null)
const plan = ref<Plan | null>(null)
const payments = ref<SubscriptionPayment[]>([])
const billingConfigured = ref(false)
const toast = useToast()
const loading = ref(true)
const loadError = ref('')

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    apply(await ($api as (p: string) => Promise<SubscriptionResponse>)('/api/subscription'))
  } catch {
    loadError.value = 'Não foi possível carregar a assinatura agora. Tente de novo.'
  } finally {
    loading.value = false
  }
}

onMounted(load)

interface SubscriptionResponse { subscription: Subscription; plan: Plan; payments?: SubscriptionPayment[]; billing_configured?: boolean }

function apply(data: SubscriptionResponse) {
  subscription.value = data.subscription
  plan.value = data.plan
  payments.value = data.payments ?? []
  billingConfigured.value = data.billing_configured ?? false
  session.setSubscription(data.subscription)
}

// --- Cartão (cadastrar / trocar) ---------------------------------------------
const cardFormOpen = ref(false)
const savingCard = ref(false)
const cardError = ref('')

async function saveCard(data: Record<string, string>) {
  savingCard.value = true
  cardError.value = ''
  try {
    apply(await ($api as (p: string, o: Record<string, unknown>) => Promise<SubscriptionResponse>)('/api/subscription/card', { method: 'POST', body: data }))
    cardFormOpen.value = false
    toast.success(subscription.value?.status === 'active' ? 'Pagamento aprovado. Obrigado!' : 'Cartão cadastrado.')
  } catch (err) {
    cardError.value = apiErrorMessage(err, 'Não foi possível cadastrar o cartão agora. Confira os dados e tente de novo.')
  } finally {
    savingCard.value = false
  }
}

const refreshing = ref(false)
async function refreshStatus() {
  refreshing.value = true
  try {
    apply(await ($api as (p: string, o: Record<string, unknown>) => Promise<SubscriptionResponse>)('/api/subscription/refresh', { method: 'POST' }))
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível atualizar agora.'))
  } finally {
    refreshing.value = false
  }
}

const cancelling = ref(false)
async function cancelSubscription() {
  cancelling.value = true
  try {
    apply(await ($api as (p: string, o: Record<string, unknown>) => Promise<SubscriptionResponse>)('/api/subscription/cancel', { method: 'POST' }))
    toast.success('Assinatura cancelada. Nenhuma nova cobrança será feita.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível cancelar agora. Tente de novo.'))
  } finally {
    cancelling.value = false
  }
}

const PAYMENT_STATUS: Record<string, string> = {
  PENDING: 'Aguardando', CONFIRMED: 'Paga', RECEIVED: 'Paga', OVERDUE: 'Vencida', REFUNDED: 'Estornada',
  RECEIVED_IN_CASH: 'Paga', AWAITING_RISK_ANALYSIS: 'Em análise'
}

/** Quando será a próxima cobrança (para o texto do cartão). */
function nextChargeText(sub: Subscription): string {
  if (sub.status === 'trialing') return `A primeira cobrança de ${brl(sub.price)} será no fim do teste, em ${dateBR(sub.trial_ends_at)}.`
  if (sub.current_period_ends_at) return `Próxima cobrança de ${brl(sub.price)} em ${dateBR(sub.current_period_ends_at)}.`
  return ''
}

const header = usePageHeader()
watchEffect(() => {
  header.state.title = 'Assinatura'
  header.state.subtitle = ''
  header.state.sync = null
  header.state.generatedAt = null
  header.state.refreshing = false
  header.state.onRefresh = null
})
</script>

<template>
  <div class="page max-w-3xl space-y-6">
    <header>
      <h1 class="page-title">Assinatura</h1>
      <p class="page-subtitle">Plano, situação e pagamento da sua conta no Lunna.</p>
    </header>

    <div v-if="loading" class="card p-6 text-[15px] text-ink-2">Carregando…</div>

    <div v-else-if="loadError" class="card p-6 text-center" role="alert">
      <p class="text-[15px] text-danger">{{ loadError }}</p>
      <button type="button" class="btn-link mt-3" @click="load">Tentar de novo</button>
    </div>

    <template v-else-if="subscription">
      <div v-if="!subscription.access" role="alert" data-test="sem-acesso" class="card border-danger bg-danger-soft p-5 text-[15px] text-danger">
        <p class="font-semibold">
          {{ subscription.blocked ? 'Sua conta está bloqueada.' : subscription.status === 'canceled' ? 'Sua assinatura foi cancelada.' : 'Seu teste grátis terminou.' }}
        </p>
        <p class="mt-1">
          {{ subscription.blocked && subscription.blocked_reason ? `Motivo: ${subscription.blocked_reason}. ` : '' }}
          Seus dados continuam guardados.
          {{ !session.isAdmin ? 'Fale com o administrador da sua conta.'
            : subscription.blocked || !billingConfigured ? 'Fale com o suporte do Lunna para reativar a conta.'
              : 'Para reativar, pague com cartão logo abaixo.' }}
        </p>
      </div>

      <section class="card space-y-4 p-6" data-test="resumo-assinatura">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="section-title">{{ subscription.plan?.name ?? plan?.name ?? 'Lunna' }}</p>
            <p v-if="subscription.status === 'courtesy'" class="text-[15px] text-ink-2">Cortesia: todas as funções, sem limites.</p>
            <p v-else-if="subscription.plan" class="text-[15px] text-ink-2" data-test="plano-limites">
              Todas as funções · até {{ (subscription.plan.sales_limit ?? 0).toLocaleString('pt-BR') }} vendas por mês ·
              {{ (subscription.status === 'trialing' ? subscription.plan.trial_text_limit : subscription.plan.text_limit ?? 0).toLocaleString('pt-BR') }} gerações de texto por IA por mês<template v-if="subscription.plan.ml_accounts_limit"> · {{ subscription.plan.ml_accounts_limit === 1 ? '1 conta' : `até ${subscription.plan.ml_accounts_limit} contas` }} do Mercado Livre</template>
            </p>
            <p v-if="session.company?.ai_text_usage && !session.company.ai_text_usage.unlimited" class="mt-1 text-[14px]" data-test="uso-texto"
               :class="session.company.ai_text_usage.blocked ? 'text-danger' : session.company.ai_text_usage.warn ? 'text-warning' : 'text-ink-2'">
              IA de texto neste mês: {{ session.company.ai_text_usage.used }} de {{ session.company.ai_text_usage.limit }} gerações
            </p>
            <p v-if="subscription.founder_until" class="mt-1 text-[13px] text-ink-3">Preço de Cliente Colaborador até {{ dateBR(subscription.founder_until) }}; a renovação segue o preço anual normal da época.</p>
            <p v-if="subscription.sales?.notice" class="mt-2 rounded-card bg-warning-soft px-3 py-2 text-[13px] text-ink" data-test="aviso-vendas">
              Suas vendas passaram do limite do plano por {{ subscription.sales.over_months }} meses seguidos ({{ subscription.sales.last_month?.toLocaleString('pt-BR') }} no último mês). Vamos falar com você sobre o plano adequado, com 15 dias de antecedência; nada é bloqueado.
            </p>
          </div>
          <span :class="subscription.access ? (subscription.status === 'past_due' ? 'pill-warning' : 'pill-success') : 'pill-danger'">
            {{ subscription.label ?? '—' }}
          </span>
        </div>

        <dl class="grid gap-4 text-[15px] sm:grid-cols-3">
          <div>
            <dt class="text-[13px] text-ink-3">Ciclo</dt>
            <dd class="text-ink">{{ subscription.status === 'courtesy' ? 'Sem cobrança' : cycleLabel(subscription.cycle) }}</dd>
          </div>
          <div>
            <dt class="text-[13px] text-ink-3">Valor</dt>
            <dd class="text-ink">
              {{ subscription.status === 'courtesy' ? '—' : `${brl(subscription.price)} ${subscription.cycle === 'annual' ? 'por ano' : 'por mês'}` }}
            </dd>
          </div>
          <div v-if="subscription.status === 'trialing'">
            <dt class="text-[13px] text-ink-3">Teste grátis até</dt>
            <dd class="text-ink">
              {{ dateBR(subscription.trial_ends_at) }}
              <span v-if="subscription.trial_days_left != null" class="text-ink-3">({{ subscription.trial_days_left }} dias)</span>
            </dd>
          </div>
          <div v-else-if="subscription.current_period_ends_at">
            <dt class="text-[13px] text-ink-3">Próxima cobrança</dt>
            <dd class="text-ink">{{ dateBR(subscription.current_period_ends_at) }}</dd>
          </div>
        </dl>
      </section>

      <section v-if="subscription.status !== 'courtesy' && !subscription.blocked" class="card space-y-4 p-6" data-test="pagamento">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="section-title">Pagamento (cartão de crédito)</p>
          <button v-if="subscription.payment_method_registered" type="button" class="btn-link text-[13px]" :disabled="refreshing" @click="refreshStatus">
            {{ refreshing ? 'Atualizando...' : 'Atualizar situação' }}
          </button>
        </div>

        <p v-if="!billingConfigured" class="text-[15px] text-ink-2">O pagamento online ainda não está disponível. Fale com o suporte do Lunna.</p>

        <template v-else>
          <p v-if="subscription.status === 'canceled' && subscription.access" role="status" class="rounded-card bg-warning-soft px-3 py-2 text-[14px] text-warning" data-test="cancelada-com-acesso">
            Assinatura cancelada: você usa o Lunna até {{ dateBR(subscription.access_until) }} e nada mais será cobrado.
            Para continuar depois disso, cadastre o cartão abaixo.
          </p>
          <p v-if="subscription.last_payment_error" role="alert" class="rounded-card bg-danger-soft px-3 py-2 text-[14px] text-danger" data-test="erro-pagamento">
            {{ subscription.last_payment_error }}
          </p>

          <div v-if="subscription.card && subscription.payment_method_registered && !cardFormOpen" class="flex flex-wrap items-center justify-between gap-3" data-test="cartao-cadastrado">
            <div>
              <p class="text-[15px] text-ink">{{ subscription.card.brand ?? 'Cartão' }} final {{ subscription.card.last4 }}</p>
              <p class="text-[13px] text-ink-3">{{ nextChargeText(subscription) }} A cobrança se renova sozinha a cada {{ subscription.cycle === 'annual' ? 'ano' : 'mês' }}.</p>
            </div>
            <button v-if="session.isAdmin" type="button" class="btn-secondary" data-test="trocar-cartao" @click="cardFormOpen = true">Trocar cartão</button>
          </div>

          <template v-else-if="!cardFormOpen">
            <p class="text-[15px] text-ink-2">
              {{ subscription.status === 'canceled' && subscription.access
                ? `Ao cadastrar o cartão, a assinatura volta e a próxima cobrança de ${brl(subscription.price)} será em ${dateBR(subscription.access_until)}.`
                : subscription.access
                  ? `Cadastre o cartão para continuar usando o Lunna depois do teste. ${nextChargeText(subscription)} Cancele antes e nada é cobrado.`
                  : `Cadastre um cartão para reativar a conta. A cobrança de ${brl(subscription.price)} é feita na hora.` }}
            </p>
            <button v-if="session.isAdmin" type="button" class="btn-primary" data-test="cadastrar-cartao" @click="cardFormOpen = true">
              {{ subscription.status === 'canceled' ? 'Reativar com cartão' : subscription.access ? 'Cadastrar cartão' : 'Pagar com cartão' }}
            </button>
            <p v-else class="text-[14px] text-ink-3">Peça ao administrador da conta para cadastrar o cartão.</p>
          </template>

          <div v-if="cardFormOpen" class="space-y-3">
            <p v-if="cardError" role="alert" class="text-[14px] text-danger" data-test="erro-cartao">{{ cardError }}</p>
            <CardForm
              :default-document="session.company?.document"
              :default-phone="session.company?.phone"
              :submitting="savingCard"
              :submit-label="subscription.card && subscription.payment_method_registered ? 'Trocar cartão' : subscription.access ? 'Cadastrar cartão' : `Pagar ${brl(subscription.price)}`"
              @submit="saveCard"
              @cancel="cardFormOpen = false; cardError = ''"
            />
          </div>

          <div v-if="payments.length" class="space-y-2" data-test="historico-cobrancas">
            <p class="field-label">Cobranças</p>
            <ul class="divide-y divide-line rounded-card border border-line text-[14px]">
              <li v-for="p in payments" :key="p.id" class="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                <span>{{ dateBR(p.due_date + 'T12:00:00-03:00') }} · {{ brl(p.value) }}</span>
                <span class="flex items-center gap-3">
                  <span :class="['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'].includes(p.status) ? 'text-success' : p.status === 'OVERDUE' ? 'text-danger' : 'text-ink-3'">
                    {{ PAYMENT_STATUS[p.status] ?? p.status }}
                  </span>
                  <a v-if="p.receipt_url" :href="p.receipt_url" target="_blank" rel="noopener" class="btn-link text-[13px]">Recibo</a>
                </span>
              </li>
            </ul>
          </div>
        </template>
      </section>

      <button v-if="!subscription.access" type="button" class="btn-secondary" @click="auth.logout()">Sair</button>

      <CancelSubscription v-if="session.isAdmin && subscription.cancelable" :subscription="subscription" :cancelling="cancelling" @confirm="cancelSubscription" />
      <DeleteAccount v-if="session.isAdmin" :settings-api="settingsApi" />
    </template>
  </div>
</template>
