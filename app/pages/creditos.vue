<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watchEffect } from 'vue'
import { useToast } from '../composables/useToast'
import { usePageHeader } from '../composables/usePageHeader'
import { apiErrorMessage } from '../lib/apiErrors'
import { brl } from '../lib/subscription'
import { useSessionStore } from '../stores/session'
import type { CreditPurchase, CreditsPayload } from '../types/credits'

/**
 * Créditos para imagens com IA (22/12/2026, decisões do dono): saldo, próximos vencimentos, compra de pacotes pelo
 * Asaas (Pix na tela ou cartão na página do Asaas) e o extrato. Cada imagem gerada gasta 1 crédito, inclusive a
 * reprovada pela conferência e refeita; só a falha técnica devolve. Os créditos vencem 12 meses depois de entrar.
 */
const { $api } = useNuxtApp()
const session = useSessionStore()
const toast = useToast()
const data = ref<CreditsPayload | null>(null)
const loading = ref(true)
const loadError = ref('')

async function load() {
  loading.value = true
  loadError.value = ''
  try { apply(await $api('/api/credits') as CreditsPayload) } catch (err) { loadError.value = apiErrorMessage(err, 'Não foi possível carregar os créditos agora.') } finally { loading.value = false }
}
function apply(d: CreditsPayload) {
  data.value = d
  if (session.company) session.company = { ...session.company, image_credits: { balance: d.balance, free: d.free } }
}
onMounted(load)

// --- compra --------------------------------------------------------------------
const form = reactive({ credits: 0, billing_type: 'PIX' as 'PIX' | 'CREDIT_CARD', document: '' })
const buying = ref(false)
const purchase = ref<CreditPurchase | null>(null)
let poll: ReturnType<typeof setInterval> | null = null
const perCredit = (p: { credits: number; price: number }) => p.price / p.credits

function choose(credits: number) { form.credits = credits; purchase.value = null }

async function buy() {
  buying.value = true
  try {
    const res = await $api('/api/credits/purchases', { method: 'POST', body: { credits: form.credits, billing_type: form.billing_type, document: form.document || undefined } }) as CreditsPayload & { purchase: CreditPurchase }
    apply(res)
    purchase.value = res.purchase
    if (res.purchase.billing_type === 'CREDIT_CARD' && res.purchase.invoice_url) window.open(res.purchase.invoice_url, '_blank', 'noopener')
    startPolling()
  } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível criar a cobrança agora.')) } finally { buying.value = false }
}

async function refresh(quiet = false) {
  if (!purchase.value) return
  try {
    const res = await $api(`/api/credits/purchases/${purchase.value.id}/refresh`, { method: 'POST' }) as CreditsPayload & { purchase: CreditPurchase }
    apply(res)
    purchase.value = res.purchase
    if (res.purchase.status === 'paga') {
      stopPolling()
      toast.success(`Pagamento confirmado: ${res.purchase.credits} créditos entraram.`)
    } else if (!quiet) toast.info('O Asaas ainda não confirmou o pagamento. Assim que confirmar, os créditos entram sozinhos.')
  } catch (err) { if (!quiet) toast.error(apiErrorMessage(err, 'Não foi possível conferir o pagamento agora.')) }
}
function startPolling() {
  stopPolling()
  let n = 0
  poll = setInterval(() => { n += 1; if (n > 120) stopPolling(); else void refresh(true) }, 5000)
}
function stopPolling() { if (poll) clearInterval(poll); poll = null }
onBeforeUnmount(stopPolling)

async function copyPix() {
  if (!purchase.value?.pix_payload) return
  try { await navigator.clipboard.writeText(purchase.value.pix_payload); toast.success('Código Pix copiado.') } catch { toast.error('Não consegui copiar; selecione o código e copie.') }
}

const chosen = computed(() => data.value?.packages.find((p) => p.credits === form.credits) ?? null)
const KIND: Record<string, { label: string; tone: string }> = {
  entrada: { label: 'Entrada', tone: 'text-success' }, uso: { label: 'Imagem gerada', tone: 'text-ink' },
  devolucao: { label: 'Devolvido', tone: 'text-success' }, vencimento: { label: 'Vencimento', tone: 'text-ink-3' }
}
const STATUS: Record<string, string> = { pendente: 'aguardando pagamento', paga: 'paga', cancelada: 'cancelada', estornada: 'estornada' }
/** Data sem hora (aaaa-mm-dd) em dd/mm/aaaa, sem passar pelo fuso (senão vira o dia anterior). */
const dayBR = (d: string) => d.split('-').reverse().join('/')
const dateTime = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })

const header = usePageHeader()
watchEffect(() => {
  header.state.title = 'Créditos para imagens com IA'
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
      <h1 class="page-title">Créditos para imagens com IA</h1>
      <p class="page-subtitle">Cada imagem gerada pela IA do Lunna gasta 1 crédito. Compre pacotes aqui; a assinatura também dá créditos todo mês.</p>
    </header>

    <div v-if="loading" class="card p-6 text-[15px] text-ink-2">Carregando…</div>
    <div v-else-if="loadError" class="card p-6 text-center" role="alert">
      <p class="text-[15px] text-danger">{{ loadError }}</p>
      <button type="button" class="btn-link mt-3" @click="load">Tentar de novo</button>
    </div>

    <template v-else-if="data">
      <section class="card grid gap-4 p-5 sm:grid-cols-[auto_1fr]" data-test="creditos-saldo">
        <div>
          <p class="text-[13px] text-ink-3">Saldo</p>
          <p class="text-[36px] font-bold leading-none text-ink" data-numeric>{{ data.balance }}</p>
          <p class="mt-1 text-[13px] text-ink-2">{{ data.balance === 1 ? 'crédito' : 'créditos' }} = {{ data.balance === 1 ? 'imagem' : 'imagens' }}</p>
        </div>
        <div class="space-y-1 text-[13px] text-ink-2">
          <p v-if="data.free" class="rounded-card border border-success bg-success-soft px-3 py-2 text-ink">Sua conta gera imagens sem gastar créditos.</p>
          <p v-if="data.expiring.length" class="font-semibold text-ink">Próximos vencimentos</p>
          <p v-for="e in data.expiring" :key="e.date">{{ e.credits }} {{ e.credits === 1 ? 'crédito vence' : 'créditos vencem' }} em {{ dayBR(e.date) }}</p>
          <p class="text-ink-3">Os créditos valem {{ data.validity_months }} meses a partir de quando entram e somam com os que você já tem; o uso gasta primeiro os que vencem antes. <template v-if="data.monthly || data.annual">A assinatura mensal dá {{ data.monthly }} créditos a cada mês pago e a anual, {{ data.annual }} a cada ano.</template><template v-else>As imagens não estão incluídas no plano nem no teste: os créditos são comprados à parte.</template></p>
          <p class="text-ink-3">Imagem reprovada na conferência automática e refeita também gasta crédito; só a falha técnica da IA (quando ela não devolve imagem) devolve o crédito.</p>
        </div>
      </section>

      <section class="card space-y-4 p-5" data-test="creditos-pacotes">
        <p class="text-[16px] font-semibold text-ink">Comprar créditos</p>
        <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <button v-for="p in data.packages" :key="p.credits" type="button" class="rounded-card border p-4 text-left transition"
                  :class="form.credits === p.credits ? 'border-primary bg-primary-soft' : 'border-line hover:border-primary'" :data-test="`pacote-${p.credits}`"
                  :disabled="!session.isAdmin" @click="choose(p.credits)">
            <p class="text-[22px] font-bold text-ink" data-numeric>{{ p.credits }}</p>
            <p class="text-[12px] text-ink-3">créditos</p>
            <p class="mt-2 text-[16px] font-semibold text-ink" data-numeric>{{ brl(p.price) }}</p>
            <p class="text-[12px] text-ink-3" data-numeric>{{ brl(perCredit(p)) }} por imagem</p>
          </button>
        </div>
        <p v-if="!session.isAdmin" class="text-[13px] text-ink-3">Só administradores da conta compram créditos.</p>

        <div v-if="chosen && !purchase" class="space-y-3 border-t border-line pt-3">
          <fieldset class="flex flex-wrap gap-4">
            <legend class="field-label">Forma de pagamento</legend>
            <label class="flex items-center gap-2 text-[14px]"><input v-model="form.billing_type" type="radio" value="PIX" data-test="pagar-pix" /> Pix (os créditos entram em instantes)</label>
            <label class="flex items-center gap-2 text-[14px]"><input v-model="form.billing_type" type="radio" value="CREDIT_CARD" data-test="pagar-cartao" /> Cartão de crédito (na página segura do Asaas)</label>
          </fieldset>
          <label v-if="!data.has_document" class="block max-w-xs">
            <span class="field-label">CPF ou CNPJ de quem paga</span>
            <input v-model="form.document" class="input" inputmode="numeric" data-test="pagar-documento" />
          </label>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" class="btn-primary" :disabled="buying || (!data.has_document && !form.document)" data-test="comprar" @click="buy">
              {{ buying ? 'Criando a cobrança…' : `Comprar ${chosen.credits} créditos por ${brl(chosen.price)}` }}
            </button>
            <button type="button" class="btn-secondary" @click="form.credits = 0">Cancelar</button>
          </div>
        </div>

        <div v-if="purchase" class="space-y-3 rounded-card border border-line p-4" data-test="compra-andamento">
          <template v-if="purchase.status === 'paga'">
            <p class="text-[15px] font-semibold text-success">Pagamento confirmado: {{ purchase.credits }} créditos entraram no seu saldo.</p>
          </template>
          <template v-else-if="purchase.billing_type === 'PIX'">
            <p class="text-[15px] font-semibold text-ink">Pague {{ brl(purchase.amount) }} pelo Pix</p>
            <div class="flex flex-wrap items-start gap-4">
              <img v-if="purchase.pix_image" :src="`data:image/png;base64,${purchase.pix_image}`" alt="QR Code do Pix" class="h-44 w-44 rounded-card border border-line" data-test="pix-qr" />
              <div class="min-w-0 flex-1 space-y-2">
                <p v-if="!purchase.pix_payload" class="text-[13px] text-ink-2" data-test="pix-gerando">O Asaas ainda está gerando o QR Code. Clique em "Atualizar" em alguns segundos.</p>
                <p v-else class="text-[13px] text-ink-2">Abra o app do seu banco, escolha Pix e leia o QR Code, ou use o código "copia e cola":</p>
                <template v-if="purchase.pix_payload">
                  <p class="break-all rounded-card bg-surface-2 p-2 font-mono text-[12px] text-ink" data-test="pix-codigo">{{ purchase.pix_payload }}</p>
                  <button type="button" class="btn-secondary btn-sm" @click="copyPix">Copiar código</button>
                </template>
                <p v-if="purchase.pix_expires_at" class="text-[12px] text-ink-3">Vale até {{ dateTime(purchase.pix_expires_at) }}.</p>
              </div>
            </div>
          </template>
          <template v-else>
            <p class="text-[15px] font-semibold text-ink">Pague {{ brl(purchase.amount) }} no cartão, na página do Asaas</p>
            <p class="text-[13px] text-ink-2">A página abriu em outra aba. Se não abriu, <a :href="purchase.invoice_url ?? '#'" target="_blank" rel="noopener" class="font-semibold text-primary underline">abra aqui</a>. Os dados do cartão ficam só no Asaas.</p>
          </template>
          <div v-if="purchase.status !== 'paga'" class="flex flex-wrap items-center gap-2">
            <button type="button" class="btn-primary" data-test="ja-paguei" @click="refresh()">{{ purchase.billing_type === 'PIX' && !purchase.pix_payload ? 'Atualizar' : 'Já paguei' }}</button>
            <span class="text-[12px] text-ink-3">Os créditos entram sozinhos assim que o Asaas confirmar; esta tela confere a cada 5 segundos.</span>
          </div>
        </div>
      </section>

      <section v-if="data.purchases.length" class="card p-5">
        <p class="text-[16px] font-semibold text-ink">Compras</p>
        <ul class="mt-2 divide-y divide-line text-[13px]">
          <li v-for="p in data.purchases" :key="p.id" class="flex flex-wrap justify-between gap-2 py-1.5">
            <span>{{ dateTime(p.created_at) }} · {{ p.credits }} créditos · {{ brl(p.amount) }} · {{ p.billing_type === 'PIX' ? 'Pix' : 'cartão' }}</span>
            <span :class="p.status === 'paga' ? 'text-success' : 'text-ink-3'">{{ STATUS[p.status] ?? p.status }}</span>
          </li>
        </ul>
      </section>

      <section class="card p-5" data-test="creditos-extrato">
        <p class="text-[16px] font-semibold text-ink">Extrato</p>
        <p v-if="!data.entries.length" class="mt-2 text-[13px] text-ink-3">Nenhuma movimentação ainda.</p>
        <table v-else class="mt-2 w-full text-[13px]">
          <thead><tr class="text-left text-[12px] text-ink-3"><th class="py-1 font-medium">Quando</th><th class="py-1 font-medium">O quê</th><th class="py-1 text-right font-medium">Créditos</th></tr></thead>
          <tbody>
            <tr v-for="e in data.entries" :key="e.id" class="border-t border-line">
              <td class="py-1.5 pr-2 align-top text-ink-3">{{ dateTime(e.at) }}</td>
              <td class="py-1.5 pr-2"><span class="font-medium" :class="KIND[e.kind]?.tone">{{ KIND[e.kind]?.label ?? e.kind }}</span><span class="block text-ink-2">{{ e.description }}</span></td>
              <td class="py-1.5 text-right font-semibold" data-numeric :class="e.credits > 0 ? 'text-success' : 'text-ink'">{{ e.credits > 0 ? `+${e.credits}` : e.credits }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </template>
  </div>
</template>
