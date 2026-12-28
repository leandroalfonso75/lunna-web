<script setup lang="ts">
import { CheckCircleIcon, ExclamationTriangleIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useDceEmission } from '../../composables/useDceEmission'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl, dateTimeShort, int } from '../../lib/format'
import type { SalesClient } from '../../lib/salesClient'
import type { ErpInvoiceMode, ErpInvoicePreview, ErpInvoiceResult } from '../../types/sales'
import DceFiles from './DceFiles.vue'

/**
 * "Emitir nota fiscal no ERP" (pedido do usuário em 17/12/2026): para as vendas marcadas em Vendas, escolhe o valor da
 * nota (da venda, de custo ou outro, item a item), confere destinatário, itens e o que falta e, no "Emitir", o Lunna cria
 * um pedido no ERP (marcador "Saída <conta>"), gera a nota, manda autorizar e passa o pedido para "Enviado".
 * Cada venda tem o seu resultado; a que der erro não para as outras.
 * withDce ("Emitir NF-e e DC-e", 28/12/2026, aba Aprovado da conta com DC-e): uma confirmação só; depois da nota, o
 * Lunna emite a DC-e no ML de cada carrinho com nota (emitida agora ou antes) e mostra os dois resultados separados.
 * Carrinho em que a nota deu erro fica sem DC-e, com o motivo.
 */
const props = defineProps<{ client: SalesClient; accountId: string; accountName: string; orderIds: number[]; withDce?: boolean }>()
const emit = defineEmits<{ close: [changed: boolean]; updated: [] }>()
const dce = useDceEmission(() => props.client, () => props.accountId, () => emit('updated'))

const MODES: { value: ErpInvoiceMode; label: string; hint: string }[] = [
  { value: 'venda', label: 'Valor da venda', hint: 'o preço de cada item na venda' },
  { value: 'custo', label: 'Valor de custo', hint: 'o custo de cada item (ERP ou estoque do Lunna)' },
  { value: 'outro', label: 'Outro valor', hint: 'você informa o valor de cada item' }
]
const mode = ref<ErpInvoiceMode>('venda')
const preview = ref<ErpInvoicePreview | null>(null)
const loading = ref(false)
const loadError = ref('')
const natureId = ref<number | null>(null)
/** Modo "outro": valor unitário digitado, por venda e anúncio. */
const values = reactive<Record<string, Record<string, string>>>({})
const sending = ref(false)
const results = ref<ErpInvoiceResult[] | null>(null)

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const p = await props.client.erpInvoicePreview(props.accountId, props.orderIds, mode.value)
    preview.value = p
    if (natureId.value === null) natureId.value = p.nature_id
    for (const s of p.sales) {
      values[s.order_id] ??= {}
      for (const i of s.items) values[s.order_id]![lineKey(i)] ??= String(i.sale_unit.toFixed(2)).replace('.', ',')
    }
  } catch (err) {
    loadError.value = apiErrorMessage(err, 'Não foi possível carregar as vendas. Tente de novo.')
  } finally {
    loading.value = false
  }
}
watch(mode, load)
onMounted(load)

type PreviewItem = ErpInvoicePreview['sales'][number]['items'][number]
/** Linha da nota: venda + anúncio (no carrinho, o mesmo anúncio pode vir em duas vendas). */
const lineKey = (i: PreviewItem) => i.key ?? i.item_id
/** Carrinho com 2+ vendas: uma nota só com os produtos de todas. */
const cartSize = (s: ErpInvoicePreview['sales'][number]) => s.order_ids?.length ?? 1
const cartNote = (s: ErpInvoicePreview['sales'][number]) => {
  const n = cartSize(s)
  return n > 1 ? `Carrinho com ${n} vendas: será emitida 1 nota com ${s.items.length} ${s.items.length === 1 ? 'produto' : 'produtos'}` : ''
}
const parse = (v: string | undefined) => Number(String(v ?? '').replace(/\./g, '').replace(',', '.'))
const unitOf = (orderId: number, item: ErpInvoicePreview['sales'][number]['items'][number]) =>
  mode.value === 'outro' ? parse(values[orderId]?.[lineKey(item)]) : (item.unit ?? 0)
/** No modo "outro" o valor é digitado aqui: o aviso "informe o valor" da API vale só para o que está vazio. */
function problemsOf(s: ErpInvoicePreview['sales'][number]) {
  if (mode.value !== 'outro') return s.problems
  const base = s.problems.filter((p) => !p.endsWith('informe o valor'))
  const missing = s.items.filter((i) => !(parse(values[s.order_id]?.[lineKey(i)]) > 0))
  return [...base, ...missing.map((i) => `${i.sku ?? i.title}: informe o valor`)]
}
const totalOf = (s: ErpInvoicePreview['sales'][number]) => s.items.reduce((sum, i) => sum + unitOf(s.order_id, i) * i.quantity, 0)
const ready = computed(() => (preview.value?.sales ?? []).filter((s) => !problemsOf(s).length))
const blocked = computed(() => (preview.value?.sales ?? []).filter((s) => problemsOf(s).length))
const address = (a: ErpInvoicePreview['sales'][number]['buyer']['address']) =>
  [a.street && `${a.street}, ${a.number ?? 'S/N'}`, a.complement, a.district, a.city && `${a.city}/${a.uf ?? ''}`, a.cep && `CEP ${a.cep}`].filter(Boolean).join(' · ')

/** Carrinho só barrado por já ter nota: a nota não sai de novo, mas a DC-e ainda vai (modo NF-e e DC-e). */
const onlyHasInvoice = (s: ErpInvoicePreview['sales'][number]) => problemsOf(s).length > 0 && problemsOf(s).every((p) => p.startsWith('nota já emitida'))
const dceOnly = computed(() => (props.withDce ? (preview.value?.sales ?? []).filter(onlyHasInvoice) : []))
const idsOf = (s: { order_id: number; order_ids?: number[] }) => s.order_ids?.length ? s.order_ids : [s.order_id]
/** Carrinhos sem DC-e porque a nota deu erro agora. */
const dceSkipped = ref<ErpInvoiceResult[]>([])

async function send() {
  if ((!ready.value.length && !dceOnly.value.length) || sending.value) return
  sending.value = true
  try {
    const ids = ready.value.map((s) => s.order_id)
    const vals = mode.value === 'outro' ? Object.fromEntries(ids.map((id) => [String(id), values[id] ?? {}])) : {}
    results.value = ids.length ? (await props.client.erpInvoiceEmit(props.accountId, ids, mode.value, natureId.value, vals)).results : []
    if (props.withDce) {
      const okIds = results.value.filter((r) => r.ok || r.message.includes('já tem nota emitida')).flatMap(idsOf)
      dceSkipped.value = results.value.filter((r) => !r.ok && !r.message.includes('já tem nota emitida'))
      const dceIds = [...new Set([...okIds, ...dceOnly.value.flatMap(idsOf)])].filter((id) => props.orderIds.includes(id) || okIds.includes(id))
      if (dceIds.length) await dce.send(dceIds)
    }
  } catch (err) {
    loadError.value = apiErrorMessage(err, 'Não foi possível emitir agora. Tente de novo.')
  } finally {
    sending.value = false
  }
}
const dceFor = (r: ErpInvoiceResult) => (dce.emissions.value ?? []).find((e) => idsOf(r).some((id) => e.order_ids.includes(id)))
const okCount = computed(() => (results.value ?? []).filter((r) => r.ok).length)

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
  <div class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" data-test="nf-erp-dialog" @click.self="close">
    <div class="panel my-6 w-full max-w-4xl p-5" role="dialog" aria-modal="true" :aria-label="withDce ? 'Emitir NF-e e DC-e' : 'Emitir nota fiscal no ERP'">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-[18px] font-bold text-ink">{{ withDce ? 'Emitir NF-e e DC-e' : 'Emitir nota fiscal no ERP' }}</h2>
          <p class="text-[13px] text-ink-2">{{ int(orderIds.length) }} {{ orderIds.length === 1 ? 'venda' : 'vendas' }} · {{ accountName }}</p>
        </div>
        <button type="button" class="nbtn-ghost nbtn-sm" aria-label="Fechar" :disabled="sending" @click="close"><XMarkIcon class="h-5 w-5" /></button>
      </div>

      <!-- resultado -->
      <template v-if="results">
        <p class="mt-4 text-[15px] font-semibold" :class="okCount === results.length ? 'text-success' : 'text-ink'" data-test="nf-resumo">
          {{ okCount }} de {{ results.length }} {{ results.length === 1 ? 'nota emitida' : 'notas emitidas' }}
        </p>
        <ul class="mt-3 space-y-2">
          <li v-for="r in results" :key="r.order_id" class="rounded-[10px] border px-3 py-2 text-[13px]" :class="r.ok ? 'border-success/40 bg-success-soft/40' : 'border-danger/40 bg-danger-soft/40'" data-test="nf-resultado">
            <p class="flex items-center gap-1.5 font-semibold text-ink">
              <CheckCircleIcon v-if="r.ok" class="h-4 w-4 text-success" aria-hidden="true" /><ExclamationTriangleIcon v-else class="h-4 w-4 text-danger" aria-hidden="true" />
              <template v-if="(r.order_ids?.length ?? 1) > 1">Carrinho · vendas {{ r.order_ids!.join(', ') }}</template>
              <template v-else>Venda #{{ r.order_id }}</template>
            </p>
            <p class="text-ink-2">{{ r.message }}</p>
            <p v-if="r.ok && r.invoice" class="mt-0.5 text-ink-3">
              Nota nº {{ r.invoice.number }}<template v-if="r.invoice.serie"> · série {{ r.invoice.serie }}</template> · {{ r.invoice.sefaz_status }}
              <template v-if="r.invoice.erp_order_number"> · pedido {{ r.invoice.erp_order_number }}</template>
              <template v-if="r.invoice.access_key"><br><span class="break-all" data-numeric>Chave {{ r.invoice.access_key }}</span></template>
              <a v-if="r.invoice.link" :href="r.invoice.link" target="_blank" rel="noopener" class="ml-1 font-semibold text-primary hover:underline">Abrir DANFE e XML</a>
            </p>
          </li>
        </ul>
        <!-- DC-e (modo NF-e e DC-e) -->
        <div v-if="withDce" class="mt-4 border-t border-line pt-3" data-test="nfdce-dce">
          <p class="text-[15px] font-semibold text-ink">DC-e no Mercado Livre</p>
          <p v-if="dce.sending.value" class="mt-1 text-[13px] text-ink-2">Pedindo a DC-e…</p>
          <p v-else-if="dce.sendError.value" class="mt-1 text-[13px] text-danger" role="alert">{{ dce.sendError.value }}</p>
          <p v-for="b in dce.blocked.value" :key="b.order_id" class="mt-1 text-[13px] text-danger" data-test="nfdce-dce-bloqueada">Venda #{{ b.order_id }}: {{ b.reason }}</p>
          <ul class="mt-2 space-y-1 text-[13px]">
            <li v-for="r in results" :key="`dce-${r.order_id}`" data-test="nfdce-dce-resultado">
              <span class="font-semibold text-ink">{{ (r.order_ids?.length ?? 1) > 1 ? `Carrinho · vendas ${r.order_ids!.join(', ')}` : `Venda #${r.order_id}` }}:</span>
              <template v-if="dceSkipped.includes(r)"><span class="text-danger"> DC-e não emitida, porque a nota deu erro.</span></template>
              <template v-else-if="!dceFor(r)"><span class="text-ink-3"> —</span></template>
              <template v-else-if="dceFor(r)!.status === 'processando'"><span class="text-ink-2"> DC-e emitindo no Mercado Livre…</span></template>
              <template v-else-if="dceFor(r)!.status === 'erro'"><span class="text-danger"> DC-e com erro: {{ dceFor(r)!.error }}</span></template>
              <template v-else><span class="text-success"> DC-e emitida<template v-if="dceFor(r)!.dce_key"> · nº {{ dceFor(r)!.dce_key }}</template></span>
                <DceFiles class="ml-1" :client="client" :account-id="accountId" :emission="dceFor(r)!" /></template>
            </li>
          </ul>
          <p v-if="dce.pending.value" class="mt-2 text-[12px] text-ink-3">Pode fechar: a DC-e continua e o resultado aparece na venda.</p>
        </div>
        <div class="mt-4 flex justify-end"><button type="button" class="nbtn-primary" @click="close">Fechar</button></div>
      </template>

      <template v-else>
        <!-- valor da nota -->
        <fieldset class="mt-4">
          <legend class="text-[14px] font-semibold text-ink">Valor da nota</legend>
          <div class="mt-2 grid gap-2 sm:grid-cols-3">
            <label v-for="m in MODES" :key="m.value" class="flex cursor-pointer items-start gap-2 rounded-[10px] border px-3 py-2" :class="mode === m.value ? 'border-primary bg-primary-soft' : 'border-line'">
              <input v-model="mode" type="radio" name="nf-valor" :value="m.value" class="mt-1" :data-test="`nf-modo-${m.value}`" />
              <span><span class="block text-[14px] font-semibold text-ink">{{ m.label }}</span><span class="block text-[12px] text-ink-3">{{ m.hint }}</span></span>
            </label>
          </div>
        </fieldset>

        <p class="mt-3 rounded-[10px] border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink-2" role="note" data-test="nf-aviso-pedido">
          O Lunna cria um pedido no ERP (marcador <strong>Saída {{ accountName }}</strong>) para gerar a nota. Depois de autorizada, o pedido passa para "Enviado".
        </p>

        <label class="mt-3 block max-w-md">
          <span class="text-[14px] font-semibold text-ink">Natureza da operação</span>
          <select v-if="preview?.natures.length" v-model="natureId" class="input mt-1 h-10 w-full" data-test="nf-natureza">
            <option v-for="n in preview.natures" :key="n.id" :value="n.id">{{ n.name }}</option>
          </select>
          <span v-else-if="preview" class="mt-1 block text-[13px] text-ink-3">{{ preview.nature_error ?? 'A padrão do ERP.' }}</span>
        </label>

        <p v-if="withDce" class="mt-3 rounded-[10px] border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink" data-test="nfdce-aviso">
          O Lunna vai emitir a <strong>nota fiscal no ERP</strong> e, em seguida, a <strong>DC-e no Mercado Livre</strong> de cada
          carrinho. São documentos fiscais: depois de emitidos, não dá para desfazer. Carrinho em que a nota der erro fica sem DC-e.
        </p>
        <p v-if="loadError" class="mt-3 text-[13px] text-danger" role="alert">{{ loadError }}</p>

        <!-- conferência -->
        <div class="mt-4 space-y-3" :class="loading ? 'opacity-60' : ''" data-test="nf-conferencia">
          <p v-if="loading && !preview" class="text-[13px] text-ink-3">Lendo as vendas e os dados do comprador…</p>
          <section v-for="s in preview?.sales ?? []" :key="s.order_id" class="rounded-[12px] border border-line p-3" data-test="nf-venda">
            <div class="flex flex-wrap items-baseline justify-between gap-2">
              <p class="text-[14px] font-semibold text-ink">
                <template v-if="cartSize(s) > 1">Carrinho #{{ s.pack_id }} · vendas {{ s.order_ids!.join(', ') }}</template>
                <template v-else>Venda #{{ s.order_id }}</template>
                <span class="font-normal text-ink-3">· {{ dateTimeShort(s.date) }}</span>
              </p>
              <p class="text-[14px] font-bold text-ink" data-numeric>{{ brl(totalOf(s)) }}</p>
            </div>
            <p v-if="cartNote(s)" class="mt-1 rounded-[8px] bg-primary-soft px-2 py-1 text-[12px] font-semibold text-primary" data-test="nf-carrinho">{{ cartNote(s) }}</p>
            <p class="mt-1 text-[13px] text-ink-2">
              <span class="font-semibold text-ink">{{ s.buyer.name ?? 'Comprador' }}</span>
              <template v-if="s.buyer.doc"> · {{ s.buyer.doc_type }} {{ s.buyer.doc }}</template>
            </p>
            <p class="text-[12px] text-ink-3">{{ address(s.buyer.address) || 'endereço não informado' }}</p>
            <table class="mt-2 w-full text-[13px]">
              <thead><tr class="text-left text-[12px] text-ink-3"><th class="py-1 font-medium">Item</th><th class="w-16 py-1 text-right font-medium">Qtd.</th><th class="w-32 py-1 text-right font-medium">Valor unit.</th><th class="w-28 py-1 text-right font-medium">Total</th></tr></thead>
              <tbody>
                <tr v-for="i in s.items" :key="lineKey(i)" class="border-t border-line">
                  <td class="py-1.5 pr-2"><p class="line-clamp-1 text-ink" :title="i.title">{{ i.title }}</p><p class="text-[12px] text-ink-3">{{ i.sku ?? 'sem SKU' }} · venda {{ brl(i.sale_unit) }}<template v-if="i.cost_unit !== null"> · custo {{ brl(i.cost_unit) }}</template></p></td>
                  <td class="py-1.5 text-right" data-numeric>{{ int(i.quantity) }}</td>
                  <td class="py-1.5 text-right" data-numeric>
                    <input v-if="mode === 'outro'" v-model="values[s.order_id]![lineKey(i)]" type="text" inputmode="decimal" class="input h-8 w-28 text-right" :aria-label="`Valor unitário de ${i.sku ?? i.title}`" data-test="nf-valor-item" />
                    <template v-else>{{ i.unit !== null ? brl(i.unit) : '—' }}</template>
                  </td>
                  <td class="py-1.5 text-right" data-numeric>{{ brl(unitOf(s.order_id, i) * i.quantity) }}</td>
                </tr>
              </tbody>
            </table>
            <ul v-if="problemsOf(s).length" class="mt-2 space-y-0.5 text-[12px] text-danger" data-test="nf-problemas">
              <li v-for="p in problemsOf(s)" :key="p" class="flex items-start gap-1"><ExclamationTriangleIcon class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{{ p }}</li>
            </ul>
          </section>
        </div>

        <div class="mt-4 flex flex-wrap items-center justify-end gap-2">
          <p v-if="preview && blocked.length" class="mr-auto text-[13px] text-ink-2">{{ int(blocked.length) }} {{ blocked.length === 1 ? 'venda fica' : 'vendas ficam' }} de fora até resolver o que falta.</p>
          <button type="button" class="nbtn-ghost" :disabled="sending" @click="close">Cancelar</button>
          <button type="button" class="nbtn-primary" :disabled="(!ready.length && !dceOnly.length) || sending || loading" data-test="nf-emitir" @click="send">
            <span v-if="sending" class="nbtn-spin" aria-hidden="true" />{{ sending ? 'Emitindo…' : withDce ? `Emitir ${ready.length} ${ready.length === 1 ? 'nota' : 'notas'} e DC-e` : `Emitir ${ready.length} ${ready.length === 1 ? 'nota' : 'notas'}` }}
          </button>
        </div>
      </template>
    </div>
  </div>
</template>
