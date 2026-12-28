<script setup lang="ts">
import { CheckCircleIcon, ExclamationTriangleIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, ref } from 'vue'
import { apiErrorMessage } from '../../lib/apiErrors'
import { dateTimeShort, int } from '../../lib/format'
import type { SalesClient } from '../../lib/salesClient'
import type { ContentDeclarationResult, DceEmission, SaleRow } from '../../types/sales'
import DceFiles from './DceFiles.vue'

/**
 * "Emitir DC-e" (pedido do dono em 28/12/2026), conta CPF, vendas da aba Aprovado. A DC-e é do envio: as vendas do mesmo
 * carrinho dividem uma só. Primeiro a confirmação (documento fiscal, não tem volta); no "Emitir", a API emite cada uma no
 * Mercado Livre em segundo plano e esta janela acompanha até o ML confirmar, com o resultado e os arquivos de cada envio.
 */
const props = defineProps<{ client: SalesClient; accountId: string; rows: SaleRow[] }>()
/** updated: alguma emissão terminou (a lista se atualiza na hora, sem esperar fechar a janela). */
const emit = defineEmits<{ close: [changed: boolean]; updated: [] }>()

const POLL_MS = 3000
const MAX_POLLS = 220 // ~11 minutos (o servidor desiste em ~10)

/** Envios (carrinhos) das vendas marcadas. */
const carts = computed(() => {
  const groups = new Map<string, SaleRow[]>()
  for (const r of props.rows) {
    const key = String(r.shipping.id ?? r.pack_id ?? r.order_id)
    groups.set(key, [...(groups.get(key) ?? []), r])
  }
  return [...groups.values()]
})
const firstDeadline = computed(() => props.rows.map((r) => r.stage?.dce_deadline).filter((d): d is string => !!d).sort()[0] ?? null)

const sending = ref(false)
const sendError = ref('')
const blocked = ref<ContentDeclarationResult['blocked']>([])
const emissions = ref<DceEmission[] | null>(null)
let timer: ReturnType<typeof setTimeout> | null = null
let polls = 0

const pending = computed(() => (emissions.value ?? []).filter((e) => e.status === 'processando').length)
const okCount = computed(() => (emissions.value ?? []).filter((e) => e.status === 'emitida').length)
const orderIds = computed(() => props.rows.map((r) => r.order_id))

async function send() {
  sending.value = true
  sendError.value = ''
  try {
    const res = await props.client.contentDeclarations(props.accountId, orderIds.value)
    emissions.value = res.carts.map((c) => c.emission).filter((e): e is DceEmission => !!e)
    blocked.value = res.blocked
    schedule()
  } catch (err) {
    const data = (err as { data?: Partial<ContentDeclarationResult> })?.data
    if (data && Array.isArray(data.blocked) && data.blocked.length) blocked.value = data.blocked
    else sendError.value = apiErrorMessage(err, 'Não foi possível pedir a emissão agora.')
  } finally {
    sending.value = false
  }
}

function schedule() {
  if (timer) clearTimeout(timer)
  if (!pending.value || polls >= MAX_POLLS) return
  timer = setTimeout(poll, POLL_MS)
}

async function poll() {
  polls += 1
  try {
    const { emissions: list } = await props.client.contentDeclarationStatus(props.accountId, orderIds.value)
    const mine = new Set((emissions.value ?? []).map((e) => e.id))
    const before = (emissions.value ?? []).filter((e) => e.status !== 'processando').length
    emissions.value = list.filter((e) => mine.has(e.id))
    if (emissions.value.filter((e) => e.status !== 'processando').length > before) emit('updated')
  } catch {
    // tenta de novo na próxima volta
  }
  schedule()
}

onBeforeUnmount(() => { if (timer) clearTimeout(timer) })

function close() {
  if (sending.value) return
  emit('close', emissions.value !== null)
}

/** Vendas do carrinho inteiro (as não marcadas vão junto: a DC-e é do envio). */
const cartSizeOf = (list: SaleRow[]) => Math.max(list.length, list[0]?.cart?.size ?? 1)
function cartLabel(list: SaleRow[]) {
  const r = list[0]!
  const n = cartSizeOf(list)
  return n > 1 || r.cart ? `Carrinho #${r.pack_id ?? r.order_id} com ${n} vendas: será emitida 1 DC-e para as ${n}` : `Venda #${r.order_id}`
}
function resultLabel(list: SaleRow[]) {
  const r = list[0]!
  const n = cartSizeOf(list)
  return n > 1 || r.cart ? `Carrinho #${r.pack_id ?? r.order_id} · ${n} vendas` : `Venda #${r.order_id}`
}
const emissionFor = (list: SaleRow[]) => (emissions.value ?? []).find((e) => list.some((r) => e.order_ids.includes(r.order_id)))
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" data-test="dce-dialog" @click.self="close">
    <div class="panel my-6 w-full max-w-2xl p-5" role="dialog" aria-modal="true" aria-label="Emitir DC-e">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-[18px] font-bold text-ink">Emitir DC-e (Declaração de Conteúdo)</h2>
          <p class="text-[13px] text-ink-2">{{ int(rows.length) }} {{ rows.length === 1 ? 'venda' : 'vendas' }} · {{ int(carts.length) }} {{ carts.length === 1 ? 'envio' : 'envios' }}</p>
        </div>
        <button type="button" class="nbtn-ghost nbtn-sm" aria-label="Fechar" :disabled="sending" @click="close"><XMarkIcon class="h-5 w-5" /></button>
      </div>

      <!-- confirmação -->
      <template v-if="emissions === null">
        <p class="mt-4 text-[14px] text-ink" data-test="dce-confirma">
          O Lunna vai emitir no Mercado Livre <strong>{{ carts.length === 1 ? 'uma DC-e' : `${carts.length} DC-e` }}</strong>, uma por envio
          (as vendas do mesmo carrinho dividem a mesma). A DC-e é um documento fiscal: depois de emitida, não dá para desfazer.
        </p>
        <p v-if="firstDeadline" class="mt-2 text-[13px] text-ink-2">Prazo do ML: a mais antiga vence em {{ dateTimeShort(firstDeadline) }}; sem DC-e, o ML cancela a venda.</p>
        <ul class="mt-3 space-y-1 text-[13px] text-ink-2">
          <li v-for="(list, i) in carts" :key="i" data-test="dce-envio">{{ cartLabel(list) }}</li>
        </ul>
        <p v-if="carts.some((l) => cartSizeOf(l) > l.length)" class="mt-2 text-[12px] text-ink-3" data-test="dce-carrinho-junto">
          As outras vendas do mesmo carrinho vão juntas, mesmo sem estarem marcadas.
        </p>
        <div v-if="blocked.length" class="mt-3 rounded-[10px] border border-warning bg-warning-soft px-3 py-2 text-[13px]" data-test="dce-bloqueado">
          <p class="flex items-center gap-1.5 font-semibold text-ink"><ExclamationTriangleIcon class="h-4 w-4 text-warning" aria-hidden="true" />Nada foi emitido. Há vendas sem DC-e a emitir agora:</p>
          <p v-for="b in blocked" :key="b.order_id" class="text-ink-2" data-test="dce-motivo">Venda #{{ b.order_id }}: {{ b.reason }}</p>
        </div>
        <p v-if="sendError" class="mt-3 text-[13px] text-danger" role="alert">{{ sendError }}</p>
        <div class="mt-4 flex justify-end gap-2">
          <button type="button" class="nbtn-secondary nbtn-sm" :disabled="sending" @click="close">Cancelar</button>
          <button type="button" class="nbtn-primary nbtn-sm" :disabled="sending || blocked.length > 0" data-test="dce-emitir" @click="send">
            {{ sending ? 'Pedindo…' : carts.length === 1 ? 'Emitir DC-e' : `Emitir ${carts.length} DC-e` }}
          </button>
        </div>
      </template>

      <!-- resultado -->
      <template v-else>
        <p class="mt-4 text-[15px] font-semibold" :class="pending ? 'text-ink' : okCount === emissions.length ? 'text-success' : 'text-ink'" data-test="dce-resumo">
          <template v-if="pending">Emitindo… {{ okCount }} de {{ emissions.length }} prontas</template>
          <template v-else>{{ okCount }} de {{ emissions.length }} {{ emissions.length === 1 ? 'DC-e emitida' : 'DC-e emitidas' }}</template>
        </p>
        <ul class="mt-3 space-y-2">
          <li v-for="(list, i) in carts" :key="i" class="rounded-[10px] border px-3 py-2 text-[13px]" data-test="dce-resultado"
            :class="emissionFor(list)?.status === 'emitida' ? 'border-success/40 bg-success-soft/40' : emissionFor(list)?.status === 'erro' ? 'border-danger/40 bg-danger-soft/40' : 'border-line'">
            <p class="flex items-center gap-1.5 font-semibold text-ink">
              <CheckCircleIcon v-if="emissionFor(list)?.status === 'emitida'" class="h-4 w-4 text-success" aria-hidden="true" />
              <ExclamationTriangleIcon v-else-if="emissionFor(list)?.status === 'erro'" class="h-4 w-4 text-danger" aria-hidden="true" />
              {{ resultLabel(list) }}
            </p>
            <p v-if="!emissionFor(list)" class="text-ink-2">Não emitida (já havia emissão em andamento).</p>
            <p v-else-if="emissionFor(list)!.status === 'processando'" class="text-ink-2">Emitindo no Mercado Livre…</p>
            <p v-else-if="emissionFor(list)!.status === 'erro'" class="text-danger">{{ emissionFor(list)!.error }}</p>
            <template v-else>
              <p class="text-ink-2">DC-e emitida<template v-if="emissionFor(list)!.dce_key"> · nº {{ emissionFor(list)!.dce_key }}</template>. A venda passa para Faturado/Preparando envio.</p>
              <DceFiles :client="client" :account-id="accountId" :emission="emissionFor(list)!" />
            </template>
          </li>
        </ul>
        <p v-if="pending" class="mt-3 text-[12px] text-ink-3">Pode fechar esta janela: a emissão continua e o resultado aparece na venda.</p>
        <div class="mt-4 flex justify-end">
          <button type="button" class="nbtn-primary nbtn-sm" @click="close">Fechar</button>
        </div>
      </template>
    </div>
  </div>
</template>
