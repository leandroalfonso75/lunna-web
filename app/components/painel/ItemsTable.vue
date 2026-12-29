<script setup lang="ts">
import { SALES_HINT } from '../../lib/salesColumn'
import { useErpName } from '../../composables/useErpName'
import LogisticBadge from '../ui/LogisticBadge.vue'
import ItemsBulkEdit from './ItemsBulkEdit.vue'
import ReplicateDialog from './ReplicateDialog.vue'
import FullPlanPanel from '../estoque/FullPlanPanel.vue'
import { ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, PencilSquareIcon, TrashIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import { useItemsTable } from '../../composables/useItemsTable'
import { usePageHeader } from '../../composables/usePageHeader'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl, dateFull, int, num, pct } from '../../lib/format'
import { useSessionStore } from '../../stores/session'
import type { ItemsNumericFilterKey } from '../../lib/itemsQuery'
import type { ItemEconomics, ItemRow } from '../../types/painel'

// {erp} = nome do ERP conectado à empresa (useErpName)
const COST_SOURCE_TEXT: Record<string, string> = {
  lunna: 'Custo PEPS dos lançamentos de estoque do Lunna',
  peps: 'Custo PEPS do {erp}',
  cadastro: 'Custo cadastrado no produto do {erp}',
  custo_medio: 'Custo médio do produto no {erp}',
  ultima_entrada: 'Custo da última entrada de estoque no {erp} (produto sem saldo)',
  kit: 'Kit: soma do custo dos componentes no {erp}',
  manual: 'Custo informado manualmente',
  variacoes: 'Anúncio com variações: média do custo dos SKUs das variações vendidas nos últimos 90 dias (kits pela soma dos componentes)'
}
const { name: erp, erpText } = useErpName()
const COST_SOURCE_LABEL = computed<Record<string, string>>(() => Object.fromEntries(Object.entries(COST_SOURCE_TEXT).map(([k, v]) => [k, erpText(v)])))

const money = (v: number | null | undefined) => (v === null || v === undefined ? '—' : brl(v))
/** Percentual de um custo sobre o preço de venda. */
const share = (v: number | null | undefined, price: number) => (v === null || v === undefined || !price ? '' : pct((v / price) * 100))

function feesHint(e: ItemEconomics): string {
  if (!e.fees_known) return 'A tarifa do Mercado Livre ainda não foi lida para este anúncio.'
  return `Frete ${brl(e.shipping)} + taxa fixa ${brl(e.fixed_fee)} + financiamento ${brl(e.financing)}`
}

/**
 * Tabela de anúncios (`/anuncios`, SPEC §7.7). Chama `useItemsTable()`
 * (único ponto de instância — a página não repete a chamada) e cuida só do
 * que é do componente: abrir/fechar o detalhe da linha, montar as colunas.
 * Toda regra (filtro/busca/ordenação/paginação) é da API; aqui só se manda
 * o que o usuário digitou/clicou.
 */
const COLUMNS: { key: string; label: string; sort?: string; filter?: 'text' | 'numeric'; placeholder?: string; width: string; hide?: boolean }[] = [
  // caixa de seleção, curva ABC (bola) e data de criação: pedido do usuário em 24/11/2026
  { key: 'select', label: '', width: 'w-[3%]' },
  { key: 'curve', label: 'Curva', sort: 'curve', width: 'w-[5%]' },
  { key: 'title', label: 'Anúncio', sort: 'title', filter: 'text', placeholder: 'título ou ID', width: 'w-[18%] max-xl:w-[22%]' },
  { key: 'sku', label: 'SKU', sort: 'sku', filter: 'text', placeholder: 'sem sku', width: 'w-[8%]' },
  { key: 'date_created', label: 'Criado em', sort: 'date_created', width: 'w-[7%]' },
  { key: 'price', label: 'Preço', sort: 'price', filter: 'numeric', placeholder: '>50', width: 'w-[8%]' },
  { key: 'stock', label: 'Estoque', sort: 'stock', filter: 'numeric', placeholder: '>10', width: 'w-[6%]' },
  // Vendas (29/12/2026): total do ML desde a criação e, embaixo, os últimos 30 dias; ordena pelo total ou pelos 30 dias
  { key: 'sales', label: 'Vendas', sort: 'sales_total', width: 'w-[6%]' },
  { key: 'cost', label: 'Custo', width: 'w-[8%]' },
  { key: 'commission', label: 'Comissão', width: 'w-[8%]' },
  { key: 'shipping_fees', label: 'Frete/taxas', width: 'w-[8%]' },
  { key: 'fixed_expenses', label: 'Desp. Oper.', width: 'w-[7%]' },
  { key: 'tax', label: 'Imposto', width: 'w-[7%]' },
  { key: 'net_profit', label: 'Lucro antes Ads', sort: 'net_profit_pct', width: 'w-[9%]' },
  { key: 'ads', label: 'Custo Ads', width: 'w-[7%]' },
  { key: 'net_profit_after_ads', label: 'Lucro pós Ads', sort: 'net_profit_after_ads_pct', width: 'w-[9%]' },
  { key: 'coverage_days', label: 'Cobertura', sort: 'coverage_days', filter: 'numeric', placeholder: '<14', width: 'w-[7%]', hide: true },
  { key: 'quality_score', label: 'Qualidade', sort: 'quality_score', filter: 'numeric', placeholder: '>=70', width: 'w-[8%]', hide: true }
]


const MONEY_COLUMNS = ['cost', 'commission', 'shipping_fees', 'fixed_expenses', 'tax', 'net_profit', 'ads', 'net_profit_after_ads']

const STATUS_TABS: { value: 'active' | 'paused' | 'closed' | 'all'; label: string }[] = [
  { value: 'active', label: 'Ativos' },
  { value: 'paused', label: 'Pausados' },
  { value: 'closed', label: 'Finalizados' },
  { value: 'all', label: 'Todos' }
]

// "Anúncios criados há mais de N dias": filtro da página, acima das abas Todos e Catálogo (24/11/2026)
// e "Quantidade de Vendas" (25/11/2026), cumulativos
// kind="traditional": aba Tradicional (25/11/2026), só anúncios que não são de catálogo, com a sincronização com catálogo
const props = defineProps<{ createdOlderThan?: number | null; sales?: string | null; kind?: 'traditional' | null }>()

const table = useItemsTable()
const { filters, response, loading, stale, loadError, account, sync, generatedAt, refreshing } = table
filters.createdOlderThan = props.createdOlderThan ?? null
filters.sales = props.sales ?? null
filters.kind = props.kind ?? null
const traditional = computed(() => props.kind === 'traditional')
watch(() => props.createdOlderThan, (days) => table.setCreatedOlderThan(days ?? null))
watch(() => props.sales, (sales) => table.setSales(sales ?? null))

const header = usePageHeader()
watchEffect(() => {
  header.state.title = 'Anúncios'
  header.state.subtitle = account.value ? `Mercado Livre · ${account.value.nickname}` : 'Mercado Livre'
  header.state.sync = sync.value
  header.state.generatedAt = generatedAt.value
  header.state.refreshing = refreshing.value
  header.state.onRefresh = table.refreshNow
})

onMounted(table.start)
onBeforeUnmount(table.stop)

const expandedId = ref<string | null>(null)

function toggleRow(item: ItemRow) {
  expandedId.value = expandedId.value === item.id ? null : item.id
}

// Modo "focado" (?id=): expande a única linha assim que ela chegar.
watchEffect(() => {
  if (filters.id && response.value?.items[0]) expandedId.value = response.value.items[0].id
})

function onNumericInput(key: ItemsNumericFilterKey, event: Event) {
  table.setNumericFilter(key, (event.target as HTMLInputElement).value)
}

function totalPages(): number {
  if (!response.value || !response.value.per_page) return 1
  return Math.max(1, Math.ceil(response.value.total / response.value.per_page))
}

// ---- curva ABC: bola azul (A), verde (B) e vermelha (C), como pedido em 24/11/2026 ----
const CURVE_BALL: Record<string, string> = { A: 'bg-info', B: 'bg-success', C: 'bg-danger' }
const CURVE_HINT: Record<string, string> = {
  A: 'Curva A: os anúncios que somam a maior parte do faturamento dos últimos 30 dias',
  B: 'Curva B: faturamento intermediário nos últimos 30 dias',
  C: 'Curva C: pouco ou nenhum faturamento nos últimos 30 dias'
}

// ---- seleção, excluir e editar selecionados ----
const session = useSessionStore()
const toast = useToast()
const { $api } = useNuxtApp()

const selected = ref<string[]>([])
/** Replicar para outra conta (14/12/2026) */
const replicating = ref<string[] | null>(null)
/** "Montar envio Full" (16/12/2026) */
const fullPlanIds = ref<string[] | null>(null)
const pageIds = computed(() => (response.value?.items ?? []).map((i) => i.id))
const allOnPage = computed(() => pageIds.value.length > 0 && pageIds.value.every((id) => selected.value.includes(id)))
const someOnPage = computed(() => !allOnPage.value && pageIds.value.some((id) => selected.value.includes(id)))
// mudou a página ou os filtros: a seleção fica só com o que continua na tela
watch(pageIds, (ids) => { selected.value = selected.value.filter((id) => ids.includes(id)) })

function toggleSelect(id: string, on: boolean) {
  selected.value = on ? [...new Set([...selected.value, id])] : selected.value.filter((x) => x !== id)
}
function toggleAll(on: boolean) {
  selected.value = on ? [...new Set([...selected.value, ...pageIds.value])] : selected.value.filter((id) => !pageIds.value.includes(id))
}

interface DeleteResult { item_id: string; ok: boolean; message: string; catalog_of?: string | null }
interface LinkedCatalogs { item_id: string; catalogs: string[] }
interface ParentVariations { item_id: string; others: string[] }
interface DeletePreview { item_ids: string[]; variations: ParentVariations[]; linked: LinkedCatalogs[] }
const confirmingDelete = ref(false)
const deleting = ref(false)
const preparingDelete = ref(false)
const deleteResults = ref<DeleteResult[] | null>(null)
const editingIds = ref<string[] | null>(null)
// tradicionais selecionados sincronizados com catálogo: o catálogo sai junto (25/11/2026); a API diz quais são
const linkedCatalogs = ref<LinkedCatalogs[]>([])
const linkedCatalogCount = computed(() => linkedCatalogs.value.reduce((n, l) => n + l.catalogs.length, 0))
// anúncio pai (filtros de criação/vendas ligados, 25/11/2026): excluir o pai exclui todas as variações da família
const parentVariations = ref<ParentVariations[]>([])
const deleteCount = ref(0)
const withVariations = computed(() => !!response.value?.grouped_by_parent)

// variações do pai abertas na tabela (seta ao lado do nome, como em Produtos)
const openFamilies = ref<string[]>([])
function toggleFamily(id: string) {
  openFamilies.value = openFamilies.value.includes(id) ? openFamilies.value.filter((x) => x !== id) : [...openFamilies.value, id]
}

async function openDelete() {
  preparingDelete.value = true
  try {
    const query: Record<string, unknown> = { account_id: session.selectedAccountId, 'item_ids[]': selected.value }
    if (withVariations.value) query.with_variations = true
    const res = await $api<DeletePreview>('/api/items/delete_preview', { query })
    linkedCatalogs.value = res.linked
    parentVariations.value = res.variations ?? []
    deleteCount.value = (res.item_ids?.length ?? selected.value.length) + linkedCatalogCount.value
    confirmingDelete.value = true
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível conferir os anúncios selecionados agora. Nada foi alterado.'))
  } finally {
    preparingDelete.value = false
  }
}

async function deleteSelected() {
  deleting.value = true
  try {
    const res = await $api<{ ok: boolean; message: string; results: DeleteResult[] }>('/api/items/bulk_delete', {
      method: 'POST', query: { account_id: session.selectedAccountId },
      body: { item_ids: selected.value, confirm: true, with_catalog: linkedCatalogs.value.length > 0, ...(withVariations.value ? { with_variations: true } : {}) }
    })
    confirmingDelete.value = false
    // com catálogo junto, mostra o resultado de cada anúncio (tradicional e catálogo), mesmo dando tudo certo
    if (res.ok) toast.success(res.message)
    if (!res.ok || res.results.some((r) => r.catalog_of) || parentVariations.value.length) deleteResults.value = res.results
    selected.value = selected.value.filter((id) => !res.results.some((r) => r.ok && r.item_id === id))
    table.refreshNow()
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível excluir os anúncios agora. Nada foi alterado.'))
  } finally {
    deleting.value = false
  }
}

const titleOf = (id: string) => response.value?.items.find((i) => i.id === id)?.title ?? id
</script>

<template>
  <div class="space-y-4">
    <div v-if="filters.id" class="card flex flex-wrap items-center justify-between gap-3 p-3">
      <p class="text-[14px] text-ink-2">Mostrando 1 anúncio.</p>
      <button type="button" class="btn-secondary" @click="table.showAllItems">Ver todos</button>
    </div>

    <template v-else>
      <nav class="tab-bar tab-bar-sub" aria-label="Abas de status">
        <button
          v-for="tab in STATUS_TABS"
          :key="tab.value"
          type="button"
          :class="filters.status === tab.value ? 'tab-active' : 'tab'"
          @click="table.setStatus(tab.value)"
        >
          {{ tab.label }} ({{ response?.status_counts[tab.value] ?? 0 }})
        </button>
      </nav>

      <div class="flex flex-wrap items-center gap-3">
        <div class="relative min-w-[220px] flex-1">
          <MagnifyingGlassIcon class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input
            :value="filters.q"
            type="search"
            class="input pl-9"
            placeholder="Buscar por título, ID ou SKU"
            aria-label="Buscar anúncios"
            @input="table.setQuery(($event.target as HTMLInputElement).value)"
          />
        </div>

        <select :value="filters.type" class="input w-auto" aria-label="Tipo de anúncio" @change="table.setType(($event.target as HTMLSelectElement).value as '' | 'P' | 'C')">
          <option value="">Todos os tipos</option>
          <option value="P">Premium</option>
          <option value="C">Clássico</option>
        </select>

        <select
          :value="filters.shipping"
          class="input w-auto"
          aria-label="Envio"
          @change="table.setShipping(($event.target as HTMLSelectElement).value as '' | 'full' | 'non_full')"
        >
          <option value="">Todo envio</option>
          <option value="full">Full</option>
          <option value="non_full">Fora do Full</option>
        </select>

        <button
          v-if="(response?.active_filters_count ?? 0) > 0"
          type="button"
          class="btn-link"
          @click="table.clearFilters"
        >
          Limpar filtros ({{ response?.active_filters_count }})
        </button>
      </div>

      <div v-if="filters.alert && response?.active_filter.alert" class="flex items-center gap-2">
        <span class="pill-primary">
          {{ response.active_filter.alert.title }}
          <button type="button" class="ml-1 font-semibold" aria-label="Remover filtro de alerta" @click="table.setAlert(null)">×</button>
        </span>
      </div>
    </template>

    <p v-if="stale" role="status" class="rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-warning">
      Não foi possível atualizar agora — mostrando os últimos dados.
    </p>

    <div v-if="loadError" class="card p-6 text-center" role="alert">
      <p class="text-[15px] text-danger">{{ loadError }}</p>
      <button type="button" class="btn-link mt-3" @click="table.refreshNow">Tentar de novo</button>
    </div>

    <div v-if="selected.length && !loadError" class="sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-card border border-primary bg-primary-soft px-3 py-2" data-test="acoes-selecionados">
      <span class="text-[13px] font-semibold text-ink" data-test="contagem-selecionados">{{ selected.length }} anúncio(s) selecionado(s)</span>
      <button type="button" class="btn-link text-[12px]" @click="selected = []">Limpar seleção</button>
      <div class="ml-auto flex flex-wrap items-center gap-2">
        <button type="button" class="btn-secondary" data-test="editar-selecionados-botao" @click="editingIds = [...selected]">
          <PencilSquareIcon class="h-4 w-4" aria-hidden="true" /> Editar anúncios selecionados
        </button>
        <button type="button" class="btn-secondary" data-test="envio-full-selecionados" @click="fullPlanIds = [...selected]">Montar envio Full</button>
        <button v-if="session.mlAccounts.length > 1" type="button" class="btn-secondary" :disabled="!session.isAdmin" :title="session.isAdmin ? 'Monta o anúncio na outra conta, para conferir e publicar' : 'Só administradores'" data-test="replicar-selecionados" @click="replicating = [...selected]">
          Replicar para outra conta
        </button>
        <button type="button" class="btn-danger" :disabled="!session.isAdmin" :title="session.isAdmin ? '' : 'Só administradores excluem anúncios no Mercado Livre'"
          data-test="excluir-selecionados" :aria-busy="preparingDelete" @click="!preparingDelete && openDelete()">
          <TrashIcon class="h-4 w-4" aria-hidden="true" /> {{ preparingDelete ? 'Conferindo…' : 'Excluir anúncios selecionados' }}
        </button>
      </div>
    </div>

    <div v-if="!loadError" class="card overflow-hidden">
      <div>
        <table class="nv-dense w-full table-fixed border-collapse text-[12px]" style="--mt: 1500px">
          <thead>
            <tr class="border-b border-line">
              <th
                v-for="column in COLUMNS"
                :key="column.key"
                scope="col"
                class="px-2 py-2 font-semibold text-ink-2"
                :class="[column.width, ['title', 'sku', 'date_created'].includes(column.key) ? 'text-left' : ['select', 'curve'].includes(column.key) ? 'text-center' : 'text-right', column.hide ? 'max-xl:hidden' : '']"
                :aria-sort="column.sort && !filters.id && response?.sort === column.sort ? (response?.dir === 'asc' ? 'ascending' : 'descending') : undefined"
                :title="column.key === 'sales' ? SALES_HINT : undefined"
              >
                <input
                  v-if="column.key === 'select'"
                  type="checkbox" class="h-4 w-4 cursor-pointer align-middle"
                  :checked="allOnPage" :indeterminate="someOnPage" :disabled="!pageIds.length"
                  aria-label="Selecionar todos os anúncios desta página" data-test="selecionar-todos"
                  @change="toggleAll(($event.target as HTMLInputElement).checked)"
                />
                <span v-else-if="column.key === 'sales' && !filters.id" class="inline-flex flex-col items-end" data-test="ordenar-vendas">
                  <button type="button" class="inline-flex items-center gap-1 hover:text-ink" :class="response?.sort === 'sales_total' ? 'text-ink' : ''" @click="table.sortBy('sales_total')">
                    Vendas
                    <ChevronUpIcon v-if="response?.sort === 'sales_total' && response?.dir === 'asc'" class="h-3.5 w-3.5" aria-hidden="true" />
                    <ChevronDownIcon v-else-if="response?.sort === 'sales_total' && response?.dir === 'desc'" class="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <button type="button" class="inline-flex items-center gap-0.5 text-[10px] font-normal hover:text-ink" :class="response?.sort === 'units_30d' ? 'text-ink' : 'text-ink-3'" aria-label="Ordenar pelas vendas dos últimos 30 dias" @click="table.sortBy('units_30d')">
                    30d
                    <ChevronUpIcon v-if="response?.sort === 'units_30d' && response?.dir === 'asc'" class="h-3 w-3" aria-hidden="true" />
                    <ChevronDownIcon v-else-if="response?.sort === 'units_30d' && response?.dir === 'desc'" class="h-3 w-3" aria-hidden="true" />
                  </button>
                </span>
                <button
                  v-else-if="column.sort && !filters.id"
                  type="button"
                  class="inline-flex items-center gap-1 hover:text-ink"
                  :class="response?.sort === column.sort ? 'text-ink' : ''"
                  @click="table.sortBy(column.sort)"
                >
                  {{ column.label }}
                  <ChevronUpIcon v-if="response?.sort === column.sort && response?.dir === 'asc'" class="h-3.5 w-3.5" aria-hidden="true" />
                  <ChevronDownIcon v-else-if="response?.sort === column.sort && response?.dir === 'desc'" class="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span v-else>
                  {{ column.label }}
                  <span v-if="MONEY_COLUMNS.includes(column.key)" class="block text-[10px] font-normal text-ink-3">{{ column.key === 'net_profit' ? '% e R$' : 'R$' }}</span>
                </span>
              </th>
            </tr>
            <tr v-if="!filters.id" class="border-b border-line">
              <th v-for="column in COLUMNS" :key="`f-${column.key}`" class="px-2 py-1.5" :class="column.hide ? 'max-xl:hidden' : ''">
                <input
                  v-if="column.filter === 'text' && column.key === 'title'"
                  :value="filters.titleFilter"
                  type="text"
                  class="input h-8 text-[13px]"
                  :placeholder="column.placeholder"
                  :aria-label="`Filtrar por ${column.label}`"
                  @input="table.setTitleFilter(($event.target as HTMLInputElement).value)"
                />
                <input
                  v-else-if="column.filter === 'text' && column.key === 'sku'"
                  :value="filters.skuFilter"
                  type="text"
                  class="input h-8 text-[13px]"
                  :placeholder="column.placeholder"
                  :aria-label="`Filtrar por ${column.label}`"
                  @input="table.setSkuFilter(($event.target as HTMLInputElement).value)"
                />
                <input
                  v-else-if="column.filter === 'numeric'"
                  :value="filters.numericFilters[column.key as ItemsNumericFilterKey] ?? ''"
                  type="text"
                  inputmode="text"
                  class="input h-8 text-[13px]"
                  :class="response?.invalid_filters.includes(column.key) ? 'border-danger text-danger' : ''"
                  :placeholder="column.placeholder"
                  :aria-label="`Filtrar por ${column.label}`"
                  :aria-invalid="response?.invalid_filters.includes(column.key) ? 'true' : 'false'"
                  @input="onNumericInput(column.key as ItemsNumericFilterKey, $event)"
                />
              </th>
            </tr>
          </thead>

          <tbody>
            <template v-if="loading && !response">
              <tr v-for="i in 8" :key="i" class="border-b border-line">
                <td :colspan="COLUMNS.length" class="px-3 py-3"><div class="h-4 animate-pulse rounded bg-surface-2" /></td>
              </tr>
            </template>

            <tr v-else-if="!response?.items.length">
              <td :colspan="COLUMNS.length" class="px-3 py-10 text-center text-ink-3">Nenhum anúncio encontrado com esses filtros.</td>
            </tr>

            <template v-for="item in response?.items ?? []" :key="item.id">
              <tr class="group cursor-pointer border-b border-line hover:bg-surface-2" :class="{ 'bg-primary-soft': selected.includes(item.id) }" data-test="linha-anuncio" @click="toggleRow(item)">
                <td class="px-2 py-2 text-center" @click.stop>
                  <input
                    type="checkbox" class="h-4 w-4 cursor-pointer align-middle" :checked="selected.includes(item.id)"
                    :aria-label="`Selecionar ${item.title}`" data-test="selecionar-anuncio"
                    @change="toggleSelect(item.id, ($event.target as HTMLInputElement).checked)"
                  />
                </td>
                <td class="px-2 py-2 text-center" data-test="col-curva">
                  <span
                    v-if="item.curve"
                    class="inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-white"
                    :class="CURVE_BALL[item.curve]" :title="CURVE_HINT[item.curve]" :aria-label="`Curva ${item.curve}`"
                    :data-curve="item.curve"
                  >{{ item.curve }}</span>
                  <span v-else class="text-ink-3" title="Fora da Curva ABC (finalizado sem venda nos últimos 60 dias)">—</span>
                </td>
                <td class="px-2 py-2">
                  <p class="truncate text-[13px] font-medium text-ink" :title="item.title">{{ item.title }}</p>
                  <p v-if="item.family" class="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]" data-test="anuncio-pai" @click.stop>
                    <button
                      type="button" class="inline-flex items-center gap-0.5 rounded-full bg-info-soft px-2 py-0.5 font-semibold text-info"
                      :aria-expanded="openFamilies.includes(item.id)" :title="`Anúncio pai: ${item.family.count} variações somando ${int(item.family.sold_total)} vendas`"
                      data-test="variacoes-toggle" @click="toggleFamily(item.id)"
                    >
                      <ChevronRightIcon class="h-3 w-3 transition-transform" :class="{ 'rotate-90': openFamilies.includes(item.id) }" aria-hidden="true" />
                      {{ item.family.count }} variações · {{ int(item.family.sold_total) }} vendas
                    </button>
                  </p>
                  <p class="truncate text-[12px] text-ink-3">
                    {{ item.id }} · {{ item.status_label }}
                    <LogisticBadge v-if="item.full" type="fulfillment" class="ml-1" />
                  </p>
                  <p v-if="traditional && item.catalog_sync" class="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]" data-test="sync-catalogo" @click.stop>
                    <span
                      class="rounded-full px-2 py-0.5 font-semibold"
                      :class="item.catalog_sync.length ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'"
                    >{{ item.catalog_sync.length ? 'Sincronizado com catálogo' : 'Não sincronizado com catálogo' }}</span>
                    <a
                      v-for="c in item.catalog_sync" :key="c.item_id"
                      :href="c.permalink" target="_blank" rel="noopener" class="btn-link text-[11px]"
                      :title="`Abrir o anúncio de catálogo ${c.item_id}`" data-test="link-catalogo"
                    >{{ c.item_id }}</a>
                  </p>
                </td>
                <td class="truncate px-2 py-2 text-ink-2" :title="item.sku ?? 'sem SKU'">{{ item.sku ?? 'sem SKU' }}</td>
                <td class="px-2 py-2 text-ink-2" data-numeric data-test="col-criado">{{ (item.family?.date_created ?? item.date_created) ? dateFull((item.family?.date_created ?? item.date_created) as string) : '—' }}</td>
                <td class="px-2 py-2 text-right" data-numeric>
                  <span v-if="item.original_price" class="block text-[11px] text-ink-3 line-through">{{ brl(item.original_price) }}</span>
                  {{ brl(item.price) }}
                </td>
                <td class="px-2 py-2 text-right" data-numeric :class="{ 'font-semibold text-danger': item.stock_state === 'bad', 'text-warning': item.stock_state === 'warn' }">
                  {{ int(item.stock) }}
                </td>
                <td class="px-2 py-2 text-right" data-numeric data-test="col-vendas" :title="SALES_HINT">
                  <span class="font-semibold text-ink">{{ item.sales_total == null ? '—' : int(item.sales_total) }}</span>
                  <span class="block text-[11px] text-ink-3">30d: {{ int(item.sales_30d ?? 0) }}</span>
                </td>
                <td class="px-2 py-2 text-right" data-numeric data-test="col-custo">
                  <template v-if="item.economics">
                    <span v-if="item.economics.cost !== null" :title="COST_SOURCE_LABEL[item.economics.cost_source ?? ''] ?? ''">
                      <span class="block text-danger">{{ money(item.economics.cost) }}</span>
                      <span class="block text-[11px] text-ink">{{ share(item.economics.cost, item.economics.price) }}</span>
                    </span>
                    <span v-else class="text-[11px] text-warning" :title="`Sem custo no ${erp} para este SKU`">sem custo</span>
                  </template>
                  <span v-else class="text-ink-3">—</span>
                </td>
                <td class="px-2 py-2 text-right" data-numeric data-test="col-comissao">
                  <span
                    v-if="item.economics && item.economics.fees_known"
                    :title="item.economics.fees_split ? 'Comissão do Mercado Livre' : 'Tarifa total do Mercado Livre (o detalhe ainda não foi lido)'"
                  ><span class="block text-danger">{{ money(item.economics.commission) }}</span><span class="block text-[11px] text-ink">{{ share(item.economics.commission, item.economics.price) }}</span></span>
                  <span v-else class="text-ink-3">—</span>
                </td>
                <td class="px-2 py-2 text-right" data-numeric data-test="col-frete">
                  <span v-if="item.economics" :title="feesHint(item.economics)"><span class="block text-danger">{{ money(item.economics.shipping_fees) }}</span><span class="block text-[11px] text-ink">{{ share(item.economics.shipping_fees, item.economics.price) }}</span></span>
                  <span v-else class="text-ink-3">—</span>
                </td>
                <td class="px-2 py-2 text-right" data-numeric data-test="col-despesas">
                  <span v-if="item.economics" :title="`${num(item.economics.fixed_expenses_pct, 1)}% do preço de venda`"><span class="block text-danger">{{ money(item.economics.fixed_expenses) }}</span><span class="block text-[11px] text-ink">{{ share(item.economics.fixed_expenses, item.economics.price) }}</span></span>
                  <span v-else class="text-ink-3">—</span>
                </td>
                <td class="px-2 py-2 text-right" data-numeric data-test="col-imposto">
                  <span v-if="item.economics" :title="`${num(item.economics.tax_pct, 1)}% do preço de venda (Configurações > Impostos e margem)`"><span class="block text-danger">{{ money(item.economics.tax) }}</span><span class="block text-[11px] text-ink">{{ share(item.economics.tax, item.economics.price) }}</span></span>
                  <span v-else class="text-ink-3">—</span>
                </td>
                <td class="px-2 py-2 text-right" data-numeric data-test="col-lucro">
                  <template v-if="item.economics && item.economics.net_profit !== null">
                    <span class="block font-semibold" :class="item.economics.net_profit < 0 ? 'text-danger' : 'text-success'" data-test="lucro-valor">{{ money(item.economics.net_profit) }}</span>
                    <span class="block text-[11px] text-ink" data-test="lucro-pct">{{ pct(item.economics.net_profit_pct) }}</span>
                  </template>
                  <span v-else class="text-ink-3" :title="item.economics ? `Sem custo no ${erp}: o lucro não pode ser calculado` : ''">—</span>
                </td>
                <td class="px-2 py-2 text-right" data-numeric data-test="col-ads">
                  <span v-if="item.economics" :title="item.economics.ads_spend > 0 ? `${brl(item.economics.ads_spend)} em ${item.economics.ads_days} dias ÷ ${item.economics.ads_units} unidades vendidas` : `Sem gasto de Ads nos últimos ${item.economics.ads_days} dias`">
                    <span class="block" :class="item.economics.ads_unit > 0 ? 'text-danger' : 'text-ink-3'">{{ money(item.economics.ads_unit) }}</span>
                    <span class="block text-[11px] text-ink">{{ share(item.economics.ads_unit, item.economics.price) }}</span>
                  </span>
                  <span v-else class="text-ink-3">—</span>
                </td>
                <td class="px-2 py-2 text-right" data-numeric data-test="col-lucro-pos-ads">
                  <template v-if="item.economics && item.economics.net_profit_after_ads !== null">
                    <span class="block font-semibold" :class="item.economics.net_profit_after_ads < 0 ? 'text-danger' : 'text-success'">{{ money(item.economics.net_profit_after_ads) }}</span>
                    <span class="block text-[11px] text-ink">{{ pct(item.economics.net_profit_after_ads_pct) }}</span>
                  </template>
                  <span v-else class="text-ink-3">—</span>
                </td>
                <td class="px-2 py-2 text-right max-xl:hidden" data-numeric :class="{ 'font-semibold text-danger': item.coverage_state === 'bad', 'text-warning': item.coverage_state === 'warn' }">
                  {{ item.coverage_days !== null ? `${num(item.coverage_days, 1)} d` : '—' }}
                </td>
                <td class="px-2 py-2 max-xl:hidden">
                  <div v-if="item.quality_score !== null" class="flex items-center justify-end gap-1.5">
                    <div class="h-1.5 w-8 overflow-hidden rounded-full bg-surface-2">
                      <div
                        class="h-full rounded-full"
                        :class="{ 'bg-success': item.quality_state === 'ok', 'bg-warning': item.quality_state === 'warn', 'bg-danger': item.quality_state === 'bad' }"
                        :style="{ width: `${item.quality_score}%` }"
                      />
                    </div>
                    <span data-numeric>{{ item.quality_score }}</span>
                  </div>
                  <span v-else class="block text-right text-ink-3">—</span>
                </td>
              </tr>

              <tr v-if="item.family && openFamilies.includes(item.id)" class="border-b border-line bg-surface-2">
                <td :colspan="COLUMNS.length" class="px-4 py-2 text-[12px] text-ink-2" data-test="variacoes-lista">
                  <span class="font-semibold text-ink">{{ item.family.count }} variações deste anúncio pai:</span>
                  {{ item.family.item_ids.join(', ') }}
                </td>
              </tr>

              <tr v-if="expandedId === item.id" class="border-b border-line bg-surface-2">
                <td :colspan="COLUMNS.length" class="border-l-4 border-l-primary px-4 py-4">
                  <div class="grid grid-cols-1 gap-4 text-[13px] sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
                    <div class="card p-4">
                      <p class="mb-2 font-semibold text-ink">Preço e oferta</p>
                      <dl>
                        <div class="def-row">
                          <dt>Preço</dt>
                          <dd data-numeric>
                            <span v-if="item.original_price" class="mr-1 font-normal text-ink-3 line-through">{{ brl(item.original_price) }}</span>
                            {{ brl(item.price) }}
                          </dd>
                        </div>
                        <div v-if="item.discount_pct" class="def-row"><dt>Desconto</dt><dd data-numeric>{{ pct(item.discount_pct) }}</dd></div>
                        <div class="def-row"><dt>Frete</dt><dd>{{ item.free_shipping ? 'Grátis' : 'Pago pelo comprador' }}</dd></div>
                        <div class="def-row"><dt>Logística</dt><dd><LogisticBadge v-if="item.full" type="fulfillment" /><template v-else>Fora do Full</template></dd></div>
                        <div class="def-row"><dt>Catálogo</dt><dd>{{ item.catalog ? 'Sim' : 'Não' }}</dd></div>
                      </dl>
                    </div>

                    <div class="card p-4">
                      <p class="mb-2 font-semibold text-ink">Desempenho 7 dias</p>
                      <div class="grid grid-cols-[1fr_auto_auto] items-center gap-x-3 gap-y-1">
                        <span />
                        <span class="text-right text-[11px] font-medium uppercase tracking-wide text-ink-3">Atual</span>
                        <span class="text-right text-[11px] font-medium uppercase tracking-wide text-ink-3">Anterior</span>

                        <span class="text-ink-2">Visitas</span>
                        <span class="text-right text-ink" data-numeric>{{ int(item.visits_7d) }}</span>
                        <span class="text-right text-ink-3" data-numeric>{{ int(item.prev_visits_7d) }}</span>

                        <span class="text-ink-2">Vendas</span>
                        <span class="text-right text-ink" data-numeric>{{ int(item.units_7d) }}</span>
                        <span class="text-right text-ink-3" data-numeric>{{ int(item.prev_units_7d) }}</span>

                        <span class="text-ink-2">Conversão</span>
                        <span class="text-right text-ink" data-numeric>{{ pct(item.conversion_7d) }}</span>
                        <span class="text-right text-ink-3" data-numeric>{{ pct(item.prev_conversion_7d) }}</span>
                      </div>
                      <dl class="mt-2 border-t border-line pt-1">
                        <div class="def-row">
                          <dt>Variação nas vendas</dt>
                          <dd
                            data-numeric
                            :class="{ 'text-success': item.units_delta_direction === 'up', 'text-danger': item.units_delta_direction === 'down' }"
                          >
                            {{ item.units_delta !== null ? `${item.units_delta > 0 ? '+' : ''}${int(item.units_delta)}` : '—' }}
                          </dd>
                        </div>
                        <div class="def-row"><dt>Faturado</dt><dd data-numeric>{{ brl(item.revenue_7d) }}</dd></div>
                        <div class="def-row"><dt>Após tarifa</dt><dd data-numeric>{{ brl(item.net_after_fee_7d) }}</dd></div>
                      </dl>
                    </div>

                    <div class="card p-4" data-test="resultado-unidade">
                      <p class="mb-2 font-semibold text-ink">Resultado por unidade</p>
                      <dl v-if="item.economics">
                        <div class="def-row"><dt>Preço de venda</dt><dd data-numeric>{{ brl(item.economics.price) }}</dd></div>
                        <div class="def-row">
                          <dt>Custo ({{ erp }})</dt>
                          <dd data-numeric>
                            <template v-if="item.economics.cost !== null">− {{ brl(item.economics.cost) }}</template>
                            <span v-else class="text-warning">sem custo</span>
                          </dd>
                        </div>
                        <div v-if="item.economics.fees_known" class="def-row"><dt>Comissão</dt><dd data-numeric>− {{ brl(item.economics.commission) }}</dd></div>
                        <div class="def-row"><dt>Frete/taxas</dt><dd data-numeric>− {{ brl(item.economics.shipping_fees) }}</dd></div>
                        <div class="def-row"><dt>Despesas Operacionais ({{ num(item.economics.fixed_expenses_pct, 1) }}%)</dt><dd data-numeric>− {{ brl(item.economics.fixed_expenses) }}</dd></div>
                        <div class="def-row"><dt>Imposto ({{ num(item.economics.tax_pct, 1) }}%)</dt><dd data-numeric>− {{ brl(item.economics.tax) }}</dd></div>
                        <div class="def-row"><dt>Custo Ads por unidade ({{ item.economics.ads_days }} dias)</dt><dd data-numeric>− {{ brl(item.economics.ads_unit) }}</dd></div>
                        <div class="def-row border-t border-line pt-1">
                          <dt class="font-semibold text-ink">Lucro antes Ads</dt>
                          <dd v-if="item.economics.net_profit !== null" data-numeric class="font-semibold" :class="item.economics.net_profit < 0 ? 'text-danger' : 'text-success'">
                            {{ brl(item.economics.net_profit) }} ({{ pct(item.economics.net_profit_pct) }})
                          </dd>
                          <dd v-else class="text-ink-3">—</dd>
                        </div>
                      </dl>
                      <p v-else class="text-ink-2">Sem preço de venda para calcular.</p>
                      <p v-if="item.economics && item.economics.cost === null" class="mt-2 text-[12px] text-warning">
                        Este SKU não tem custo no {{ erp }}, por isso o lucro não foi calculado.
                      </p>
                      <p v-if="item.economics && item.economics.cost !== null" class="mt-2 text-[12px] text-ink-3">{{ COST_SOURCE_LABEL[item.economics.cost_source ?? ''] }}.</p>
                      <p v-if="item.economics && !item.economics.fees_split && item.economics.fees_known" class="mt-1 text-[12px] text-ink-3">
                        A tarifa total entrou como comissão; o detalhe (taxa fixa) será lido na próxima atualização.
                      </p>
                    </div>

                    <div class="card p-4">
                      <p class="mb-2 font-semibold text-ink">Estoque e cadastro</p>
                      <dl>
                        <div class="def-row"><dt>Disponível</dt><dd data-numeric>{{ int(item.stock) }}</dd></div>
                        <div class="def-row"><dt>Cobertura</dt><dd data-numeric>{{ item.coverage_days !== null ? `${num(item.coverage_days, 1)} dias` : '—' }}</dd></div>
                        <div class="def-row"><dt>SKU</dt><dd>{{ item.sku ?? 'sem SKU' }}</dd></div>
                        <div class="def-row"><dt>Variações</dt><dd data-numeric>{{ item.variations }}</dd></div>
                      </dl>
                    </div>

                    <div class="card p-4">
                      <p class="mb-2 font-semibold text-ink">Qualidade</p>
                      <template v-if="item.quality_score !== null">
                        <div class="flex items-center gap-2">
                          <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-2">
                            <div
                              class="h-full rounded-full"
                              :class="{ 'bg-success': item.quality_state === 'ok', 'bg-warning': item.quality_state === 'warn', 'bg-danger': item.quality_state === 'bad' }"
                              :style="{ width: `${item.quality_score}%` }"
                            />
                          </div>
                          <span class="shrink-0 text-ink" data-numeric>{{ item.quality_score }}/100</span>
                        </div>
                        <p class="mt-1 text-[12px] text-ink-3">{{ item.quality_level }}</p>
                      </template>
                      <p v-else class="text-ink-2">O Mercado Livre não calculou.</p>
                      <ul v-if="item.quality_actions.length" class="mt-2 space-y-1 text-ink-2">
                        <li v-for="(action, i) in item.quality_actions.slice(0, 6)" :key="i" class="flex gap-1.5">
                          <span class="text-ink-3" aria-hidden="true">•</span>
                          <span><span class="text-ink">{{ action.title }}</span><template v-if="action.label"> — {{ action.label }}</template></span>
                        </li>
                      </ul>
                    </div>
                  </div>
                  <div class="mt-3 flex flex-wrap gap-4 text-[13px]">
                    <a :href="item.links.public" target="_blank" rel="noopener" class="btn-link">Ver anúncio publicado</a>
                    <a :href="item.links.seller_panel" target="_blank" rel="noopener" class="btn-link">Ver no painel do vendedor</a>
                  </div>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>

      <div v-if="response && response.total > response.per_page" class="flex items-center justify-between gap-3 border-t border-line px-3 py-2 text-[13px] text-ink-2">
        <span>{{ response.total }} anúncios · página {{ response.page }} de {{ totalPages() }}</span>
        <div class="flex gap-2">
          <button type="button" class="btn-secondary" :disabled="response.page <= 1" @click="table.setPage(response.page - 1)">Anterior</button>
          <button type="button" class="btn-secondary" :disabled="response.page >= totalPages()" @click="table.setPage(response.page + 1)">Próxima</button>
        </div>
      </div>
    </div>

    <!-- Confirmação da exclusão (pedido do usuário em 24/11/2026) -->
    <div v-if="confirmingDelete" class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="alertdialog" aria-modal="true" aria-labelledby="excluir-titulo" data-test="confirmar-exclusao" @click.self="!deleting && (confirmingDelete = false)">
      <div class="card w-full max-w-lg space-y-4 p-5 text-[13px]">
        <header class="flex items-start gap-3">
          <ExclamationTriangleIcon class="h-6 w-6 shrink-0 text-danger" aria-hidden="true" />
          <p id="excluir-titulo" class="text-[17px] font-semibold text-ink">Confirma a exclusão do(s) anúncio(s) selecionado(s)?</p>
        </header>
        <ul class="max-h-60 space-y-1 overflow-y-auto rounded-card border border-line p-3 text-ink-2">
          <li v-for="id in selected" :key="id" class="truncate"><span class="text-ink-3">{{ id }}</span> · {{ titleOf(id) }}</li>
        </ul>
        <div v-if="parentVariations.length" class="space-y-1 rounded-card border border-danger bg-danger-soft p-3 text-ink" data-test="aviso-variacoes">
          <p class="font-semibold">Anúncio pai com variações: todas as variações também serão excluídas.</p>
          <ul class="space-y-0.5">
            <li v-for="v in parentVariations" :key="v.item_id">
              {{ v.item_id }} + {{ v.others.length }} variação(ões): <span class="text-ink-2">{{ v.others.join(', ') }}</span>
            </li>
          </ul>
        </div>
        <div v-if="linkedCatalogs.length" class="space-y-1 rounded-card border border-danger bg-danger-soft p-3 text-ink" data-test="aviso-catalogo">
          <p class="font-semibold">
            {{ linkedCatalogs.length === 1 ? 'Este anúncio é sincronizado' : 'Estes anúncios são sincronizados' }} com anúncio de catálogo.
            O anúncio de catálogo também será excluído:
          </p>
          <ul class="space-y-0.5">
            <li v-for="l in linkedCatalogs" :key="l.item_id">
              {{ l.item_id }} → catálogo <span class="font-semibold">{{ l.catalogs.join(', ') }}</span>
            </li>
          </ul>
        </div>
        <p class="rounded-card border border-danger bg-danger-soft p-3 text-ink">
          {{ deleteCount }} anúncio(s) serão finalizados e excluídos no Mercado Livre agora. Não tem volta: anúncio excluído não pode ser
          reativado, só publicado de novo como anúncio novo (sem as vendas e avaliações).
        </p>
        <footer class="flex justify-end gap-2">
          <button type="button" class="btn-secondary" :disabled="deleting" data-test="exclusao-nao" @click="confirmingDelete = false">Não</button>
          <button type="button" class="btn-danger-solid" :disabled="deleting" data-test="exclusao-sim" @click="deleteSelected">{{ deleting ? 'Excluindo…' : 'Sim' }}</button>
        </footer>
      </div>
    </div>

    <!-- Resultado quando o ML recusou algum -->
    <div v-if="deleteResults" class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" data-test="resultado-exclusao" @click.self="deleteResults = null">
      <div class="card w-full max-w-lg space-y-3 p-5 text-[13px]">
        <p class="text-[17px] font-semibold text-ink">Exclusão: {{ deleteResults.filter((r) => r.ok).length }} de {{ deleteResults.length }} anúncio(s)</p>
        <ul class="max-h-72 space-y-2 overflow-y-auto">
          <li v-for="r in deleteResults" :key="r.item_id" class="rounded-card border p-2" :class="r.ok ? 'border-line' : 'border-danger bg-danger-soft'">
            <span class="font-semibold" :class="r.ok ? 'text-success' : 'text-danger'">{{ r.ok ? 'Excluído' : 'Não excluído' }}</span>
            <span class="text-ink-3"> · {{ r.item_id }}</span>
            <span v-if="r.catalog_of" class="text-ink-3"> (catálogo sincronizado a {{ r.catalog_of }})</span>
            <span v-if="!r.ok" class="block text-ink-2">{{ r.message }}</span>
          </li>
        </ul>
        <div class="flex justify-end"><button type="button" class="btn-secondary" @click="deleteResults = null">Fechar</button></div>
      </div>
    </div>

    <ItemsBulkEdit v-if="editingIds" :item-ids="editingIds" @close="editingIds = null" @changed="table.refreshNow" />
    <ReplicateDialog v-if="replicating" :item-ids="replicating" @close="replicating = null" />
    <FullPlanPanel v-if="fullPlanIds" :item-ids="fullPlanIds" @close="fullPlanIds = null" />
  </div>
</template>
