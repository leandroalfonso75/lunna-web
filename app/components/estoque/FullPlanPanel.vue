<script setup lang="ts">
import { ArrowDownTrayIcon, ChevronDownIcon, ChevronRightIcon, MagnifyingGlassIcon, PhotoIcon, PlusIcon, TrashIcon, TruckIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, reactive, ref, watch } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl } from '../../lib/format'
import { useSessionStore } from '../../stores/session'
import FullStatusBadges, { type CatalogInfo } from './FullStatusBadges.vue'

/**
 * "Montar envio Full" (16/12/2026, pedido do dono) — 1ª etapa: painel por cima da tela (sem trocar de página) com a
 * sugestão de envio ao Fulfillment por variação, para um ou mais anúncios da conta escolhida. Os ajustes recalculam na
 * hora; a coluna "Enviar" é editável; baixa a planilha do envio e a lista do que falta comprar.
 * "A caminho" (26/12/2026, pedido do dono): o que já foi mandado ao Full e ainda não chegou é descontado da sugestão. A API
 * do Mercado Livre não lista os envios; o envio é registrado aqui ("Registrar envio a caminho") e o Lunna confere a
 * chegada nas operações de estoque do Full.
 * Ao abrir sem anúncios (26/12/2026, pedido do dono), antes do passo 1: "Você tem envio a caminho?" — Sim abre o anexo do
 * PDF dos produtos gerado pelo Mercado Livre na página do envio (um ou mais, um por envio); a prévia mostra o que foi
 * reconhecido e o envio é registrado com o número e a entrada prevista. Envio já registrado não entra de novo.
 */
const props = defineProps<{ itemIds: string[]; accountId?: string | null }>()
const emit = defineEmits<{ close: [] }>()

interface Row {
  item_id: string; family_id?: string | null; group: string; title: string; sku: string | null; thumbnail: string | null; status: string; logistic_type: string | null
  sales_period: number; sales_30d: number; sales_60d: number; per_day: number; full_stock: number; in_transit: number; available: number | null
  suggested: number; send: number; missing: number; unit_cost: number | null; tags: string[]
  full_status?: 'full' | 'ja_esteve' | 'nunca'; catalog?: CatalogInfo | null; inventory_id?: string | null; listings?: { item_id: string; title: string; catalog: boolean }[]
}
interface Plan { rows: Row[]; stock_source: 'erp' | 'lunna'; summary: Record<string, number> }

const { $api } = useNuxtApp()
const session = useSessionStore()
const toast = useToast()
const accountId = computed(() => props.accountId ?? session.selectedAccountId)
const accountName = computed(() => session.mlAccounts.find((a) => a.id === accountId.value)?.nickname)
const opts = reactive({ cover_days: 30, base_days: 30, zero_sales: 'skip' as 'skip' | 'one' })
const plan = ref<Plan | null>(null)
const loading = ref(false)
const error = ref('')
const edited = reactive<Record<string, number>>({})
const filter = ref<'todas' | 'enviar' | 'falta' | 'sem_venda' | 'negativo'>('todas')
const sort = ref<'vendidos' | 'sku' | 'enviar'>('vendidos')
const closed = reactive<Record<string, boolean>>({})
const downloading = ref<string | null>(null)

// anúncios do plano (16/12/2026, pedido do dono): um ou vários, escolhidos aqui mesmo pela busca; recalcula ao mudar
interface Pick { item_id: string; family_id: string | null; title: string; sku: string | null; thumbnail: string | null; variations: number }
const picked = ref<Pick[]>(props.itemIds.map((id) => ({ item_id: id, family_id: null, title: id, sku: null, thumbnail: null, variations: 1 })))
const ids = computed(() => picked.value.map((p) => p.item_id))
const query = ref('')
const results = ref<Pick[]>([])
const searching = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | null = null
watch(query, (q) => {
  if (searchTimer) clearTimeout(searchTimer)
  if (q.trim().length < 2) { results.value = []; return }
  searchTimer = setTimeout(async () => {
    searching.value = true
    try {
      results.value = (await $api<{ results: Pick[] }>('/api/full_plan/search', { query: { account_id: accountId.value, q: q.trim() } })).results
    } catch {
      results.value = []
    } finally {
      searching.value = false
    }
  }, 300)
})
// passo 1 (16/12/2026, pedido do dono): os anúncios da conta com sugestão de envio, para marcar; depois "Avançar"
interface Candidate extends Pick {
  sales_period: number; full_stock: number; in_transit: number; available: number; suggested: number; missing: number
  full_status?: 'full' | 'ja_esteve' | 'nunca'; catalog?: CatalogInfo | null; catalog_and_traditional?: boolean
}
const step = ref<'caminho' | 'escolher' | 'plano'>(props.itemIds.length ? 'plano' : 'caminho')
const candidates = ref<Candidate[]>([])
const extras = ref<Pick[]>([])
const chosen = ref<string[]>([])
const loadingCands = ref(false)
const candFilter = ref('')
const addOpen = ref(false)
async function loadCandidates() {
  loadingCands.value = true
  try {
    candidates.value = (await $api<{ candidates: Candidate[] }>('/api/full_plan/candidates', { query: { account_id: accountId.value } })).candidates
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível carregar as sugestões.'))
  } finally {
    loadingCands.value = false
  }
}
// a lista do passo 1 já vai sendo calculada enquanto a pergunta do envio a caminho está na tela
if (step.value !== 'plano') void loadCandidates()

// envios ao Full a caminho (26/12/2026): registrados aqui; descontados da sugestão até chegarem
interface InboundLine { item_id: string; sku: string | null; title: string; quantity: number; received: number }
interface Inbound { id: string; reference: string | null; status: 'a_caminho' | 'recebido' | 'cancelado' | 'expirado'; sent_at: string; expected_at: string | null; checked_at: string | null; units: number; received: number; in_transit: number; lines: InboundLine[] }
const inbounds = ref<Inbound[]>([])
const openInbounds = computed(() => inbounds.value.filter((i) => i.status === 'a_caminho'))
const inboundsOpen = ref(false)
const checking = ref(false)
async function loadInbounds() {
  try {
    inbounds.value = (await $api<{ inbounds: Inbound[] }>('/api/full_inbounds', { query: { account_id: accountId.value } })).inbounds
  } catch {
    inbounds.value = []
  }
}
void loadInbounds()
async function reloadAll() {
  await loadInbounds()
  if (step.value === 'plano') await load()
  else await loadCandidates()
}

// pergunta antes do passo 1: envio a caminho? anexar o PDF dos produtos gerado pelo ML
interface PdfLine { inventory_id: string; sku: string | null; title: string; quantity: number | null; item_id: string | null; item_title: string | null }
interface PdfPreview { name: string; error?: string; reference?: string; total?: number | null; sum?: number; total_ok?: boolean; already?: Inbound | null; lines?: PdfLine[]; expected?: string }
const hasInbound = ref<boolean | null>(null)
const previews = ref<PdfPreview[]>([])
const reading = ref(false)
const saving = ref(false)
async function readPdfs(list: FileList | null) {
  if (!list?.length) return
  const form = new FormData()
  Array.from(list).forEach((f) => form.append('files[]', f))
  reading.value = true
  try {
    const res = await $api<{ files: PdfPreview[] }>('/api/full_inbounds/parse', { method: 'POST', query: { account_id: accountId.value }, body: form })
    const known = new Set(previews.value.map((p) => p.reference).filter(Boolean))
    previews.value = [...previews.value, ...res.files.filter((f) => !f.reference || !known.has(f.reference)).map((f) => ({ ...f, expected: '' }))]
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível ler o arquivo.'))
  } finally {
    reading.value = false
  }
}
const importable = computed(() => previews.value.filter((p) => !p.error && !p.already && (p.lines ?? []).some((l) => l.item_id && l.quantity)))
const matchedUnits = (p: PdfPreview) => (p.lines ?? []).filter((l) => l.item_id).reduce((s, l) => s + (l.quantity ?? 0), 0)
async function saveImports() {
  if (saving.value) return
  saving.value = true
  try {
    for (const p of importable.value) {
      const lines = (p.lines ?? []).filter((l) => l.item_id && l.quantity).map((l) => ({ item_id: l.item_id, inventory_id: l.inventory_id, quantity: l.quantity }))
      await $api('/api/full_inbounds', { method: 'POST', query: { account_id: accountId.value }, body: { reference: p.reference, expected_at: p.expected || null, lines } })
    }
    toast.success(importable.value.length === 1 ? `Envio #${importable.value[0]!.reference} registrado como "a caminho".` : `${importable.value.length} envios registrados como "a caminho".`)
    previews.value = []
    await loadInbounds()
    await loadCandidates()
    step.value = 'escolher'
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível registrar o envio.'))
    await loadInbounds()
  } finally {
    saving.value = false
  }
}
function skipInbound() {
  step.value = 'escolher'
}
async function closeInbound(i: Inbound, status: 'recebido' | 'cancelado') {
  try {
    await $api(`/api/full_inbounds/${i.id}`, { method: 'PATCH', query: { account_id: accountId.value }, body: { status } })
    toast.success(status === 'recebido' ? 'Envio marcado como recebido.' : 'Envio cancelado.')
    await reloadAll()
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível atualizar o envio.'))
  }
}
async function checkArrivals() {
  if (checking.value) return
  checking.value = true
  try {
    await $api('/api/full_inbounds/refresh', { method: 'POST', query: { account_id: accountId.value } })
    await reloadAll()
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível conferir no Mercado Livre agora.'))
  } finally {
    checking.value = false
  }
}
const day = (iso: string) => new Date(iso).toLocaleDateString('pt-BR')
const norm = (t: string) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const listed = computed(() => {
  const q = norm(candFilter.value.trim())
  const all: (Candidate | Pick)[] = [...extras.value, ...candidates.value]
  return q ? all.filter((c) => norm(`${c.title} ${c.item_id} ${c.family_id ?? ''} ${c.sku ?? ''}`).includes(q)) : all
})
const allChosen = computed(() => listed.value.length > 0 && listed.value.every((c) => chosen.value.includes(c.item_id)))
function toggleChoice(id: string, on: boolean) { chosen.value = on ? [...new Set([...chosen.value, id])] : chosen.value.filter((x) => x !== id) }
function toggleAll(on: boolean) { listed.value.forEach((c) => toggleChoice(c.item_id, on)) }
function addExtra(r: Pick) {
  if (![...extras.value, ...candidates.value].some((c) => c.item_id === r.item_id || (r.family_id && c.family_id === r.family_id))) extras.value = [r, ...extras.value]
  const same = [...extras.value, ...candidates.value].find((c) => c.item_id === r.item_id || (r.family_id && c.family_id === r.family_id))
  toggleChoice(same?.item_id ?? r.item_id, true)
  query.value = ''
  results.value = []
  addOpen.value = false
}
function advance() {
  const all: (Candidate | Pick)[] = [...extras.value, ...candidates.value]
  picked.value = chosen.value.map((id) => all.find((c) => c.item_id === id)).filter((c): c is Pick => !!c)
    .map((c) => ({ item_id: c.item_id, family_id: c.family_id, title: c.title, sku: c.sku, thumbnail: c.thumbnail, variations: c.variations }))
  step.value = 'plano'
}
function back() {
  chosen.value = picked.value.map((p) => p.item_id)
  if (!candidates.value.length) void loadCandidates()
  step.value = 'escolher'
}

const isPicked = (r: Pick) => picked.value.some((p) => p.item_id === r.item_id || (r.family_id && p.family_id === r.family_id))
function add(r: Pick) {
  if (step.value === 'escolher') return addExtra(r)
  if (!isPicked(r)) picked.value = [...picked.value, r]
  query.value = ''
  results.value = []
}
function remove(p: Pick) {
  const gone = new Set(rowsOfPick(p).map((r) => r.item_id))
  excluded.value = excluded.value.filter((id) => !gone.has(id))
  picked.value = picked.value.filter((x) => x !== p)
}

// excluir do envio no passo 2 (29/12/2026, pedido do dono): o anúncio inteiro (sai do plano, e volta desmarcado no passo 1)
// ou só uma ou mais variações (somem da lista, do resumo, da planilha e do registro "a caminho"); excluir todas tira o anúncio
const excluded = ref<string[]>([])
const belongs = (p: Pick, r: Row) => r.item_id === p.item_id || (!!p.family_id && r.family_id === p.family_id) || (r.listings ?? []).some((l) => l.item_id === p.item_id)
const rowsOfPick = (p: Pick) => (plan.value?.rows ?? []).filter((r) => belongs(p, r))
const picksOfGroup = (name: string) => picked.value.filter((p) => (plan.value?.rows ?? []).some((r) => r.group === name && belongs(p, r)))
const excludedIn = (name: string) => (plan.value?.rows ?? []).filter((r) => r.group === name && excluded.value.includes(r.item_id)).length
function excludeRow(r: Row) {
  excluded.value = [...new Set([...excluded.value, r.item_id])]
  // sem nenhuma variação restante, o anúncio sai do plano
  for (const p of picked.value.filter((x) => belongs(x, r))) {
    const mine = rowsOfPick(p)
    if (mine.length && mine.every((x) => excluded.value.includes(x.item_id))) remove(p)
  }
}
function excludeGroup(name: string) {
  const picks = picksOfGroup(name)
  if (picks.length) return picks.forEach(remove)
  // sem o anúncio escolhido identificado (não deveria acontecer): ao menos tira as variações da lista
  ;(plan.value?.rows ?? []).filter((r) => r.group === name).forEach(excludeRow)
}
function restoreGroup(name: string) {
  const ids = new Set((plan.value?.rows ?? []).filter((r) => r.group === name).map((r) => r.item_id))
  excluded.value = excluded.value.filter((id) => !ids.has(id))
}

let lastOpts = ''
async function load() {
  loading.value = true
  error.value = ''
  try {
    if (!ids.value.length || step.value !== 'plano') { plan.value = null; return }
    plan.value = await $api<Plan>('/api/full_plan', { method: 'POST', query: { account_id: accountId.value }, body: { item_ids: ids.value, ...opts } })
    // quantidades digitadas só voltam à sugestão quando mudam os ajustes (cobrir, vendas, sem venda); tirar ou pôr anúncio mantém
    const optsKey = `${opts.cover_days}|${opts.base_days}|${opts.zero_sales}`
    if (optsKey !== lastOpts) Object.keys(edited).forEach((k) => delete edited[k])
    lastOpts = optsKey
    // os nomes dos anúncios escolhidos vêm do cálculo (quem veio da lista de Anúncios chega só com o número)
    picked.value = picked.value.map((p) => {
      const r = plan.value!.rows.find((x) => x.item_id === p.item_id)
      return r && p.title === p.item_id ? { ...p, title: r.group, family_id: r.family_id ?? null, thumbnail: r.thumbnail, variations: plan.value!.rows.filter((x) => x.group === r.group).length } : p
    })
  } catch (err) {
    error.value = apiErrorMessage(err, 'Não foi possível montar o envio agora.')
  } finally {
    loading.value = false
  }
}
// chave em texto: o nome dos anúncios é preenchido depois do cálculo e não pode recalcular de novo (evita laço)
watch(() => `${step.value}|${opts.cover_days}|${opts.base_days}|${opts.zero_sales}|${ids.value.join(',')}`, load, { immediate: true })

const keyOf = (r: Row) => r.item_id
const need = (r: Row) => r.suggested + r.missing
const sendOf = (r: Row) => edited[keyOf(r)] ?? r.send
// falta comprar = o que o estoque não cobre da meta; enviar menos por escolha não vira "falta" (16/12/2026)
const missingOf = (r: Row) => r.missing
function setSend(r: Row, raw: string) {
  const n = Math.max(0, Math.floor(Number(raw) || 0))
  if (n === r.send) delete edited[keyOf(r)]
  else edited[keyOf(r)] = n
}
const overAvailable = (r: Row) => r.available !== null && sendOf(r) > Math.max(r.available, 0)

const rows = computed(() => (plan.value?.rows ?? []).filter((r) => !excluded.value.includes(r.item_id)))
const summary = computed(() => ({
  units: rows.value.reduce((s, r) => s + sendOf(r), 0),
  variations: rows.value.filter((r) => sendOf(r) > 0).length,
  missing: rows.value.reduce((s, r) => s + missingOf(r), 0),
  value: rows.value.reduce((s, r) => s + sendOf(r) * (r.unit_cost ?? 0), 0),
  noCost: rows.value.filter((r) => sendOf(r) > 0 && r.unit_cost === null).length
}))
const counts = computed(() => ({
  todas: rows.value.length,
  enviar: rows.value.filter((r) => sendOf(r) > 0).length,
  falta: rows.value.filter((r) => missingOf(r) > 0).length,
  sem_venda: rows.value.filter((r) => r.tags.includes('sem_venda')).length,
  negativo: rows.value.filter((r) => r.tags.includes('negativo')).length
}))
const visible = computed(() => {
  const list = rows.value.filter((r) => {
    if (filter.value === 'enviar') return sendOf(r) > 0
    if (filter.value === 'falta') return missingOf(r) > 0
    if (filter.value === 'sem_venda' || filter.value === 'negativo') return r.tags.includes(filter.value)
    return true
  })
  const by = sort.value
  return [...list].sort((a, b) => (by === 'sku' ? String(a.sku).localeCompare(String(b.sku)) : by === 'enviar' ? sendOf(b) - sendOf(a) : b.sales_period - a.sales_period))
})
const groups = computed(() => {
  const g: { name: string; rows: Row[] }[] = []
  for (const r of visible.value) {
    const found = g.find((x) => x.name === r.group)
    if (found) found.rows.push(r)
    else g.push({ name: r.group, rows: [r] })
  }
  return g
})
/** nome curto da variação: o título sem o começo comum do grupo */
function variationLabel(r: Row) {
  const base = r.group.toLowerCase()
  const t = r.title
  return t.toLowerCase().startsWith(base) && t.length > base.length + 1 ? t.slice(base.length).replace(/^[\s\-–]+/, '') : t
}

async function download(kind: 'envio' | 'compra') {
  if (downloading.value) return
  downloading.value = kind
  try {
    const body = { kind, rows: rows.value.map((r) => ({ item_id: r.item_id, sku: r.sku, title: r.title, send: sendOf(r), missing: missingOf(r), unit_cost: r.unit_cost })) }
    const blob = await ($api as (u: string, o: Record<string, unknown>) => Promise<Blob>)('/api/full_plan/sheet', { method: 'POST', query: { account_id: accountId.value }, body, responseType: 'blob' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${kind === 'compra' ? 'lista-de-compra' : 'envio-full'}-${new Date().toISOString().slice(0, 10)}.xlsx`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível gerar a planilha.'))
  } finally {
    downloading.value = null
  }
}

const TAGS: Record<string, { label: (r: Row) => string; cls: string }> = {
  enviar: { label: (r) => `enviar ${sendOf(r)}`, cls: 'bg-success-soft text-success' },
  falta: { label: (r) => `falta comprar ${missingOf(r)}`, cls: 'bg-warning-soft text-warning' },
  sem_venda: { label: () => 'sem venda', cls: 'bg-surface-2 text-ink-3' },
  negativo: { label: () => 'estoque negativo: confira', cls: 'bg-danger-soft text-danger' },
  sem_sku: { label: () => 'sem SKU', cls: 'bg-danger-soft text-danger' },
  a_caminho: { label: (r) => `${r.in_transit} a caminho`, cls: 'bg-info-soft text-info' }
}
function tagsOf(r: Row) {
  const t: string[] = []
  if (sendOf(r) > 0) t.push('enviar')
  if (missingOf(r) > 0) t.push('falta')
  for (const x of ['a_caminho', 'sem_venda', 'negativo', 'sem_sku']) if (r.tags.includes(x)) t.push(x)
  return t
}
// registrar o envio montado (as quantidades da coluna "Enviar") como "a caminho"
const registerOpen = ref(false)
const registerRef = ref('')
const registerDate = ref(new Date().toISOString().slice(0, 10))
const registering = ref(false)
async function registerInbound() {
  if (registering.value) return
  const lines = rows.value.filter((r) => sendOf(r) > 0).map((r) => ({ item_id: r.item_id, quantity: sendOf(r) }))
  if (!lines.length) return
  registering.value = true
  try {
    await $api('/api/full_inbounds', { method: 'POST', query: { account_id: accountId.value }, body: { reference: registerRef.value, sent_at: `${registerDate.value}T12:00:00-03:00`, lines } })
    toast.success('Envio registrado: essas unidades contam como "a caminho" até chegarem ao Full.')
    registerOpen.value = false
    registerRef.value = ''
    await reloadAll()
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível registrar o envio.'))
  } finally {
    registering.value = false
  }
}

const seg = (on: boolean) => (on ? 'bg-primary text-white border-primary' : 'bg-surface text-ink-2 border-line hover:border-primary hover:text-ink')
</script>

<template>
  <div class="fixed inset-0 z-[70] flex justify-end bg-black/40" role="dialog" aria-modal="true" aria-label="Montar envio Full" data-test="envio-full" @click.self="emit('close')">
    <div class="flex h-full w-full max-w-6xl flex-col bg-bg shadow-lift">
      <!-- topo -->
      <div class="flex items-center gap-3 border-b border-line bg-surface px-5 py-3">
        <TruckIcon class="h-6 w-6 text-primary" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <p class="text-[17px] font-semibold text-ink">Montar envio Full</p>
          <p class="truncate text-[12px] text-ink-3">{{ accountName }} · <template v-if="step === 'caminho'">antes de começar: envios a caminho</template><template v-else-if="step === 'escolher'">passo 1 de 2: escolher os anúncios</template><template v-else>passo 2 de 2: {{ picked.length }} {{ picked.length === 1 ? 'anúncio' : 'anúncios' }} (as variações entram sozinhas)</template> · estoque {{ plan?.stock_source === 'lunna' ? 'do Lunna' : 'do ERP' }}</p>
        </div>
        <button type="button" class="rounded-card p-2 text-ink-2 hover:bg-surface-2" aria-label="Fechar" data-test="envio-full-fechar" @click="emit('close')"><XMarkIcon class="h-5 w-5" /></button>
      </div>

      <!-- antes do passo 1: tem envio a caminho? (anexar o PDF dos produtos gerado pelo ML) -->
      <div v-if="step === 'caminho'" class="flex-1 space-y-4 overflow-y-auto p-5" data-test="envio-full-caminho">
        <div>
          <p class="text-[15px] font-semibold text-ink">Você tem envio a caminho? Se sim, anexe o arquivo dos produtos gerado pelo Mercado Livre</p>
          <p class="text-[12px] text-ink-3">É o PDF "instruções de preparação" da página do envio no Mercado Livre. As unidades dele são descontadas da sugestão até chegarem ao Full.</p>
        </div>
        <div v-if="openInbounds.length" class="card p-3 text-[13px]" data-test="envio-full-caminho-registrados">
          <p class="mb-1 font-semibold text-ink">Envios já registrados (não precisa anexar de novo)</p>
          <ul class="space-y-0.5">
            <li v-for="i in openInbounds" :key="i.id" class="text-ink-2">
              {{ i.reference ? `Envio #${i.reference}` : 'Envio sem número' }} · {{ i.in_transit }} un. a caminho<template v-if="i.expected_at"> · entrada prevista {{ day(`${i.expected_at}T12:00:00`) }}</template>
            </li>
          </ul>
        </div>
        <div class="flex gap-2">
          <button type="button" class="h-9 rounded-full border px-5 font-medium" :class="seg(hasInbound === true)" data-test="envio-full-caminho-sim" @click="hasInbound = true">Sim</button>
          <button type="button" class="h-9 rounded-full border px-5 font-medium" :class="seg(hasInbound === false)" data-test="envio-full-caminho-nao" @click="skipInbound">Não</button>
        </div>
        <div v-if="hasInbound" class="space-y-3">
          <label class="flex cursor-pointer flex-col items-center gap-1 rounded-card border-2 border-dashed border-line bg-surface p-5 text-center text-[13px] text-ink-2 hover:border-primary">
            <span class="font-semibold text-ink">{{ reading ? 'Lendo…' : 'Anexar PDF do envio' }}</span>
            <span class="text-[12px] text-ink-3">Um arquivo por envio; pode escolher vários de uma vez.</span>
            <input type="file" accept="application/pdf,.pdf" multiple class="sr-only" data-test="envio-full-caminho-arquivo" @change="readPdfs(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''" />
          </label>
          <div v-for="(p, idx) in previews" :key="`${p.name}-${idx}`" class="card p-3 text-[13px]" :data-test="`envio-full-previa-${p.reference ?? idx}`">
            <p v-if="p.error" class="text-danger">{{ p.name }}: {{ p.error }}</p>
            <template v-else>
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-semibold text-ink">Envio #{{ p.reference }}</span>
                <span class="text-ink-3">{{ p.lines?.length }} produtos · {{ p.sum }} unidades</span>
                <span v-if="p.already" class="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-3">já registrado: não será importado de novo</span>
                <span v-else-if="!p.total_ok" class="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning">o arquivo diz {{ p.total }} unidades e o Lunna leu {{ p.sum }}: confira</span>
                <label v-if="!p.already" class="ml-auto flex items-center gap-1.5 text-ink-3">Entrada prevista
                  <input v-model="p.expected" type="date" class="input h-8 w-40" data-test="envio-full-previa-data" />
                </label>
              </div>
              <table v-if="!p.already" class="mt-2 w-full text-[12px]">
                <thead><tr class="text-left text-[11px] uppercase tracking-wide text-ink-3"><th class="font-semibold">Código ML</th><th class="font-semibold">SKU</th><th class="font-semibold">Anúncio nesta conta</th><th class="text-right font-semibold">Unidades</th></tr></thead>
                <tbody>
                  <tr v-for="l in p.lines" :key="l.inventory_id" class="border-t border-line">
                    <td class="py-1 font-mono">{{ l.inventory_id }}</td><td class="font-mono">{{ l.sku ?? '—' }}</td>
                    <td><span v-if="l.item_id" class="text-ink">{{ l.item_title }} <span class="text-ink-3">{{ l.item_id }}</span></span><span v-else class="text-warning">não encontrado nesta conta (fica de fora)</span></td>
                    <td class="text-right" data-numeric>{{ l.quantity ?? '?' }}</td>
                  </tr>
                </tbody>
              </table>
              <p v-if="!p.already" class="mt-1 text-[12px] text-ink-3">{{ matchedUnits(p) }} unidades reconhecidas serão registradas como "a caminho".</p>
            </template>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <button type="button" class="btn-primary h-9" :disabled="!importable.length || saving" data-test="envio-full-caminho-registrar" @click="saveImports">{{ saving ? 'Registrando…' : `Registrar ${importable.length === 1 ? 'envio' : `${importable.length} envios`} e continuar` }}</button>
            <button type="button" class="btn-link text-[13px]" data-test="envio-full-caminho-pular" @click="skipInbound">continuar sem registrar</button>
          </div>
        </div>
      </div>

      <!-- passo 1: escolher os anúncios (os com sugestão de envio; "adicionar" para os que não estão na lista) -->
      <div v-if="step === 'escolher'" class="flex-1 space-y-3 overflow-y-auto p-5" data-test="envio-full-passo1">
        <div>
          <p class="text-[15px] font-semibold text-ink">1. Escolha os anúncios do envio</p>
          <p class="text-[12px] text-ink-3">Anúncios desta conta com sugestão de envio para 30 dias de vendas (o que falta no Full, descontado o que já está a caminho, até o estoque disponível). Marque os que quer e clique em Avançar.</p>
        </div>
        <!-- envios a caminho -->
        <div class="card p-3 text-[13px]" data-test="envio-full-a-caminho">
          <div class="flex flex-wrap items-center gap-2">
            <TruckIcon class="h-4 w-4 text-info" aria-hidden="true" />
            <span class="text-ink"><template v-if="openInbounds.length"><strong>{{ openInbounds.reduce((s, i) => s + i.in_transit, 0) }}</strong> unidades a caminho do Full em {{ openInbounds.length }} {{ openInbounds.length === 1 ? 'envio' : 'envios' }} (já descontadas da sugestão)</template><template v-else>Nenhum envio a caminho registrado</template></span>
            <button v-if="inbounds.length" type="button" class="btn-link text-[12px]" data-test="envio-full-a-caminho-ver" @click="inboundsOpen = !inboundsOpen">{{ inboundsOpen ? 'esconder' : 'ver envios' }}</button>
            <button v-if="openInbounds.length" type="button" class="btn-secondary ml-auto h-8 text-[12px]" :disabled="checking" data-test="envio-full-conferir" @click="checkArrivals">{{ checking ? 'Conferindo…' : 'Conferir chegada no Mercado Livre' }}</button>
          </div>
          <p class="mt-1 text-[11px] text-ink-3">O Mercado Livre não informa os envios ao Full pela API. Registre cada envio uma vez: anexando o PDF do envio ao abrir o "Montar envio Full" ou, no passo 2, em "Registrar envio a caminho". O Lunna confere a chegada sozinho e tira do "a caminho" o que for recebido.</p>
          <ul v-if="inboundsOpen" class="mt-2 divide-y divide-line">
            <li v-for="i in inbounds" :key="i.id" class="flex flex-wrap items-center gap-2 py-1.5" :data-test="`envio-full-inbound-${i.id}`">
              <span class="text-ink">{{ i.reference || 'Envio sem número' }}</span>
              <span class="text-[12px] text-ink-3">registrado em {{ day(i.sent_at) }}<template v-if="i.expected_at"> · entrada prevista {{ day(`${i.expected_at}T12:00:00`) }}</template> · {{ i.units }} un. · recebidas {{ i.received }}<template v-if="i.status === 'a_caminho'"> · a caminho {{ i.in_transit }}</template></span>
              <span class="rounded-full px-2 py-0.5 text-[11px] font-semibold" :class="i.status === 'a_caminho' ? 'bg-info-soft text-info' : 'bg-surface-2 text-ink-3'">{{ { a_caminho: 'a caminho', recebido: 'recebido', cancelado: 'cancelado', expirado: 'expirado (60 dias)' }[i.status] }}</span>
              <template v-if="i.status === 'a_caminho'">
                <button type="button" class="btn-link ml-auto text-[12px]" @click="closeInbound(i, 'recebido')">já chegou</button>
                <button type="button" class="btn-link text-[12px] text-danger" @click="closeInbound(i, 'cancelado')">cancelar</button>
              </template>
            </li>
          </ul>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="relative min-w-[240px] flex-1">
            <MagnifyingGlassIcon class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input v-model="candFilter" type="search" class="input h-9 pl-9" placeholder="Filtrar a lista: título, SKU, número do anúncio ou do grupo" data-test="envio-full-filtrar" />
          </div>
          <button type="button" class="btn-secondary h-9 gap-1" data-test="envio-full-adicionar-abrir" @click="addOpen = !addOpen"><PlusIcon class="h-4 w-4" aria-hidden="true" /> Adicionar anúncio que não está na lista</button>
        </div>
        <div v-if="addOpen" class="relative max-w-xl">
          <input v-model="query" type="search" class="input h-9" placeholder="Código do anúncio (MLB), número do grupo, SKU ou título" aria-label="Adicionar anúncio" data-test="envio-full-busca" />
          <div v-if="query.trim().length >= 2" class="absolute left-0 right-0 top-10 z-10 max-h-72 overflow-y-auto rounded-card border border-line bg-surface p-1 shadow-lift" data-test="envio-full-resultados">
            <p v-if="!results.length" class="px-3 py-2 text-[13px] text-ink-3">{{ searching ? 'Buscando…' : 'Nenhum anúncio encontrado nesta conta.' }}</p>
            <button v-for="r in results" :key="r.item_id" type="button" class="flex w-full items-center gap-2 rounded-card px-2 py-1.5 text-left text-[13px] hover:bg-surface-2" data-test="envio-full-resultado" @click="add(r)">
              <img v-if="r.thumbnail" :src="r.thumbnail" alt="" class="h-8 w-8 rounded object-contain" />
              <span class="min-w-0 flex-1"><span class="block truncate text-ink">{{ r.title }}</span><span class="block text-[11px] text-ink-3">{{ r.variations > 1 ? `${r.variations} variações` : r.sku ?? r.item_id }}</span></span>
              <span class="shrink-0 text-[12px] font-semibold text-primary"><PlusIcon class="inline h-4 w-4" aria-hidden="true" /> adicionar</span>
            </button>
          </div>
        </div>
        <p v-if="loadingCands" class="text-[13px] text-ink-3">Calculando as sugestões…</p>
        <p v-else-if="!listed.length" class="text-[13px] text-ink-3">Nenhum anúncio com sugestão de envio{{ candFilter ? ' com esse filtro' : '' }}. Use "Adicionar anúncio que não está na lista".</p>
        <div v-else class="card overflow-x-auto">
          <table class="w-full min-w-[760px] text-[13px]">
            <thead>
              <tr class="text-left text-[11px] uppercase tracking-wide text-ink-3">
                <th class="w-10 py-2 pl-4"><input type="checkbox" class="h-4 w-4" :checked="allChosen" aria-label="Selecionar todos" data-test="envio-full-todos" @change="toggleAll(($event.target as HTMLInputElement).checked)" /></th>
                <th class="font-semibold">Anúncio</th><th class="text-right font-semibold">Variações</th><th class="text-right font-semibold">Vendas 30d</th>
                <th class="text-right font-semibold">No Full</th><th class="text-right font-semibold">A caminho</th><th class="text-right font-semibold">Estoque</th><th class="pr-4 text-right font-semibold">Sugestão</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in listed" :key="c.item_id" class="cursor-pointer border-t border-line hover:bg-surface-2" :class="chosen.includes(c.item_id) ? 'bg-primary-soft' : ''" :data-test="`envio-full-candidato-${c.item_id}`" @click="toggleChoice(c.item_id, !chosen.includes(c.item_id))">
                <td class="py-1.5 pl-4" @click.stop><input type="checkbox" class="h-4 w-4" :checked="chosen.includes(c.item_id)" :aria-label="`Escolher ${c.title}`" @change="toggleChoice(c.item_id, ($event.target as HTMLInputElement).checked)" /></td>
                <td class="py-1.5">
                  <div class="flex items-center gap-2">
                    <img v-if="c.thumbnail" :src="c.thumbnail" alt="" class="h-9 w-9 rounded object-contain" loading="lazy" />
                    <PhotoIcon v-else class="h-9 w-9 text-ink-3" aria-hidden="true" />
                    <span class="min-w-0"><span class="block max-w-[380px] truncate text-ink" :title="c.title">{{ c.title }}</span><span class="block text-[11px] text-ink-3">{{ c.family_id ? `grupo ${c.family_id}` : c.item_id }}<template v-if="!('suggested' in c)"> · adicionado</template><template v-if="'catalog_and_traditional' in c && c.catalog_and_traditional"> · tradicional + catálogo</template></span></span>
                    <FullStatusBadges v-if="'full_status' in c" class="ml-2" :full-status="c.full_status" :catalog="c.catalog" />
                  </div>
                </td>
                <td class="text-right" data-numeric>{{ c.variations }}</td>
                <td class="text-right" data-numeric>{{ 'sales_period' in c ? c.sales_period : '—' }}</td>
                <td class="text-right" data-numeric>{{ 'full_stock' in c ? c.full_stock : '—' }}</td>
                <td class="text-right" :class="'in_transit' in c && c.in_transit ? 'text-info' : ''" data-numeric>{{ 'in_transit' in c ? c.in_transit : '—' }}</td>
                <td class="text-right" data-numeric>{{ 'available' in c ? c.available : '—' }}</td>
                <td class="pr-4 text-right font-semibold text-ink" data-numeric>{{ 'suggested' in c ? c.suggested : '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div v-if="step === 'plano'" class="flex-1 space-y-4 overflow-y-auto p-5">
        <button type="button" class="btn-link text-[13px]" data-test="envio-full-voltar" @click="back">← Voltar para escolher os anúncios</button>
        <!-- anúncios do plano: escolhidos como etiquetas; a busca adiciona -->
        <div class="space-y-2" data-test="envio-full-anuncios">
          <div class="flex flex-wrap items-center gap-1.5">
            <span v-for="p in picked" :key="p.item_id" class="inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary bg-primary-soft py-0.5 pl-1 pr-1.5 text-[13px] text-ink" data-test="envio-full-anuncio">
              <img v-if="p.thumbnail" :src="p.thumbnail" alt="" class="h-6 w-6 rounded-full object-contain" />
              <span class="max-w-[260px] truncate" :title="p.title">{{ p.title }}</span>
              <span v-if="p.variations > 1" class="text-[11px] text-ink-3">{{ p.variations }} var.</span>
              <button type="button" class="rounded-full p-0.5 text-ink-3 hover:bg-white hover:text-danger" :aria-label="`Tirar ${p.title} do plano`" data-test="envio-full-anuncio-tirar" @click="remove(p)"><XMarkIcon class="h-3.5 w-3.5" /></button>
            </span>
            <span v-if="!picked.length" class="text-[13px] text-ink-3">Nenhum anúncio no plano. Busque abaixo e adicione um ou mais.</span>
          </div>
          <div class="relative max-w-xl">
            <MagnifyingGlassIcon class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input v-model="query" type="search" class="input h-9 pl-9" placeholder="Adicionar anúncio: título, SKU, número do anúncio (MLB) ou do grupo" aria-label="Buscar anúncio para o plano" data-test="envio-full-busca" />
            <div v-if="query.trim().length >= 2" class="absolute left-0 right-0 top-10 z-10 max-h-80 overflow-y-auto rounded-card border border-line bg-surface p-1 shadow-lift" data-test="envio-full-resultados">
              <p v-if="searching && !results.length" class="px-3 py-2 text-[13px] text-ink-3">Buscando…</p>
              <p v-else-if="!results.length" class="px-3 py-2 text-[13px] text-ink-3">Nenhum anúncio encontrado nesta conta.</p>
              <button v-for="r in results" :key="r.item_id" type="button" class="flex w-full items-center gap-2 rounded-card px-2 py-1.5 text-left text-[13px] hover:bg-surface-2 disabled:opacity-50"
                      :disabled="isPicked(r)" data-test="envio-full-resultado" @click="add(r)">
                <img v-if="r.thumbnail" :src="r.thumbnail" alt="" class="h-8 w-8 rounded object-contain" />
                <PhotoIcon v-else class="h-8 w-8 text-ink-3" aria-hidden="true" />
                <span class="min-w-0 flex-1"><span class="block truncate text-ink">{{ r.title }}</span>
                  <span class="block text-[11px] text-ink-3">{{ r.variations > 1 ? `${r.variations} variações` : r.sku ?? r.item_id }}<template v-if="r.family_id"> · grupo {{ r.family_id }}</template></span></span>
                <span class="shrink-0 text-[12px] font-semibold" :class="isPicked(r) ? 'text-ink-3' : 'text-primary'"><template v-if="isPicked(r)">no plano</template><template v-else><PlusIcon class="inline h-4 w-4" aria-hidden="true" /> adicionar</template></span>
              </button>
            </div>
          </div>
        </div>

        <!-- ajustes -->
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]" data-test="envio-full-ajustes">
          <div class="flex items-center gap-1.5"><span class="text-ink-3">Cobrir</span>
            <button v-for="d in [15, 30, 45]" :key="d" type="button" class="h-8 whitespace-nowrap rounded-full border px-3 font-medium" :class="seg(opts.cover_days === d)" :data-test="`envio-full-cobrir-${d}`" @click="opts.cover_days = d">{{ d }} dias</button>
          </div>
          <div class="flex items-center gap-1.5"><span class="text-ink-3">Vendas dos últimos</span>
            <button v-for="d in [30, 60]" :key="d" type="button" class="h-8 whitespace-nowrap rounded-full border px-3 font-medium" :class="seg(opts.base_days === d)" :data-test="`envio-full-base-${d}`" @click="opts.base_days = d">{{ d }} dias</button>
          </div>
          <div class="flex items-center gap-1.5"><span class="text-ink-3">Variação sem venda</span>
            <button type="button" class="h-8 whitespace-nowrap rounded-full border px-3 font-medium" :class="seg(opts.zero_sales === 'skip')" data-test="envio-full-sem-venda-nao" @click="opts.zero_sales = 'skip'">não enviar</button>
            <button type="button" class="h-8 whitespace-nowrap rounded-full border px-3 font-medium" :class="seg(opts.zero_sales === 'one')" data-test="envio-full-sem-venda-um" @click="opts.zero_sales = 'one'">enviar 1 unidade</button>
          </div>
        </div>

        <!-- resumo -->
        <div class="grid grid-cols-2 gap-3 md:grid-cols-4" data-test="envio-full-resumo">
          <div class="card p-4"><p class="text-[12px] text-ink-3">Unidades a enviar</p><p class="text-[28px] font-bold text-ink" data-test="envio-full-unidades">{{ summary.units }}</p></div>
          <div class="card p-4"><p class="text-[12px] text-ink-3">Variações</p><p class="text-[28px] font-bold text-ink">{{ summary.variations }}</p></div>
          <div class="card p-4"><p class="text-[12px] text-ink-3">Falta comprar</p><p class="text-[28px] font-bold" :class="summary.missing ? 'text-warning' : 'text-ink'">{{ summary.missing }}</p></div>
          <div class="card p-4"><p class="text-[12px] text-ink-3">Valor do envio (custo)</p><p class="text-[28px] font-bold text-ink">{{ brl(summary.value) }}</p><p v-if="summary.noCost" class="text-[11px] text-warning">{{ summary.noCost }} sem custo</p></div>
        </div>

        <!-- filtros -->
        <div class="flex flex-wrap items-center gap-1.5 text-[13px]">
          <button v-for="f in ([['todas', 'Todas'], ['enviar', 'Enviar'], ['falta', 'Falta comprar'], ['sem_venda', 'Sem venda'], ['negativo', 'Estoque negativo']] as const)" :key="f[0]" type="button"
                  class="h-8 whitespace-nowrap rounded-full border px-3 font-medium" :class="seg(filter === f[0])" :data-test="`envio-full-filtro-${f[0]}`" @click="filter = f[0]">
            {{ f[1] }} <span class="ml-0.5 opacity-70">{{ counts[f[0]] }}</span>
          </button>
          <label class="ml-auto flex items-center gap-1.5 text-ink-3">Ordenar
            <select v-model="sort" class="input h-8 w-auto py-0 text-[13px]" data-test="envio-full-ordem">
              <option value="vendidos">mais vendidos</option><option value="enviar">mais a enviar</option><option value="sku">SKU</option>
            </select>
          </label>
        </div>

        <p v-if="error" class="text-[13px] text-danger" role="alert">{{ error }}</p>
        <p v-else-if="loading && !plan" class="text-[13px] text-ink-3">Calculando…</p>

        <!-- tabela por anúncio -->
        <div v-for="g in groups" :key="g.name" class="card overflow-hidden" data-test="envio-full-grupo">
          <div class="flex items-center gap-2 border-b border-line bg-surface-2 pr-2">
            <button type="button" class="flex min-w-0 flex-1 items-center gap-2 px-4 py-2 text-left" @click="closed[g.name] = !closed[g.name]">
              <component :is="closed[g.name] ? ChevronRightIcon : ChevronDownIcon" class="h-4 w-4 text-ink-3" aria-hidden="true" />
              <span class="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">{{ g.name }}</span>
              <span class="text-[12px] text-ink-3">{{ g.rows.length }} variações · enviar {{ g.rows.reduce((s, r) => s + sendOf(r), 0) }}</span>
            </button>
            <button v-if="excludedIn(g.name)" type="button" class="btn-link whitespace-nowrap text-[12px]" data-test="envio-full-restaurar" @click="restoreGroup(g.name)">
              {{ excludedIn(g.name) }} {{ excludedIn(g.name) === 1 ? 'excluída' : 'excluídas' }} · desfazer
            </button>
            <button type="button" class="inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[12px] text-ink-3 hover:bg-danger-soft hover:text-danger"
                    :aria-label="`Excluir ${g.name} do envio`" data-test="envio-full-excluir-anuncio" @click="excludeGroup(g.name)">
              <TrashIcon class="h-4 w-4" aria-hidden="true" /> Excluir anúncio
            </button>
          </div>
          <div v-if="!closed[g.name]" class="overflow-x-auto">
            <table class="w-full min-w-[860px] text-[13px]">
              <thead>
                <tr class="text-left text-[11px] uppercase tracking-wide text-ink-3">
                  <th class="py-2 pl-4 font-semibold">Variação</th><th class="font-semibold">SKU</th>
                  <th class="text-right font-semibold">Vendas {{ opts.base_days }}d</th><th class="text-right font-semibold">Por dia</th>
                  <th class="text-right font-semibold">No Full</th><th class="text-right font-semibold">A caminho</th><th class="text-right font-semibold">{{ plan?.stock_source === 'lunna' ? 'Lunna' : 'ERP' }}</th>
                  <th class="text-right font-semibold">Sugestão</th><th class="w-24 pr-2 text-right font-semibold">Enviar</th><th class="font-semibold">Situação</th><th class="w-10 pr-2"><span class="sr-only">Excluir</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="r in g.rows" :key="r.item_id" class="border-t border-line" :data-test="`envio-full-linha-${r.sku}`">
                  <td class="py-1.5 pl-4">
                    <div class="flex items-center gap-2">
                      <img v-if="r.thumbnail" :src="r.thumbnail" alt="" class="h-9 w-9 rounded object-contain" loading="lazy" />
                      <PhotoIcon v-else class="h-9 w-9 text-ink-3" aria-hidden="true" />
                      <span class="min-w-0"><span class="block max-w-[240px] truncate text-ink" :title="r.title">{{ variationLabel(r) }}</span>
                        <span class="block text-[11px] text-ink-3" :title="(r.listings ?? []).map((l) => `${l.item_id} ${l.catalog ? '(catálogo)' : '(tradicional)'}: ${l.title}`).join('\n')">{{ r.item_id }}<template v-if="(r.listings ?? []).length > 1"> · tradicional + catálogo ({{ r.listings!.filter((l) => l.item_id !== r.item_id).map((l) => l.item_id).join(', ') }}): mesmo estoque do Full, envio por este anúncio</template></span></span>
                      <FullStatusBadges :full-status="r.full_status" :catalog="r.catalog" />
                    </div>
                  </td>
                  <td class="font-mono text-[12px] text-ink-2">{{ r.sku ?? '—' }}</td>
                  <td class="text-right" data-numeric>{{ r.sales_period }}</td>
                  <td class="text-right text-ink-2" data-numeric>{{ r.per_day.toFixed(2).replace('.', ',') }}</td>
                  <td class="text-right" data-numeric>{{ r.full_stock }}</td>
                  <td class="text-right" :class="r.in_transit ? 'text-info' : ''" data-numeric>{{ r.in_transit }}</td>
                  <td class="text-right" :class="(r.available ?? 0) < 0 ? 'text-danger' : ''" data-numeric>{{ r.available ?? '—' }}</td>
                  <td class="text-right text-ink-2" data-numeric>{{ r.suggested }}</td>
                  <td class="pr-2 text-right">
                    <input :value="sendOf(r)" type="number" min="0" step="1" inputmode="numeric" class="input h-8 w-20 text-right" :class="overAvailable(r) ? 'border-danger' : ''"
                           :aria-label="`Enviar ${r.sku ?? r.item_id}`" :data-test="`envio-full-enviar-${r.sku}`" @input="setSend(r, ($event.target as HTMLInputElement).value)" />
                  </td>
                  <td>
                    <div class="flex flex-wrap gap-1">
                      <span v-for="t in tagsOf(r)" :key="t" class="rounded-full px-2 py-0.5 text-[11px] font-semibold" :class="TAGS[t]!.cls">{{ TAGS[t]!.label(r) }}</span>
                      <span v-if="overAvailable(r)" class="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger">acima do estoque</span>
                      <span v-if="sendOf(r) !== r.send" class="rounded-full bg-info-soft px-2 py-0.5 text-[11px] font-semibold text-info">ajustado (sugestão {{ r.send }})</span>
                    </div>
                  </td>
                  <td class="pr-2 text-right">
                    <button type="button" class="rounded-md p-1 text-ink-3 hover:bg-danger-soft hover:text-danger" :title="`Excluir esta variação do envio`"
                            :aria-label="`Excluir ${r.sku ?? r.item_id} do envio`" :data-test="`envio-full-excluir-${r.sku}`" @click="excludeRow(r)">
                      <TrashIcon class="h-4 w-4" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
        <p class="text-[12px] text-ink-3">
          Cálculo: ritmo de vendas de cada variação ({{ opts.base_days === 60 ? 'com mais peso nos últimos 30 dias' : 'últimos 30 dias' }}) × {{ opts.cover_days }} dias (anúncio de catálogo perdendo: o ritmo dos últimos 7 dias, se for menor), menos o que já está no Full e o que está a caminho; o anúncio tradicional e o de catálogo do mesmo produto contam juntos, com o estoque do Full uma vez só,
          limitado ao estoque disponível. Nada é enviado ao Mercado Livre: baixe a planilha para montar o envio lá e depois registre-o aqui em "Registrar envio a caminho".
        </p>
      </div>

      <!-- rodapé do passo 1 -->
      <div v-if="step === 'escolher'" class="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-5 py-3">
        <span class="text-[13px] text-ink-2"><strong class="text-ink">{{ chosen.length }}</strong> {{ chosen.length === 1 ? 'anúncio escolhido' : 'anúncios escolhidos' }}</span>
        <button type="button" class="btn-primary ml-auto h-9" :disabled="!chosen.length" data-test="envio-full-avancar" @click="advance">Avançar ({{ chosen.length }} {{ chosen.length === 1 ? 'anúncio' : 'anúncios' }})</button>
      </div>

      <!-- rodapé -->
      <div v-if="step === 'plano'" class="flex flex-wrap items-center gap-2 border-t border-line bg-surface px-5 py-3">
        <span class="text-[13px] text-ink-2"><strong class="text-ink">{{ summary.units }}</strong> unidades em <strong class="text-ink">{{ summary.variations }}</strong> variações</span>
        <div v-if="registerOpen" class="flex w-full flex-wrap items-center gap-2 rounded-card border border-line bg-surface-2 p-2 text-[13px]" data-test="envio-full-registrar-form">
          <span class="text-ink-2">Registrar estas {{ summary.units }} unidades como envio a caminho do Full:</span>
          <input v-model="registerRef" type="text" maxlength="60" class="input h-8 w-48" placeholder="Nº do envio no ML (opcional)" aria-label="Número do envio no Mercado Livre" data-test="envio-full-registrar-numero" />
          <input v-model="registerDate" type="date" class="input h-8 w-40" aria-label="Data do envio" data-test="envio-full-registrar-data" />
          <button type="button" class="btn-primary h-8" :disabled="registering || !summary.units" data-test="envio-full-registrar-confirmar" @click="registerInbound">{{ registering ? 'Registrando…' : 'Registrar' }}</button>
          <button type="button" class="btn-link text-[12px]" @click="registerOpen = false">cancelar</button>
        </div>
        <button type="button" class="btn-secondary ml-auto h-9 gap-1" :disabled="!summary.units || registerOpen" data-test="envio-full-registrar" @click="registerOpen = true">
          <TruckIcon class="h-4 w-4" aria-hidden="true" /> Registrar envio a caminho
        </button>
        <button type="button" class="btn-secondary h-9 gap-1" :disabled="!summary.missing || !!downloading" data-test="envio-full-compra" @click="download('compra')">
          <ArrowDownTrayIcon class="h-4 w-4" aria-hidden="true" /> {{ downloading === 'compra' ? 'Gerando…' : 'Baixar lista de compra' }}
        </button>
        <button type="button" class="btn-primary h-9 gap-1" :disabled="!summary.units || !!downloading" data-test="envio-full-planilha" @click="download('envio')">
          <ArrowDownTrayIcon class="h-4 w-4" aria-hidden="true" /> {{ downloading === 'envio' ? 'Gerando…' : 'Baixar planilha do envio' }}
        </button>
      </div>
    </div>
  </div>
</template>
