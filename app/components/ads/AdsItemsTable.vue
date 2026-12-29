<script setup lang="ts">
import { ChevronDownIcon, ChevronRightIcon, ChevronUpIcon, MagnifyingGlassIcon } from '@heroicons/vue/24/outline'
import { computed, ref, watch } from 'vue'
import { brl, int, num, pct } from '../../lib/format'
import type { AdsCampaign, AdsItem, AdsItemRow, AdsItemsFilters, AdsItemsResponse } from '../../types/ads'

const props = defineProps<{
  response: AdsItemsResponse | null
  loading: boolean
  filters: AdsItemsFilters
  campaigns: AdsCampaign[]
}>()

const emit = defineEmits<{
  (e: 'change', patch: Partial<AdsItemsFilters>, debounced?: boolean): void
  (e: 'sort', column: string): void
  (e: 'page', page: number): void
}>()

// Vendas atribuídas x vendas reais (27/11/2026): o ML credita ao anúncio patrocinado vendas que podem ser de outro
// anúncio da mesma família, pedidos cancelados e compras indiretas de outros produtos; "Vendas reais" é o que o
// anúncio vendeu de fato no período (mesmo critério de Vendas) e o custo por venda real usa essa base.
const ATTRIBUTED_HINT = 'Vendas que o Mercado Livre credita ao anúncio patrocinado (diretas + indiretas). Podem incluir vendas de outros anúncios da mesma família (ex.: a outra voltagem), pedidos cancelados e compras indiretas de outros produtos depois do clique.'
const REAL_HINT = 'Unidades realmente vendidas deste anúncio no período (pedidos não cancelados), o mesmo número da seção Vendas.'
const COLUMNS = [
  { key: 'title', label: 'Anúncio', sort: 'title', width: 'w-[14%] max-xl:w-[20%]', align: 'left' },
  // coluna própria (pedido do usuário em 29/12/2026); antes o nome ficava só embaixo do título
  { key: 'campaign', label: 'Campanha', sort: 'campaign', width: 'w-[10%]', align: 'left', title: 'Campanha de Ads em que o anúncio está. No Mercado Livre o anúncio pai entra inteiro numa campanha, com todas as variações.' },
  { key: 'cost', label: 'Investimento', sort: 'cost', width: 'w-[8%]', align: 'right' },
  // como na lista de campanhas (pedido do usuário em 04/11/2026)
  { key: 'units', label: 'Vendas atribuídas (ML)', sort: 'units', width: 'w-[8%]', align: 'right', title: ATTRIBUTED_HINT },
  { key: 'real_units', label: 'Vendas reais', sort: 'real_units', width: 'w-[7%]', align: 'right', title: REAL_HINT },
  { key: 'cost_per_real_sale', label: 'Ads por venda real', sort: 'cost_per_real_sale', width: 'w-[7%]', align: 'right', title: 'Investimento ÷ vendas reais do anúncio no período (o mesmo rateio do Custo Ads da seção Vendas).' },
  { key: 'total_amount', label: 'Vendas por Ads', sort: 'total_amount', width: 'w-[7%]', align: 'right', title: 'Valor das vendas atribuídas pelo Mercado Livre (base do ACOS e do ROAS).' },
  { key: 'organic_units', label: 'Qtde Vendas s/Ads', sort: 'organic_units', width: 'w-[7%]', align: 'right', title: 'Unidades vendidas sem passar pelo Ads (orgânicas), segundo o Mercado Livre' },
  { key: 'acos', label: 'ACOS', sort: 'acos', width: 'w-[6%]', align: 'right' },
  { key: 'roas', label: 'ROAS', sort: 'roas', width: 'w-[6%]', align: 'right' },
  { key: 'clicks', label: 'Cliques', sort: 'clicks', width: 'w-[6%]', align: 'right', hide: true },
  { key: 'prints', label: 'Impressões', sort: 'prints', width: 'w-[6%]', align: 'right', hide: true },
  { key: 'flag', label: 'Situação', width: 'w-[8%]', align: 'left' }
]

const FLAGS: { value: AdsItemsFilters['flag']; label: string; key?: string }[] = [
  { value: '', label: 'Todos' },
  { value: 'sem_venda', label: 'Gastaram e não venderam', key: 'sem_venda' },
  { value: 'acos_alto', label: 'ACOS acima da meta', key: 'acos_alto' },
  { value: 'bom', label: 'Dentro da meta', key: 'bom' }
]

const STATUSES: { value: AdsItemsFilters['status']; label: string }[] = [
  { value: '', label: 'Todos' }, { value: 'active', label: 'Ativos' }, { value: 'paused', label: 'Pausados' }
]

const pages = computed(() => (props.response ? Math.max(1, Math.ceil(props.response.total / props.response.per_page)) : 1))
const hasFilters = computed(() => !!(props.filters.campaignId || props.filters.status || props.filters.flag || props.filters.q))

function tone(t: string): string {
  return { ok: 'pill-success', warn: 'pill-warning', bad: 'pill-danger', neutral: 'pill-neutral' }[t] ?? 'pill-neutral'
}

// Anúncio pai (27/12/2026): no ML a campanha leva o anúncio pai inteiro, com todas as variações. A API manda uma linha
// por pai com as métricas somadas; aqui só se abre/fecha a lista de variações. Na busca, o pai já vem aberto nas
// variações encontradas (matched_item_ids).
const opened = ref<Record<string, boolean>>({})
watch(() => props.response, () => { opened.value = {} })

function isOpen(row: AdsItemRow): boolean {
  return opened.value[row.key] ?? !!row.matched_item_ids?.length
}
function toggle(row: AdsItemRow) {
  opened.value = { ...opened.value, [row.key]: !isOpen(row) }
}

type Line = { row: AdsItemRow | AdsItem; key: string; child: boolean; parent?: AdsItemRow }
const lines = computed<Line[]>(() => (props.response?.items ?? []).flatMap((row) => {
  const own: Line = { row, key: row.key ?? row.item_id ?? '', child: false }
  if (!row.group || !isOpen(row)) return [own]
  return [own, ...row.variations.map((v) => ({ row: v, key: `${row.key}/${v.item_id}`, child: true, parent: row }))]
}))

function isGroup(line: Line): line is Line & { row: AdsItemRow } {
  return !line.child && 'group' in line.row && line.row.group
}
function matched(line: Line): boolean {
  return !!line.child && !!line.parent?.matched_item_ids?.includes(line.row.item_id ?? '')
}
function priceText(row: AdsItemRow | AdsItem): string {
  const max = 'price_max' in row ? row.price_max : null
  return max && row.price !== null && max !== row.price ? `${brl(row.price)} a ${brl(max)}` : brl(row.price)
}

function otherTitle(row: AdsItemRow | AdsItem): string {
  const others = 'other_campaigns' in row ? row.other_campaigns ?? [] : []
  return `Outro anúncio do mesmo produto (ex.: o de catálogo) está em: ${others.map((c) => c.status_label ? `${c.name} (${c.status_label})` : c.name).join(', ')}`
}

function flagCount(key?: string): string {
  if (!key || !props.response) return ''
  const n = props.response.flags[key]
  return n !== undefined ? ` (${int(n)})` : ''
}
</script>

<template>
  <div class="space-y-3">
    <div class="flex flex-wrap items-center gap-3">
      <div class="relative min-w-[16rem] flex-1 sm:max-w-md">
        <MagnifyingGlassIcon class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input
          :value="filters.q"
          type="search"
          class="input h-10 w-full pl-9"
          placeholder="Buscar por título, código (MLB) ou SKU"
          aria-label="Buscar anúncios"
          @input="emit('change', { q: ($event.target as HTMLInputElement).value }, true)"
        />
      </div>
      <select :value="filters.campaignId" class="input h-10 w-auto max-w-[16rem]" aria-label="Campanha" @change="emit('change', { campaignId: ($event.target as HTMLSelectElement).value })">
        <option value="">Todas as campanhas</option>
        <option v-for="c in campaigns" :key="c.id" :value="String(c.id)">{{ c.name }}</option>
      </select>
    </div>

    <div class="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
      <div class="flex flex-wrap gap-1" role="group" aria-label="Situação do anúncio">
        <button
          v-for="t in STATUSES"
          :key="t.label"
          type="button"
          class="rounded-md px-2.5 py-1"
          :class="filters.status === t.value ? 'bg-primary-soft font-semibold text-primary' : 'text-ink-2 hover:bg-surface-2'"
          @click="emit('change', { status: t.value })"
        >{{ t.label }}</button>
      </div>
      <div class="flex flex-wrap gap-1" role="group" aria-label="Desempenho">
        <button
          v-for="t in FLAGS"
          :key="t.label"
          type="button"
          class="rounded-md px-2.5 py-1"
          :class="filters.flag === t.value ? 'bg-primary-soft font-semibold text-primary' : 'text-ink-2 hover:bg-surface-2'"
          @click="emit('change', { flag: t.value })"
        >{{ t.label }}{{ flagCount(t.key) }}</button>
      </div>
      <button v-if="hasFilters" type="button" class="btn-link" @click="emit('change', { campaignId: '', status: '', flag: '', q: '' })">Limpar filtros</button>
    </div>

    <p class="text-[12px] text-ink-3" data-test="ads-dica-atribuidas">
      <strong class="font-semibold text-ink-2">Vendas atribuídas (ML)</strong> são as que o Mercado Livre credita ao anúncio patrocinado e podem incluir outros anúncios da mesma família, pedidos cancelados e compras indiretas de outros produtos.
      <strong class="font-semibold text-ink-2">Vendas reais</strong> e <strong class="font-semibold text-ink-2">Ads por venda real</strong> usam só o que o anúncio vendeu de fato, como na seção Vendas.
      As variações do mesmo anúncio pai ficam numa linha só, com os números somados (no Mercado Livre a campanha leva o anúncio pai inteiro); clique na seta para ver cada variação.
      <template v-if="response?.daily">O investimento é a soma dos dias do período, o mesmo usado em Vendas.</template>
    </p>
    <div class="card overflow-hidden">
      <table class="w-full table-fixed border-collapse text-[12px]" style="--mt: 1250px">
        <thead>
          <tr class="border-b border-line">
            <th
              v-for="c in COLUMNS"
              :key="c.key"
              scope="col"
              class="px-2 py-2 font-semibold text-ink-2"
              :class="[c.width, c.align === 'right' ? 'text-right' : 'text-left', c.hide ? 'max-xl:hidden' : '']"
              :title="c.title"
              :aria-sort="c.sort && response?.sort === c.sort ? (response?.dir === 'asc' ? 'ascending' : 'descending') : undefined"
            >
              <button v-if="c.sort" type="button" class="inline-flex items-center gap-1 hover:text-ink" :class="response?.sort === c.sort ? 'text-ink' : ''" @click="emit('sort', c.sort)">
                {{ c.label }}
                <ChevronUpIcon v-if="response?.sort === c.sort && response?.dir === 'asc'" class="h-3.5 w-3.5" aria-hidden="true" />
                <ChevronDownIcon v-else-if="response?.sort === c.sort && response?.dir === 'desc'" class="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span v-else>{{ c.label }}</span>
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
          <tr
            v-for="line in lines"
            :key="line.key"
            class="border-b border-line"
            :class="[line.child ? 'bg-surface-2/60' : 'hover:bg-surface-2', matched(line) ? 'bg-primary-soft' : '']"
            :data-test="line.child ? 'ad-variation-row' : isGroup(line) ? 'ad-parent-row' : 'ad-row'"
          >
            <td class="px-2 py-2 align-top">
              <div class="flex items-start gap-2" :class="line.child ? 'pl-7' : ''">
                <button
                  v-if="isGroup(line)"
                  type="button"
                  class="mt-3 shrink-0 rounded p-0.5 text-ink-2 hover:bg-surface-2 hover:text-ink"
                  :aria-expanded="isOpen(line.row)"
                  :aria-label="isOpen(line.row) ? 'Fechar as variações' : 'Ver as variações'"
                  data-test="ad-parent-toggle"
                  @click="toggle(line.row)"
                >
                  <ChevronDownIcon v-if="isOpen(line.row)" class="h-4 w-4" aria-hidden="true" />
                  <ChevronRightIcon v-else class="h-4 w-4" aria-hidden="true" />
                </button>
                <img v-if="line.row.thumbnail" :src="line.row.thumbnail" alt="" class="shrink-0 rounded object-cover" :class="line.child ? 'h-9 w-9' : 'h-12 w-12'" loading="lazy" />
                <div class="min-w-0">
                  <a :href="line.row.permalink ?? '#'" target="_blank" rel="noopener" class="block truncate text-[13px] font-medium text-ink hover:underline" :title="line.row.title ?? ''">{{ line.row.title }}</a>
                  <p v-if="isGroup(line)" class="truncate text-[12px] text-ink-3">
                    <button type="button" class="font-semibold text-primary hover:underline" data-test="ad-parent-count" @click="toggle(line.row)">{{ int(line.row.variations_count) }} variações</button>
                    · {{ priceText(line.row) }}
                    <span v-if="line.row.status !== 'active'" class="ml-1 pill-warning">{{ line.row.status_label }}</span>
                  </p>
                  <p v-else class="truncate text-[12px] text-ink-3" :title="line.row.skus?.join(', ')">
                    {{ line.row.item_id }}<template v-if="line.row.skus?.length"> · SKU {{ line.row.skus.join(', ') }}</template> · {{ priceText(line.row) }}                    <span v-if="line.row.status !== 'active'" class="ml-1 pill-warning">{{ line.row.status_label }}</span>
                  </p>
                </div>
              </div>
            </td>
            <td class="px-2 py-2 align-top" data-test="item-campanha">
              <template v-if="!line.child">
                <p class="truncate text-[12px] text-ink" :title="line.row.campaign.name">{{ line.row.campaign.name }}</p>
                <span v-if="line.row.campaign.status && line.row.campaign.status !== 'active'" class="pill-warning">{{ line.row.campaign.status_label ?? line.row.campaign.status }}</span>
                <p v-if="'other_campaigns' in line.row && line.row.other_campaigns?.length" class="mt-0.5 text-[11px] font-semibold text-warning" :title="otherTitle(line.row)" data-test="item-outras-campanhas">
                  Também em: {{ line.row.other_campaigns.map((c) => c.name).join(', ') }}
                </p>
              </template>
              <span v-else class="text-[11px] text-ink-3">na mesma campanha</span>
            </td>
            <td class="px-2 py-2 text-right align-top" data-numeric>{{ brl(line.row.metrics.cost) }}</td>
            <td class="px-2 py-2 text-right align-top" data-numeric data-test="item-qtde-com-ads">{{ int(line.row.metrics.units) }}</td>
            <td class="px-2 py-2 text-right align-top" data-numeric data-test="item-vendas-reais">{{ int(line.row.metrics.real_units ?? 0) }}</td>
            <td class="px-2 py-2 text-right align-top" data-numeric data-test="item-ads-por-venda-real">{{ line.row.metrics.cost_per_real_sale === null || line.row.metrics.cost_per_real_sale === undefined ? '—' : brl(line.row.metrics.cost_per_real_sale) }}</td>
            <td class="px-2 py-2 text-right align-top" data-numeric>{{ brl(line.row.metrics.total_amount) }}</td>
            <td class="px-2 py-2 text-right align-top" data-numeric data-test="item-qtde-sem-ads">{{ int(line.row.metrics.organic_units) }}</td>
            <td class="px-2 py-2 text-right align-top" data-numeric data-test="item-acos">
              <span :class="line.row.flag?.tone === 'ok' ? 'font-semibold text-success' : line.row.flag?.tone === 'bad' ? 'font-semibold text-danger' : line.row.flag?.tone === 'warn' ? 'font-semibold text-warning' : ''">{{ pct(line.row.metrics.acos) }}</span>
            </td>
            <td class="px-2 py-2 text-right align-top" data-numeric>{{ line.row.metrics.roas === null ? '—' : `${num(line.row.metrics.roas, 2)}x` }}</td>
            <td class="px-2 py-2 text-right align-top max-xl:hidden" data-numeric>{{ int(line.row.metrics.clicks) }}</td>
            <td class="px-2 py-2 text-right align-top max-xl:hidden" data-numeric>{{ int(line.row.metrics.prints) }}</td>
            <td class="px-2 py-2 align-top"><span v-if="line.row.flag" :class="tone(line.row.flag.tone)">{{ line.row.flag.label }}</span><span v-else class="text-ink-3">—</span></td>
          </tr>
        </tbody>
      </table>

      <div v-if="response && response.total > 0" class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-2 text-[12px] text-ink-2">
        <span>
          <template v-if="response.ads_total !== undefined && response.ads_total !== response.total">{{ int(response.total) }} linhas ({{ int(response.ads_total) }} anúncios, variações agrupadas pelo anúncio pai)</template>
          <template v-else>{{ int(response.total) }} anúncios</template> · página {{ response.page }} de {{ pages }} ·
          total filtrado: investimento {{ brl(response.totals.cost) }}, vendas {{ brl(response.totals.total_amount) }}, ACOS {{ pct(response.totals.acos) }}<template v-if="response.totals.real_units !== undefined">, vendas reais {{ int(response.totals.real_units) }}</template>
        </span>
        <div class="flex gap-2">
          <button type="button" class="btn-link" :disabled="response.page <= 1" @click="emit('page', response.page - 1)">Anterior</button>
          <button type="button" class="btn-link" :disabled="response.page >= pages" @click="emit('page', response.page + 1)">Próxima</button>
        </div>
      </div>
    </div>
  </div>
</template>
