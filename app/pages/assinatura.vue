<script setup lang="ts">
import { onMounted, ref, watchEffect } from 'vue'
import DeleteAccount from '../components/settings/DeleteAccount.vue'
import { usePageHeader } from '../composables/usePageHeader'
import { brl, cycleLabel, dateBR } from '../lib/subscription'
import { useSessionStore } from '../stores/session'
import type { Plan, Subscription } from '../types/api'

/**
 * Assinatura da empresa: situação, plano, ciclo e preço, fim do teste. Abre mesmo com a assinatura inativa (é para onde
 * o Lunna manda quando o teste venceu ou a conta foi bloqueada). O pagamento online (Asaas) entra na próxima etapa.
 * No fim, para administradores, a área "Excluir conta" (a mesma do fim de Configurações › Empresa).
 */
const { $api } = useNuxtApp()
const session = useSessionStore()
const auth = useAuth()
const settingsApi = useSettings()

const subscription = ref<Subscription | null>(null)
const plan = ref<Plan | null>(null)
const loading = ref(true)
const loadError = ref('')

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const data = await ($api as (p: string) => Promise<{ subscription: Subscription; plan: Plan }>)('/api/subscription')
    subscription.value = data.subscription
    plan.value = data.plan
    session.setSubscription(data.subscription)
  } catch {
    loadError.value = 'Não foi possível carregar a assinatura agora. Tente de novo.'
  } finally {
    loading.value = false
  }
}

onMounted(load)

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
          Seus dados continuam guardados. {{ session.isAdmin ? 'Fale com o suporte do Lunna para reativar a conta.' : 'Fale com o administrador da sua conta.' }}
        </p>
      </div>

      <section class="card space-y-4 p-6" data-test="resumo-assinatura">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="section-title">{{ plan?.name ?? 'Lunna' }}</p>
            <p class="text-[15px] text-ink-2">Plano completo, sem limite de uso, usuários ou dados.</p>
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

      <section v-if="subscription.status !== 'courtesy'" class="card space-y-2 p-6">
        <p class="section-title">Pagamento</p>
        <p class="text-[15px] text-ink-2">
          O pagamento online (cartão, com cobrança automática mensal ou anual) estará disponível em breve. Até lá, seu teste
          grátis continua valendo normalmente.
        </p>
      </section>

      <button v-if="!subscription.access" type="button" class="btn-secondary" @click="auth.logout()">Sair</button>

      <DeleteAccount v-if="session.isAdmin" :settings-api="settingsApi" />
    </template>
  </div>
</template>
