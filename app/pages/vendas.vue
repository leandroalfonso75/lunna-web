<script setup lang="ts">
import LogisticBadge from '../components/ui/LogisticBadge.vue'
import { ChevronDownIcon, ChevronUpIcon, MagnifyingGlassIcon, ShoppingCartIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import EmptyAccountState from '../components/painel/EmptyAccountState.vue'
import NvChips from '../components/nv/NvChips.vue'
import NvNotice from '../components/nv/NvNotice.vue'
import NvPeriod from '../components/nv/NvPeriod.vue'
import NvTabs from '../components/nv/NvTabs.vue'
import { useLayoutPref } from '../composables/useLayoutPref'
import PageHeader from '../components/painel/PageHeader.vue'
import SaleDetailPanel from '../components/vendas/SaleDetailPanel.vue'
import SalesSummary from '../components/vendas/SalesSummary.vue'
import ErpInvoiceDialog from '../components/vendas/ErpInvoiceDialog.vue'
import ContentDeclarationDialog from '../components/vendas/ContentDeclarationDialog.vue'
import DceFiles from '../components/vendas/DceFiles.vue'
import ShippingLabelsDialog from '../components/vendas/ShippingLabelsDialog.vue'
import { canEdit } from '../lib/permissions'
import { canPick, erpInvoiceState, pickBlockReason } from '../lib/salesSelection'
import { usePageHeader } from '../composables/usePageHeader'
import { useSales } from '../composables/useSales'
import { brl, dateTimeShort, int, num, pct } from '../lib/format'
import { useSessionStore } from '../stores/session'
import type { SaleRow, SalesFilters, SalesResponse } from '../types/sales'

/**
 * `/vendas`: todas as vendas do Mercado Livre dos últimos 3 meses, com totais, gráfico diário,
 * filtros por período/situação/envio/logística, busca e detalhe de cada pedido (pagamento, itens,
 * envio e lucro). A regra (lucro, totais, filtros) é toda da API (`GET /api/sales`).
 */
const session = useSessionStore()
const sales = useSales()
/** Layout novo (27/11/2026): guias por situação do envio, filtros em chips e período numa linha (mesmos filtros). */
const layoutPref = useLayoutPref()
const isNew = computed(() => layoutPref.pref.value === 'novo')
/** Colunas de custo: as mesmas do layout atual em qualquer largura (o layout novo nunca mostra menos informação). */
const hideCls = 'max-xl:hidden'
const colWidth = (w: string) => w
const { filters, response, loading, stale, loadError, details, syncing, syncMessage } = sales

const header = usePageHeader()
watchEffect(() => {
  header.state.title = 'Vendas'
  header.state.subtitle = session.selectedAccount ? `Mercado Livre · ${session.selectedAccount.nickname}` : 'Mercado Livre'
  header.state.sync = null
  header.state.generatedAt = null
  header.state.refreshing = sales.refreshing.value
  header.state.onRefresh = sales.refreshNow
})

onMounted(sales.start)
// /vendas?venda=123 (link de Mensagens e Reclamações, 21/12/2026): busca a venda nos 3 meses e já abre o detalhe dela
const route = useRoute()
const wanted = Number(route.query.venda) || null
if (wanted) sales.change({ period: '90d', q: String(wanted) })
const stopOpen = watch(() => sales.response.value, (r) => {
  const row = wanted ? r?.sales?.find((s: SaleRow) => s.order_id === wanted) : null
  if (!row) return
  expanded.value = row.order_id
  sales.loadDetail(row.order_id)
  stopOpen()
  setTimeout(() => document.querySelector(`[data-venda="${row.order_id}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300)
})
onBeforeUnmount(sales.stop)

const PERIODS = [
  { value: 'today', label: 'Hoje' }, { value: 'yesterday', label: 'Ontem' },
  { value: '7d', label: '7 dias' }, { value: '30d', label: '30 dias' },
  { value: '60d', label: '60 dias' }, { value: '90d', label: '3 meses' }
]

/** Abas como em Pedidos de Venda do Olist (28/12/2026), pela situação de agora no ML; a regra é da API. */
const STAGE_TABS: { value: SalesFilters['stage']; label: string; hint: string }[] = [
  { value: '', label: 'Todos', hint: 'Todas as vendas do período, de qualquer situação.' },
  { value: 'open', label: 'Em aberto', hint: 'Pagas, mas o Mercado Livre ainda não liberou o envio: não saem hoje.' },
  { value: 'approved', label: 'Aprovado', hint: 'Para postar hoje: falta emitir a NF-e (conta CNPJ) ou a DC-e (conta CPF).' },
  { value: 'invoiced', label: 'Faturado/Declarado', hint: 'NF-e ou DC-e emitida, falta gerar a etiqueta de envio.' },
  { value: 'preparing', label: 'Preparando envio', hint: 'Etiqueta gerada, aguardando a postagem. Full fica aqui até o ML despachar.' },
  { value: 'shipped', label: 'Enviado', hint: '"A caminho" no Mercado Livre (não entregues e devolvidas também, com aviso).' },
  { value: 'delivered', label: 'Entregue', hint: 'Já entregues ao comprador.' },
  { value: 'cancelled', label: 'Canceladas', hint: 'Vendas ou envios cancelados.' }
]

const LOGISTIC_TABS: { value: SalesFilters['logistic']; label: string }[] = [
  { value: '', label: 'Toda logística' }, { value: 'full', label: 'Full' }, { value: 'flex', label: 'Flex' },
  { value: 'coleta', label: 'Coleta' }, { value: 'agencia', label: 'Agência' }, { value: 'other', label: 'Outras' }
]

const COLUMNS = [
  { key: 'pick', label: '', width: 'w-[2.5%]', align: 'left' },
  { key: 'date', label: 'Data', sort: 'date', width: 'w-[6.5%]', align: 'left' },
  { key: 'sale', label: 'Venda', width: 'w-[14%] max-xl:w-[24%]', align: 'left' },
  { key: 'buyer', label: 'Cliente', width: 'w-[11%] max-xl:w-[14%]', align: 'left' },
  { key: 'total', label: 'Valor', sort: 'total', width: 'w-[7%]', align: 'right' },
  { key: 'fee', label: 'Tarifa', width: 'w-[6%]', align: 'right', hide: true },
  { key: 'shipping_cost', label: 'Frete', width: 'w-[6%]', align: 'right', hide: true },
  { key: 'coupon', label: 'Cupom', width: 'w-[5%]', align: 'right', hide: true },
  { key: 'tax', label: 'Imposto', width: 'w-[6%]', align: 'right', hide: true },
  { key: 'fixed_expenses', label: 'Desp. Oper.', width: 'w-[6%]', align: 'right', hide: true },
  { key: 'cost', label: 'Custo', width: 'w-[6%]', align: 'right', hide: true },
  { key: 'profit', label: 'Lucro antes Ads', sort: 'profit_pct', width: 'w-[8%]', align: 'right' },
  { key: 'ads_cost', label: 'Custo Ads', sort: 'ads_cost', width: 'w-[7%]', align: 'right' },
  { key: 'profit_after_ads', label: 'Lucro pós Ads', sort: 'profit_after_ads_pct', width: 'w-[9%]', align: 'right' },
  { key: 'shipping', label: 'Envio', width: 'w-[10%] max-xl:w-[14%]', align: 'left' }
]

const ADS_HINT: Record<string, string> = {
  apurado: 'Gasto de Ads do anúncio no período, dividido entre as unidades vendidas dele no período',
  pendente: 'O dia da venda ainda não fechou na leitura de Ads: o valor é refeito a cada atualização até fechar',
  sem_ads: 'Anúncio fora de campanhas de Ads'
}

const taxPct = (row: SaleRow) => (row.economics && row.economics.revenue ? (row.economics.tax / row.economics.revenue) * 100 : 0)
const fixedPct = (row: SaleRow) => (row.economics && row.economics.revenue ? (row.economics.fixed_expenses / row.economics.revenue) * 100 : 0)
const money = (v: number | null | undefined) => (v === null || v === undefined ? '—' : brl(v))
/** Percentual de um custo sobre a receita da venda. */
const share = (v: number | null | undefined, revenue: number | null | undefined) => (v === null || v === undefined || !revenue ? '' : pct((v / revenue) * 100))
const expanded = ref<number | null>(null)

// ---- nota fiscal no ERP (17/12/2026): marcar vendas e emitir a nota pelo ERP ----
const canInvoice = computed(() => canEdit(session.user, 'vendas'))
const picked = ref<number[]>([])
/** Linhas marcadas (de qualquer página), para conferir a DC-e sem reler. */
const pickedRows = ref<Record<number, SaleRow>>({})
const invoiceOpen = ref(false)
const dceOpen = ref(false)
/** Marcável se servir para alguma ação da barra (nota, DC-e, etiquetas); cada botão confere as marcadas. */
const pickable = canPick
const pageRows = computed(() => (response.value?.sales ?? []).filter(pickable))
const allPicked = computed(() => pageRows.value.length > 0 && pageRows.value.every((r) => picked.value.includes(r.order_id)))
function setPicked(ids: number[]) {
  const rows: Record<number, SaleRow> = {}
  for (const r of response.value?.sales ?? []) if (ids.includes(r.order_id)) rows[r.order_id] = r
  for (const id of ids) if (!rows[id] && pickedRows.value[id]) rows[id] = pickedRows.value[id]!
  picked.value = ids
  pickedRows.value = rows
}
function togglePick(row: SaleRow) {
  setPicked(picked.value.includes(row.order_id) ? picked.value.filter((id) => id !== row.order_id) : [...picked.value, row.order_id])
}
function togglePickAll() {
  const ids = pageRows.value.map((r) => r.order_id)
  setPicked(allPicked.value ? picked.value.filter((id) => !ids.includes(id)) : [...new Set([...picked.value, ...ids])])
}
// ---- DC-e (28/12/2026): conta CPF; o botão só libera se todas as marcadas estiverem em Aprovado (regra da API: dce_ready) ----
const pickedList = computed(() => picked.value.map((id) => pickedRows.value[id]).filter((r): r is SaleRow => !!r))
const showDce = computed(() => pickedList.value.some((r) => r.stage?.document === 'dce'))
const dceBlocked = computed(() => pickedList.value.filter((r) => !r.stage?.dce_ready).length)
const dceHint = computed(() => {
  if (!dceBlocked.value) return ''
  const reasons = [...new Set(pickedList.value.filter((r) => !r.stage?.dce_ready).map((r) => r.stage?.dce_block ?? 'conta emite NF-e'))]
  return `${int(dceBlocked.value)} ${dceBlocked.value === 1 ? 'venda marcada não tem' : 'vendas marcadas não têm'} DC-e a emitir agora (${reasons.join('; ')}). Deixe marcadas só as da aba Aprovado.`
})
/** O que já foi emitido e o que falta, na conta com DC-e (Aprovado e Faturado/Declarado): "DC-e ✓ · NF-e pendente". */
function docsLine(row: SaleRow): string {
  const d = row.stage?.docs
  if (!d || d.dce === null || !['approved', 'invoiced'].includes(row.stage?.key ?? '')) return ''
  const mark = (v: string) => (v === 'emitida' ? '✓' : v === 'processando' ? 'emitindo' : 'pendente')
  return `DC-e ${mark(d.dce)} · NF-e ${mark(d.nfe)}`
}
/** "Emitir NF-e e DC-e" (aba Aprovado, conta com DC-e): só libera se todas as marcadas estiverem aptas à DC-e. */
const comboOpen = ref(false)
const showCombo = computed(() => showDce.value && pickedList.value.some((r) => r.stage?.key === 'approved'))
const comboBlocked = computed(() => dceBlocked.value > 0)

/** "vence em": prazo do ML para a DC-e (3 dias da venda), na conta CPF. */
function dceDue(row: SaleRow): string {
  const d = row.stage?.dce_deadline
  if (!d || row.stage?.dce?.status === 'emitida') return ''
  const hours = (new Date(d).getTime() - Date.now()) / 3_600_000
  if (hours <= 0) return 'DC-e: prazo vencido'
  return hours < 24 ? `DC-e vence em ${Math.max(1, Math.round(hours))} h` : `DC-e vence em ${dateTimeShort(d)}`
}
/** Depois de DC-e/etiqueta, o Lunna relê o envio no ML em segundos: a lista se atualiza já e de novo logo depois. */
function refreshSoon() {
  sales.refreshNow()
  for (const ms of [8000, 20000]) setTimeout(() => sales.refreshNow(), ms)
}
function closeDce(changed: boolean) {
  dceOpen.value = false
  if (changed) { setPicked([]); refreshSoon() }
}
watch(() => filters.stage, () => setPicked([]))
const nfState = computed(() => erpInvoiceState(pickedList.value))

// ---- etiquetas (28/12/2026): só libera se todas as marcadas tiverem etiqueta a gerar (ou reimprimir) ----
const labelsOpen = ref(false)
const showLabels = computed(() => pickedList.value.some((r) => r.stage?.key === 'invoiced' || !!r.stage?.label_state))
const labelsBlocked = computed(() => pickedList.value.filter((r) => !r.stage?.label_state).length)
const labelsReprint = computed(() => pickedList.value.filter((r) => r.stage?.label_state === 'reprint').length)
const labelsWaiting = computed(() => pickedList.value.filter((r) => r.stage?.waiting_ml).length)
const labelsHint = computed(() => labelsBlocked.value
  ? labelsWaiting.value === labelsBlocked.value
    ? `Aguardando o ML liberar a etiqueta de ${int(labelsWaiting.value)} ${labelsWaiting.value === 1 ? 'venda' : 'vendas'} (costuma levar alguns segundos depois da DC-e).`
    : `${int(labelsBlocked.value)} ${labelsBlocked.value === 1 ? 'venda marcada não tem' : 'vendas marcadas não têm'} etiqueta a gerar (só as da aba Faturado/Declarado; Full é com o ML).`
  : labelsReprint.value ? `${int(labelsReprint.value)} já ${labelsReprint.value === 1 ? 'teve' : 'tiveram'} a etiqueta gerada: será reimpressão.` : '')
function closeLabels(changed: boolean) {
  labelsOpen.value = false
  if (changed) { setPicked([]); refreshSoon() }
}
const accountName = computed(() => session.selectedAccount?.nickname ?? 'conta da venda')
function closeInvoice(changed: boolean) {
  invoiceOpen.value = false
  if (changed) { setPicked([]); sales.refreshNow() }
}
const NF_LABEL: Record<string, string> = { emitida: 'NF', processando: 'NF em emissão', erro: 'NF: erro' }


function toggle(row: SaleRow) {
  expanded.value = expanded.value === row.order_id ? null : row.order_id
  if (expanded.value !== null) sales.loadDetail(row.order_id)
}

function stageCount(key: string): string {
  const value = response.value?.counts.stage?.[(key || 'all') as keyof SalesResponse['counts']['stage']]
  return value !== undefined ? ` (${int(value)})` : ''
}

function logisticCount(value: string): string {
  const v = response.value?.counts.logistic[value]
  return v !== undefined ? ` (${int(v)})` : ''
}

const pages = computed(() => (response.value ? Math.max(1, Math.ceil(response.value.total / response.value.per_page)) : 1))
const hasFilters = computed(() => !!(filters.logistic || filters.q))
const pendingShipments = computed(() => response.value?.sync.pending_shipments ?? 0)

function tone(t: string): string {
  return { ok: 'pill-success', warn: 'pill-warning', bad: 'pill-danger', neutral: 'pill-neutral' }[t] ?? 'pill-neutral'
}

const stageTabs = computed(() => STAGE_TABS.map((t) => ({
  key: t.value, label: t.label, hint: t.hint,
  count: response.value?.counts.stage?.[(t.value || 'all') as keyof SalesResponse['counts']['stage']] ?? null
})))

/** Texto curto da situação na coluna Envio. */
function stageNote(row: SaleRow): string {
  const s = row.stage
  if (!s?.key) return ''
  if (s.key === 'approved') return s.document === 'dce' ? 'Emitir DC-e' : 'Emitir NF-e'
  if (s.key === 'open' && s.release_date) return `Libera em ${s.release_date.slice(8, 10)}/${s.release_date.slice(5, 7)}`
  return ''
}
const logisticChips = computed(() => LOGISTIC_TABS.map((t) => ({ value: t.value, label: t.value ? t.label : 'Todas', count: t.value ? (response.value?.counts.logistic[t.value] ?? null) : null })))

/** Período no layout novo: os atalhos e o mês vão para setPeriod; as datas, para o intervalo (como no atual). */
function onPeriod(value: string) {
  if (value) sales.setPeriod(value)
}
function onRange(which: 'from' | 'to', value: string) {
  sales.setCustomRange(which === 'from' ? value : filters.from, which === 'to' ? value : filters.to)
  if (which === 'from') filters.from = value
  else filters.to = value
}

/** Lista de meses: escolher um mostra do dia 1º ao último dia (o atual vai até hoje). */
function onMonth(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value) sales.setPeriod(value)
}

function onDate(which: 'from' | 'to', event: Event) {
  const value = (event.target as HTMLInputElement).value
  sales.setCustomRange(which === 'from' ? value : filters.from, which === 'to' ? value : filters.to)
  if (which === 'from') filters.from = value
  else filters.to = value
}
</script>

<template>
  <EmptyAccountState v-if="!session.selectedAccount" />
  <div v-else class="page space-y-5">
    <PageHeader>
      <template v-if="isNew && session.isAdmin" #actions>
        <button type="button" class="btn-secondary" :disabled="syncing" data-test="baixar-3-meses" @click="sales.syncThreeMonths">
          {{ syncing ? 'Pedindo…' : 'Baixar os 3 meses de novo' }}
        </button>
      </template>
    </PageHeader>

    <!-- período (layout novo) -->
    <template v-if="isNew">
      <NvPeriod :periods="PERIODS" :period="filters.period" :months="response?.months ?? []" :from="filters.from" :to="filters.to" @period="onPeriod" @range="onRange" />
      <NvNotice v-if="syncMessage">{{ syncMessage }}</NvNotice>
      <NvNotice v-if="pendingShipments > 0" title="Completando os dados de envio">
        Buscando frete pago, entrega e rastreio de {{ int(pendingShipments) }} vendas. Enquanto isso, o lucro delas ainda não considera o frete. Isso se completa sozinho.
      </NvNotice>
      <NvNotice v-if="stale" tone="warning">Não foi possível atualizar agora — mostrando os últimos dados.</NvNotice>
    </template>

    <!-- período -->
    <div v-else class="flex flex-wrap items-center gap-2" role="group" aria-label="Período">
      <button
        v-for="p in PERIODS"
        :key="p.value"
        type="button"
        class="rounded-full border px-3 py-1 text-[13px]"
        :class="filters.period === p.value ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink-2 hover:bg-surface-2'"
        :aria-pressed="filters.period === p.value"
        @click="sales.setPeriod(p.value)"
      >{{ p.label }}</button>
      <select
        class="input h-8 w-auto rounded-full text-[13px]"
        :class="filters.period.startsWith('month:') ? 'border-primary bg-primary text-white' : ''"
        aria-label="Mês"
        data-test="vendas-mes"
        :value="filters.period.startsWith('month:') ? filters.period : ''"
        @change="onMonth($event)"
      >
        <option value="" disabled>Mês</option>
        <option v-for="m in response?.months ?? []" :key="m.value" :value="`month:${m.value}`">
          {{ m.label }}{{ m.current ? ' (até hoje)' : m.partial ? ' (parcial)' : '' }}
        </option>
      </select>
      <span class="mx-1 text-[12px] text-ink-3">ou</span>
      <input type="date" class="input h-8 w-auto text-[13px]" :value="filters.from" aria-label="Data inicial" @change="onDate('from', $event)" />
      <span class="text-[12px] text-ink-3">até</span>
      <input type="date" class="input h-8 w-auto text-[13px]" :value="filters.to" aria-label="Data final" @change="onDate('to', $event)" />
      <button v-if="session.isAdmin" type="button" class="btn-link ml-auto text-[13px]" :disabled="syncing" @click="sales.syncThreeMonths">
        {{ syncing ? 'Pedindo…' : 'Baixar os 3 meses de novo' }}
      </button>
    </div>
    <p v-if="syncMessage && !isNew" class="text-[13px] text-ink-2" role="status">{{ syncMessage }}</p>
    <p v-if="pendingShipments > 0 && !isNew" class="rounded-card border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink-2" role="status">
      Buscando os dados de envio de {{ int(pendingShipments) }} vendas (frete pago, entrega, rastreio). Enquanto isso, o lucro delas ainda não considera o frete. Isso se completa sozinho.
    </p>

    <p v-if="stale && !isNew" role="status" class="rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-warning">
      Não foi possível atualizar agora — mostrando os últimos dados.
    </p>

    <div v-if="loadError" class="card p-6 text-center" role="alert">
      <p class="text-[15px] text-danger">{{ loadError }}</p>
      <button type="button" class="btn-link mt-3" @click="sales.refreshNow">Tentar de novo</button>
    </div>

    <template v-else>
      <SalesSummary v-if="response" :summary="response.summary" :daily="response.daily" />
      <div v-else class="h-24 animate-pulse rounded-card bg-surface-2" />

      <!-- filtros (layout novo): guias pela situação do envio; venda e logística em chips -->
      <div v-if="isNew" class="space-y-3">
        <NvTabs :tabs="stageTabs" :model-value="filters.stage" label="Situação da venda" @update:model-value="(v) => sales.change({ stage: v as SalesFilters['stage'] })" />
        <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
          <NvChips :chips="logisticChips" :model-value="filters.logistic" label="Logística" test-prefix="logistica" @update:model-value="(v) => sales.change({ logistic: v as SalesFilters['logistic'] })" />
          <button v-if="hasFilters" type="button" class="nbtn-ghost nbtn-sm" @click="sales.clearFilters">Limpar filtros</button>
          <div class="relative ml-auto w-full max-w-md md:w-auto md:min-w-[360px]">
            <MagnifyingGlassIcon class="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input :value="filters.q" type="search" class="input h-10 w-full pl-10" placeholder="Nº da venda, produto, SKU, anúncio, comprador ou rastreio"
              aria-label="Buscar vendas" @input="sales.setQuery(($event.target as HTMLInputElement).value)" />
          </div>
        </div>
      </div>

      <!-- filtros -->
      <div v-else class="space-y-3">
        <div class="relative max-w-xl">
          <MagnifyingGlassIcon class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            :value="filters.q"
            type="search"
            class="input h-10 w-full pl-9"
            placeholder="Buscar por nº da venda, produto, SKU, anúncio, comprador ou rastreio"
            aria-label="Buscar vendas"
            @input="sales.setQuery(($event.target as HTMLInputElement).value)"
          />
        </div>
        <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
          <div class="flex flex-wrap gap-1" role="group" aria-label="Situação da venda">
            <button
              v-for="t in STAGE_TABS"
              :key="t.label"
              type="button"
              class="rounded-md px-2.5 py-1"
              :class="filters.stage === t.value ? 'bg-primary-soft font-semibold text-primary' : 'text-ink-2 hover:bg-surface-2'"
              :title="t.hint"
              :data-test="`aba-${t.value || 'todos'}`"
              @click="sales.change({ stage: t.value })"
            >{{ t.label }}{{ stageCount(t.value) }}</button>
          </div>
          <div class="flex flex-wrap gap-1" role="group" aria-label="Logística">
            <button
              v-for="t in LOGISTIC_TABS"
              :key="t.label"
              type="button"
              class="rounded-md px-2.5 py-1"
              :class="filters.logistic === t.value ? 'bg-primary-soft font-semibold text-primary' : 'text-ink-2 hover:bg-surface-2'"
              @click="sales.change({ logistic: t.value })"
            >{{ t.label }}{{ t.value ? logisticCount(t.value) : '' }}</button>
          </div>
          <button v-if="hasFilters" type="button" class="btn-link" @click="sales.clearFilters">Limpar filtros</button>
        </div>
      </div>

      <!-- vendas marcadas: nota fiscal no ERP -->
      <div v-if="canInvoice && picked.length" class="sticky top-2 z-20 flex flex-wrap items-center gap-3 rounded-panel border border-primary bg-primary-soft px-4 py-2.5 shadow-lift" data-test="nf-barra">
        <p class="text-[14px] font-semibold text-ink">{{ int(picked.length) }} {{ picked.length === 1 ? 'venda marcada' : 'vendas marcadas' }}</p>
        <span class="inline-flex" :title="nfState.hint || undefined">
          <button type="button" class="nbtn-primary nbtn-sm" :disabled="nfState.disabled" data-test="nf-abrir" @click="invoiceOpen = true">Emitir nota fiscal no ERP</button>
        </span>
        <span v-if="showDce" class="inline-flex" :title="dceHint || 'Emite no Mercado Livre a Declaração de Conteúdo das vendas marcadas'">
          <button type="button" class="nbtn-primary nbtn-sm" :disabled="dceBlocked > 0" data-test="dce-abrir" @click="dceOpen = true">Emitir DC-e</button>
        </span>
        <span v-if="showCombo" class="inline-flex" :title="dceHint || 'Emite a nota fiscal no ERP e a DC-e no Mercado Livre das vendas marcadas'">
          <button type="button" class="nbtn-primary nbtn-sm" :disabled="comboBlocked" data-test="nfdce-abrir" @click="comboOpen = true">Emitir NF-e e DC-e</button>
        </span>
        <span v-if="showLabels" class="inline-flex" :title="labelsHint || 'Gera no Mercado Livre as etiquetas de envio das vendas marcadas'">
          <button type="button" class="nbtn-primary nbtn-sm" :disabled="labelsBlocked > 0" data-test="etiquetas-abrir" @click="labelsOpen = true">Gerar etiquetas</button>
        </span>
        <button type="button" class="btn-link" @click="setPicked([])">Desmarcar</button>
        <p v-if="nfState.hint" class="basis-full text-[13px] text-ink-2" role="status" data-test="nf-aviso">{{ nfState.hint }}</p>
        <p v-if="showDce && dceBlocked" class="basis-full text-[13px] text-warning" role="status" data-test="dce-aviso">{{ dceHint }}</p>
        <p v-if="showLabels && labelsHint" class="basis-full text-[13px] text-warning" role="status" data-test="etiquetas-aviso">{{ labelsHint }}</p>
      </div>

      <!-- tabela -->
      <div class="card overflow-hidden">
        <table class="w-full table-fixed border-collapse text-[12px]" style="--mt: 1050px">
          <thead>
            <tr class="border-b border-line">
              <th
                v-for="c in COLUMNS"
                :key="c.key"
                scope="col"
                class="px-2 py-2 font-semibold text-ink-2"
                :class="[colWidth(c.width), c.align === 'right' ? 'text-right' : 'text-left', c.hide ? hideCls : '']"
                :aria-sort="c.sort && response?.sort === c.sort ? (response?.dir === 'asc' ? 'ascending' : 'descending') : undefined"
              >
                <input v-if="c.key === 'pick' && canInvoice" type="checkbox" :checked="allPicked" :disabled="!pageRows.length" aria-label="Marcar todas as vendas desta página" data-test="nf-marcar-todas" @change="togglePickAll" />
                <button v-else-if="c.sort" type="button" class="inline-flex items-center gap-1 hover:text-ink" :class="response?.sort === c.sort ? 'text-ink' : ''" @click="sales.sortBy(c.sort)">
                  {{ c.label }}
                  <ChevronUpIcon v-if="response?.sort === c.sort && response?.dir === 'asc'" class="h-3.5 w-3.5" aria-hidden="true" />
                  <ChevronDownIcon v-else-if="response?.sort === c.sort && response?.dir === 'desc'" class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span v-else-if="c.key !== 'pick'">
                  {{ c.label }}
                  <span v-if="c.key === 'profit' || c.key === 'profit_after_ads'" class="block text-[10px] font-normal text-ink-3">R$ e %</span>
                </span>
              </th>
            </tr>
          </thead>
          <tbody>
            <template v-if="loading && !response">
              <tr v-for="i in 8" :key="i" class="border-b border-line">
                <td :colspan="COLUMNS.length" class="px-3 py-3"><div class="h-4 animate-pulse rounded bg-surface-2" /></td>
              </tr>
            </template>
            <tr v-else-if="!response?.sales.length">
              <td :colspan="COLUMNS.length" class="px-3 py-10 text-center text-ink-3">Nenhuma venda encontrada com esses filtros.</td>
            </tr>

            <template v-for="row in response?.sales ?? []" :key="row.order_id">
              <tr class="cursor-pointer border-b border-line hover:bg-surface-2" :class="row.status.tone === 'bad' ? 'opacity-70' : ''" :data-venda="row.order_id" data-test="sale-row" @click="toggle(row)">
                <td class="px-2 py-2 align-top" :class="row.cart ? 'border-l-2 border-l-primary' : ''" @click.stop>
                  <input v-if="canInvoice" type="checkbox" :checked="picked.includes(row.order_id)" :disabled="!pickable(row)"
                    :title="pickBlockReason(row) ?? 'Marcar a venda (nota no ERP, DC-e ou etiqueta)'"
                    :aria-label="`Marcar a venda ${row.order_id}`" data-test="nf-marcar" @change="togglePick(row)" />
                </td>
                <td class="px-2 py-2 align-top text-ink-2">{{ dateTimeShort(row.date_created) }}</td>
                <td class="px-2 py-2 align-top">
                  <div class="flex items-start gap-2">
                    <img v-if="row.items[0]?.thumbnail" :src="row.items[0].thumbnail" alt="" class="h-12 w-12 shrink-0 rounded object-cover" loading="lazy" />
                    <div class="min-w-0">
                      <p class="truncate text-[13px] font-medium text-ink" :title="row.items.map((i) => i.title).join(' + ')">{{ row.items[0]?.title ?? 'Sem itens' }}</p>
                      <p class="truncate text-[12px] text-ink-3">
                        #{{ row.order_id }}
                      </p>
                      <p class="truncate text-[12px] text-ink-3" data-test="venda-sku">
                        {{ row.items[0]?.sku ?? 'sem SKU' }} · {{ int(row.units) }} un
                        <template v-if="row.items.length > 1"> · +{{ row.items.length - 1 }} {{ row.items.length === 2 ? 'item' : 'itens' }}</template>
                        <span v-if="row.status.tone !== 'ok'" class="ml-1" :class="tone(row.status.tone)">{{ row.status.label }}</span>
                      </p>
                      <p
                        v-if="row.cart"
                        class="mt-0.5 inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-primary-soft px-2 py-0.5 text-[11px] font-semibold text-primary"
                        :title="`Mesmo pedido (carrinho ${row.cart.pack_id}): ${row.cart.order_ids.map((id) => '#' + id).join(', ')}. Conta como uma venda nos totais.`"
                        data-test="sale-cart"
                      >
                        <ShoppingCartIcon class="h-3.5 w-3.5" aria-hidden="true" />
                        Mesmo pedido · {{ row.cart.position }}/{{ row.cart.size }}
                      </p>
                      <p v-if="row.issue" class="truncate text-[12px]" :class="tone(row.issue.tone)" :title="row.issue.label" data-test="sale-issue">{{ row.issue.label }}</p>
                      <p v-if="row.erp_invoice" class="mt-0.5 truncate text-[12px]" data-test="sale-nf-erp"
                        :title="row.erp_invoice.status === 'emitida' ? `Nota fiscal emitida no ERP${row.erp_invoice.access_key ? ` · chave ${row.erp_invoice.access_key}` : ''}${row.erp_invoice.error ? ` · ${row.erp_invoice.error}` : ''}` : (row.erp_invoice.error ?? 'Nota fiscal no ERP')">
                        <span :class="row.erp_invoice.status === 'emitida' ? 'pill-success' : row.erp_invoice.status === 'erro' ? 'pill-danger' : 'pill-warning'">
                          {{ NF_LABEL[row.erp_invoice.status] }}<template v-if="row.erp_invoice.number"> nº {{ row.erp_invoice.number }}</template>
                        </span>
                        <a v-if="row.erp_invoice.link" :href="row.erp_invoice.link" target="_blank" rel="noopener" class="ml-1 font-semibold text-primary hover:underline" @click.stop>DANFE</a>
                      </p>
                    </div>
                  </div>
                </td>
                <td class="px-2 py-2 align-top text-[12px]" data-test="venda-cliente">
                  <template v-if="row.buyer?.loaded">
                    <p class="truncate font-medium text-ink" :title="row.buyer?.name ?? ''">{{ row.buyer?.name ?? '—' }}</p>
                    <p class="truncate text-ink-3" data-numeric>{{ row.buyer?.doc ? `${row.buyer.doc_type ?? 'Doc.'} ${row.buyer.doc}` : '—' }}</p>
                    <p class="truncate text-ink-3">{{ row.buyer?.city ?? '—' }}</p>
                  </template>
                  <template v-else>
                    <p class="text-ink-3" title="Nome e CPF ainda não lidos do Mercado Livre: completam sozinhos, das vendas mais novas para as mais antigas">Carregando…</p>
                    <p v-if="row.buyer?.city" class="truncate text-ink-3">{{ row.buyer.city }}</p>
                  </template>
                </td>
                <td class="px-2 py-2 text-right align-top" data-numeric>{{ brl(row.economics?.revenue ?? row.total_amount) }}</td>
                <td class="px-2 py-2 text-right align-top" :class="hideCls" data-numeric>
                  <template v-if="row.economics"><span class="block text-danger">{{ money(row.economics.fee) }}</span><span class="block text-[11px] text-ink">{{ share(row.economics.fee, row.economics.revenue) }}</span></template>
                  <template v-else>—</template>
                </td>
                <td class="px-2 py-2 text-right align-top" :class="hideCls" data-numeric>
                  <template v-if="row.economics">
                    <template v-if="row.economics.shipping_known"><span class="block text-danger">{{ money(row.economics.shipping_cost) }}</span><span class="block text-[11px] text-ink">{{ share(row.economics.shipping_cost, row.economics.revenue) }}</span></template>
                    <template v-else>…</template>
                  </template>
                  <template v-else>—</template>
                </td>
                <td class="px-2 py-2 text-right align-top" :class="hideCls" data-numeric data-test="col-cupom">
                  <span v-if="row.economics && (row.economics.coupon_discount || row.economics.coupon_cost)" :title="`Desconto de cupom dado ao comprador: ${money(row.economics.coupon_discount)}. Sua parte, descontada no pagamento do Mercado Pago: ${money(row.economics.coupon_cost)}`">
                    <span class="block" :class="row.economics.coupon_cost ? 'text-danger' : 'text-ink-3'">{{ money(row.economics.coupon_cost) }}</span>
                    <span class="block text-[11px] text-ink">desc. {{ money(row.economics.coupon_discount) }}</span>
                  </span>
                  <span v-else class="text-ink-3">—</span>
                </td>
                <td class="px-2 py-2 text-right align-top" :class="hideCls" data-numeric data-test="col-imposto">
                  <span v-if="row.economics" :title="`${num(taxPct(row), 1)}% da receita dos itens`"><span class="block text-danger">{{ money(row.economics.tax) }}</span><span class="block text-[11px] text-ink">{{ share(row.economics.tax, row.economics.revenue) }}</span></span>
                  <span v-else>—</span>
                </td>
                <td class="px-2 py-2 text-right align-top" :class="hideCls" data-numeric data-test="col-despesas">
                  <span v-if="row.economics" :title="`${num(fixedPct(row), 1)}% do valor da venda`"><span class="block text-danger">{{ money(row.economics.fixed_expenses) }}</span><span class="block text-[11px] text-ink">{{ share(row.economics.fixed_expenses, row.economics.revenue) }}</span></span>
                  <span v-else>—</span>
                </td>
                <td class="px-2 py-2 text-right align-top" :class="hideCls" data-numeric>
                  <template v-if="row.economics">
                    <span v-if="row.economics.cost !== null">{{ money(row.economics.cost) }}</span>
                    <span v-else class="text-[11px] text-warning">sem custo</span>
                  </template>
                  <template v-else>—</template>
                </td>
                <td class="px-2 py-2 text-right align-top" data-numeric>
                  <template v-if="row.economics && row.economics.net_profit !== null">
                    <span class="block font-semibold" :class="row.economics.net_profit < 0 ? 'text-danger' : 'text-success'">{{ money(row.economics.net_profit) }}</span>
                    <span class="block text-[11px] text-ink">{{ pct(row.economics.net_profit_pct) }}</span>
                  </template>
                  <span v-else class="text-ink-3" :title="row.economics ? 'Sem custo de algum item: o lucro não pode ser calculado' : 'Venda cancelada'">—</span>
                </td>
                <td class="px-2 py-2 text-right align-top" data-numeric data-test="col-ads">
                  <template v-if="row.economics && row.economics.ads_state !== 'sem_ads'">
                    <span :title="ADS_HINT[row.economics.ads_state]"><span class="block" :class="row.economics.ads_cost > 0 ? 'text-danger' : ''">{{ money(row.economics.ads_cost) }}</span><span class="block text-[11px] text-ink">{{ share(row.economics.ads_cost, row.economics.revenue) }}</span></span>
                    <span v-if="row.economics.ads_state === 'pendente'" class="block text-[10px] text-warning" :title="ADS_HINT.pendente">pendente</span>
                  </template>
                  <span v-else class="text-ink-3" :title="row.economics ? ADS_HINT.sem_ads : ''">—</span>
                </td>
                <td class="px-2 py-2 text-right align-top" data-numeric data-test="col-lucro-pos-ads">
                  <template v-if="row.economics && row.economics.net_profit_after_ads !== null">
                    <span class="block font-semibold" :class="row.economics.net_profit_after_ads < 0 ? 'text-danger' : 'text-success'">{{ money(row.economics.net_profit_after_ads) }}</span>
                    <span class="block text-[11px] text-ink">{{ pct(row.economics.net_profit_after_ads_pct) }}</span>
                  </template>
                  <span v-else class="text-ink-3">—</span>
                </td>
                <td class="px-2 py-2 align-top">
                  <span v-if="row.stage?.label" class="mb-1 flex flex-wrap items-center gap-1" data-test="sale-stage">
                    <span class="text-[12px] font-semibold text-ink">{{ row.stage.label }}</span>
                    <span v-if="row.stage.late" class="pill-danger" :title="row.stage.post_deadline ? `Prazo para postar: ${dateTimeShort(row.stage.post_deadline)}` : undefined" data-test="sale-late">Atrasada</span>
                    <span v-if="stageNote(row)" class="text-[11px] text-ink-2">{{ stageNote(row) }}</span>
                  </span>
                  <span v-if="row.stage?.waiting_ml" class="mb-1 block text-[11px] text-ink-2" data-test="sale-aguardando-ml">{{ row.stage.waiting_reason ?? 'Aguardando o ML liberar a etiqueta' }}</span>
                  <span v-if="docsLine(row)" class="mb-1 block text-[11px] text-ink-2" data-test="sale-docs">{{ docsLine(row) }}</span>
                  <span v-if="dceDue(row)" class="mb-1 block text-[11px] font-semibold text-warning" data-test="sale-dce-prazo">{{ dceDue(row) }}</span>
                  <span v-if="row.stage?.dce" class="mb-1 block text-[11px]" data-test="sale-dce">
                    <span :class="row.stage.dce.status === 'emitida' ? 'text-success' : row.stage.dce.status === 'erro' ? 'text-danger' : 'text-ink-2'"
                      :title="row.stage.dce.error ?? undefined">{{ row.stage.dce.status === 'emitida' ? 'DC-e emitida' : row.stage.dce.status === 'erro' ? 'DC-e: erro' : 'DC-e em emissão' }}</span>
                    <DceFiles v-if="row.stage.dce.status === 'emitida' && session.selectedAccountId" class="ml-1" :client="sales.client" :account-id="session.selectedAccountId" :emission="row.stage.dce" />
                  </span>
                  <span :class="tone(row.shipping.tone)">{{ row.shipping.label }}</span>
                  <span class="mt-1 flex items-center gap-1.5" data-test="sale-channel">
                    <img src="/logistica/ml-oval.png" alt="Mercado Livre" title="Venda do Mercado Livre" class="h-5 w-auto shrink-0" />
                    <LogisticBadge :type="row.shipping.logistic_type" :label="row.shipping.logistic_label" data-test="sale-logistic-badge" />
                  </span>
                </td>
              </tr>
              <tr v-if="expanded === row.order_id" class="border-b border-line bg-surface-2">
                <td :colspan="COLUMNS.length" class="border-l-4 border-l-primary px-4 py-4">
                  <SaleDetailPanel :sale="details[row.order_id]" />
                </td>
              </tr>
            </template>
          </tbody>
        </table>

        <div v-if="response && response.total > 0" class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-[12px] text-ink-2">
          <span>{{ int(response.total) }} vendas · página {{ response.page }} de {{ pages }}</span>
          <div class="flex gap-2">
            <button type="button" class="btn-link" :disabled="response.page <= 1" @click="sales.setPage(response.page - 1)">Anterior</button>
            <button type="button" class="btn-link" :disabled="response.page >= pages" @click="sales.setPage(response.page + 1)">Próxima</button>
          </div>
        </div>
      </div>
    </template>
    <ShippingLabelsDialog v-if="labelsOpen && session.selectedAccountId" :client="sales.client" :account-id="session.selectedAccountId" :order-ids="picked" @close="closeLabels" />
    <ContentDeclarationDialog v-if="dceOpen && session.selectedAccountId" :client="sales.client" :account-id="session.selectedAccountId" :rows="pickedList" @close="closeDce" @updated="refreshSoon" />
    <ErpInvoiceDialog v-if="comboOpen && session.selectedAccountId" :client="sales.client" :account-id="session.selectedAccountId" :account-name="accountName" :order-ids="picked" with-dce
      @close="(changed: boolean) => { comboOpen = false; if (changed) { setPicked([]); refreshSoon() } }" @updated="refreshSoon" />
    <ErpInvoiceDialog v-if="invoiceOpen && session.selectedAccountId" :client="sales.client" :account-id="session.selectedAccountId" :account-name="accountName" :order-ids="picked" @close="closeInvoice" />
  </div>
</template>
