<script setup lang="ts">
import { CheckCircleIcon, ExclamationTriangleIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl, int } from '../../lib/format'
import type { OlistReturnEmission, OlistReturnPreview, OlistReturnPreviewClaim, OlistReturnResult } from '../../types/claims'

/**
 * Nota de devolução pelo Olist (pedido do usuário em 22/12/2026), vendas Agência e Flex. Para cada devolução o Lunna acha
 * a nota de venda no Olist, mostra itens, valores e CFOP (1202 no mesmo estado, 2202 em outro) e pergunta se o produto
 * volta para venda — a sugestão vem do motivo da reclamação e pode ser trocada. No "Emitir", o Lunna cria a nota de entrada
 * de devolução referenciando a nota de venda, manda à SEFAZ e, no avariado, estorna a entrada de estoque. Em lote, uma linha
 * por devolução, atalhos "todas voltam" / "todas avariadas" e o resultado de cada uma.
 */
const props = defineProps<{ accountId: string; claimIds: number[] }>()
const emit = defineEmits<{ close: [changed: boolean] }>()
const { $api } = useNuxtApp()

const preview = ref<OlistReturnPreview | null>(null)
const loading = ref(true)
const loadError = ref('')
/** volta ao estoque (true) ou avariado (false), por devolução */
const restock = reactive<Record<number, boolean>>({})
const sending = ref(false)
const results = ref<OlistReturnResult[] | null>(null)
const emissions = ref<Record<string, OlistReturnEmission>>({})

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const p = await $api<OlistReturnPreview>('/api/claims/olist_return_invoices/preview', {
      method: 'POST', query: { account_id: props.accountId }, body: { claim_ids: props.claimIds }
    })
    preview.value = p
    for (const c of p.claims) restock[c.claim_id] ??= c.emission?.status === 'erro' ? c.emission.restock : c.suggestion.restock
  } catch (err) {
    loadError.value = apiErrorMessage(err, 'Não foi possível conferir as devoluções no Olist. Tente de novo.')
  } finally {
    loading.value = false
  }
}
onMounted(load)

const ready = computed(() => (preview.value?.claims ?? []).filter((c) => c.ready))
const blocked = computed(() => (preview.value?.claims ?? []).filter((c) => !c.ready))
const batch = computed(() => ready.value.length > 1)
function setAll(value: boolean) {
  for (const c of ready.value) restock[c.claim_id] = value
}
const choiceLabel = (v: boolean) => (v ? 'Volta ao estoque' : 'Não volta (avariado)')

/** Andamento: a SEFAZ leva alguns segundos; relê a cada 3 s até nenhuma estar "processando" (no máximo 3 minutos). */
const POLL_MS = 3000
const POLL_MAX = 60
let poll: ReturnType<typeof setTimeout> | null = null
async function follow(ids: number[], round = 0) {
  try {
    const res = await $api<{ emissions: Record<string, OlistReturnEmission> }>('/api/claims/olist_return_invoices', {
      query: { account_id: props.accountId, 'claim_ids[]': ids }
    })
    emissions.value = { ...emissions.value, ...res.emissions }
  } catch {
    // falha momentânea: tenta na próxima rodada
  }
  const pending = ids.filter((id) => (emissions.value[id]?.status ?? 'processando') === 'processando')
  if (pending.length && round < POLL_MAX) poll = setTimeout(() => follow(pending, round + 1), POLL_MS)
  else poll = null
}
onBeforeUnmount(() => { if (poll) clearTimeout(poll) })

async function send() {
  if (!ready.value.length || sending.value) return
  sending.value = true
  try {
    const claims = ready.value.map((c) => ({ claim_id: c.claim_id, restock: restock[c.claim_id] ?? true }))
    results.value = (await $api<{ results: OlistReturnResult[] }>('/api/claims/olist_return_invoices', {
      method: 'POST', query: { account_id: props.accountId }, body: { claims }
    })).results
    for (const r of results.value) if (r.emission) emissions.value[r.claim_id] = r.emission
    const started = results.value.filter((r) => r.ok).map((r) => r.claim_id)
    if (started.length) poll = setTimeout(() => follow(started), POLL_MS)
  } catch (err) {
    loadError.value = apiErrorMessage(err, 'Não foi possível emitir agora. Tente de novo.')
  } finally {
    sending.value = false
  }
}

const finalOf = (r: OlistReturnResult) => emissions.value[r.claim_id] ?? r.emission ?? null
const stateOf = (r: OlistReturnResult) => (!r.ok ? 'recusada' : finalOf(r)?.status ?? 'processando')
const doneCount = computed(() => (results.value ?? []).filter((r) => stateOf(r) === 'emitida').length)
const running = computed(() => (results.value ?? []).some((r) => stateOf(r) === 'processando'))
const STOCK_TEXT: Record<string, string> = {
  mantido: 'produto de volta ao estoque', estornado: 'entrada de estoque estornada (avariado)',
  sem_lancamento: 'o Olist não tinha lançado entrada: nada a estornar', erro: 'confira o estoque no Olist'
}
const claimOf = (id: number): OlistReturnPreviewClaim | undefined => preview.value?.claims.find((c) => c.claim_id === id)

function close() {
  if (!sending.value) emit('close', !!results.value)
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') close()
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" data-test="olist-devolucao-dialog" @click.self="close">
    <div class="panel my-6 w-full max-w-4xl p-5" role="dialog" aria-modal="true" aria-label="Emitir nota de devolução no Olist">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-[18px] font-bold text-ink">Emitir nota de devolução no Olist</h2>
          <p class="text-[13px] text-ink-2">
            {{ int(claimIds.length) }} {{ claimIds.length === 1 ? 'devolução' : 'devoluções' }} · nota de entrada referenciando a nota de venda
          </p>
        </div>
        <button type="button" class="nbtn-ghost nbtn-sm" aria-label="Fechar" :disabled="sending" @click="close"><XMarkIcon class="h-5 w-5" /></button>
      </div>

      <!-- resultado -->
      <template v-if="results">
        <p class="mt-4 text-[15px] font-semibold" :class="doneCount === results.length ? 'text-success' : 'text-ink'" data-test="olist-dev-resumo">
          <template v-if="running">Emitindo no Olist… {{ doneCount }} de {{ results.length }} prontas</template>
          <template v-else>{{ doneCount }} de {{ results.length }} {{ results.length === 1 ? 'nota emitida' : 'notas emitidas' }}</template>
        </p>
        <ul class="mt-3 space-y-2">
          <li
            v-for="r in results" :key="r.claim_id" class="rounded-[10px] border px-3 py-2 text-[13px]"
            :class="stateOf(r) === 'emitida' ? 'border-success/40 bg-success-soft/40' : stateOf(r) === 'processando' ? 'border-line' : 'border-danger/40 bg-danger-soft/40'"
            data-test="olist-dev-resultado"
          >
            <p class="flex items-center gap-1.5 font-semibold text-ink">
              <CheckCircleIcon v-if="stateOf(r) === 'emitida'" class="h-4 w-4 text-success" aria-hidden="true" />
              <ExclamationTriangleIcon v-else-if="stateOf(r) !== 'processando'" class="h-4 w-4 text-danger" aria-hidden="true" />
              Venda #{{ claimOf(r.claim_id)?.order_id ?? '—' }} · reclamação #{{ r.claim_id }}
            </p>
            <template v-if="stateOf(r) === 'emitida' && finalOf(r)">
              <p class="text-ink-2">
                Nota nº {{ finalOf(r)!.number }}<template v-if="finalOf(r)!.serie"> · série {{ finalOf(r)!.serie }}</template> · {{ finalOf(r)!.sefaz_status }}
                · CFOP {{ finalOf(r)!.cfop }} · {{ STOCK_TEXT[finalOf(r)!.stock_status ?? ''] ?? '' }}
              </p>
              <p class="text-ink-3">
                <span v-if="finalOf(r)!.access_key" class="break-all" data-numeric>Chave {{ finalOf(r)!.access_key }}</span>
                <a v-if="finalOf(r)!.link" :href="finalOf(r)!.link!" target="_blank" rel="noopener" class="ml-1 font-semibold text-primary hover:underline">Abrir DANFE e XML</a>
              </p>
              <p v-if="finalOf(r)!.error" class="text-warning">{{ finalOf(r)!.error }}</p>
            </template>
            <p v-else-if="stateOf(r) === 'processando'" class="text-primary">Emitindo no Olist e na SEFAZ…</p>
            <p v-else class="text-ink-2">{{ finalOf(r)?.error ?? r.message }}</p>
          </li>
        </ul>
        <p class="mt-3 text-[12px] text-ink-3">As devoluções com nota emitida saem de "Sem nota de devolução" sozinhas.</p>
        <div class="mt-4 flex justify-end"><button type="button" class="nbtn-primary" :disabled="running" @click="close">Fechar</button></div>
      </template>

      <template v-else>
        <p v-if="loading" class="mt-6 text-center text-[13px] text-ink-3">Procurando as notas de venda no Olist…</p>
        <p v-if="loadError" class="mt-4 text-[13px] text-danger" role="alert">{{ loadError }}</p>

        <template v-if="preview && !loading">
          <p class="mt-4 rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink-2" role="note" data-test="olist-dev-aviso">
            Natureza <strong>{{ preview.nature.name }}</strong> ({{ preview.nature.source }}), finalidade devolução, com a chave da nota de venda.
            A nota vai para a SEFAZ e não se desfaz pelo Lunna: só cancelando no Olist.
          </p>

          <div v-if="batch" class="mt-3 flex flex-wrap items-center gap-2 text-[13px]" data-test="olist-dev-atalhos">
            <span class="text-ink-2">O produto volta para venda?</span>
            <button type="button" class="nbtn-secondary nbtn-sm" data-test="olist-dev-todas-voltam" @click="setAll(true)">Todas voltam ao estoque</button>
            <button type="button" class="nbtn-secondary nbtn-sm" data-test="olist-dev-todas-avariadas" @click="setAll(false)">Todas avariadas</button>
          </div>

          <ul class="mt-3 space-y-2">
            <li v-for="c in ready" :key="c.claim_id" class="rounded-[10px] border border-line px-3 py-2 text-[13px]" data-test="olist-dev-linha">
              <div class="flex items-start justify-between gap-3">
                <div class="min-w-0 flex-1">
                  <p class="font-semibold text-ink">Venda #{{ c.order_id }}<template v-if="c.buyer"> · {{ c.buyer }}</template></p>
                  <p class="text-ink-3">
                    Nota de venda nº {{ c.sale_invoice?.number }}-{{ c.sale_invoice?.serie }} · CFOP {{ c.cfop }} · {{ brl(c.total ?? 0) }}
                    <template v-if="c.reason"> · motivo: {{ c.reason }}</template>
                  </p>
                  <p v-for="(i, k) in c.items" :key="k" class="text-ink-2">{{ i.quantidade }} × {{ i.descricao }} ({{ i.codigo }}) · {{ brl(i.valor_unitario) }}</p>
                  <p v-if="c.emission?.status === 'erro'" class="text-warning">Tentativa anterior: {{ c.emission.error }} A nova tentativa continua de onde parou.</p>
                </div>
                <fieldset class="shrink-0">
                  <legend class="sr-only">O produto volta para venda?</legend>
                  <label v-for="v in [true, false]" :key="String(v)" class="flex cursor-pointer items-center gap-1.5 py-0.5">
                    <input v-model="restock[c.claim_id]" type="radio" :name="`estoque-${c.claim_id}`" :value="v" :data-test="`olist-dev-estoque-${v ? 'volta' : 'avariado'}`" />
                    <span :class="restock[c.claim_id] === v ? 'font-semibold text-ink' : 'text-ink-2'">{{ choiceLabel(v) }}</span>
                    <span v-if="c.suggestion.restock === v" class="pill pill-neutral text-[10px]" :title="c.suggestion.why">sugerido</span>
                  </label>
                </fieldset>
              </div>
            </li>
          </ul>

          <div v-if="blocked.length" class="mt-3" data-test="olist-dev-bloqueadas">
            <p class="text-[13px] font-semibold text-ink">Não dá para emitir ({{ blocked.length }})</p>
            <ul class="mt-1 space-y-1">
              <li v-for="c in blocked" :key="c.claim_id" class="rounded-[10px] border border-danger/40 bg-danger-soft/40 px-3 py-1.5 text-[13px]">
                <span class="font-semibold text-ink">Venda #{{ c.order_id ?? '—' }}</span>: <span class="text-ink-2">{{ c.problems.join('; ') }}</span>
              </li>
            </ul>
          </div>

          <div class="mt-4 flex items-center justify-end gap-2">
            <button type="button" class="nbtn-ghost" :disabled="sending" @click="close">Cancelar</button>
            <button type="button" class="nbtn-primary" :disabled="!ready.length || sending" data-test="olist-dev-emitir" @click="send">
              {{ sending ? 'Enviando…' : ready.length === 1 ? 'Emitir nota de devolução' : `Emitir ${ready.length} notas` }}
            </button>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>
