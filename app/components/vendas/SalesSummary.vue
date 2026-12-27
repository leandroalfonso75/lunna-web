<script setup lang="ts">
import { useErpName } from '../../composables/useErpName'
import { BanknotesIcon, CalculatorIcon, ChartPieIcon, CubeIcon, CurrencyDollarIcon, GiftIcon, MegaphoneIcon, ReceiptPercentIcon, ShoppingBagIcon, TruckIcon } from '@heroicons/vue/24/outline'
import { computed } from 'vue'
import BarChart from '../dashboard/BarChart.vue'
import KpiTile from '../dashboard/KpiTile.vue'
import { useLayoutPref } from '../../composables/useLayoutPref'
import { brl, int, pct } from '../../lib/format'
import type { SalesDay, SalesSummary } from '../../types/sales'

const props = defineProps<{ summary: SalesSummary; daily: SalesDay[] }>()
/** Layout novo (27/11/2026): os mesmos cartões com ícone e número grande, e o gráfico diário com dica por barra. */
const layoutPref = useLayoutPref()
const { name: erp } = useErpName()
const isNew = computed(() => layoutPref.pref.value === 'novo')
const ICONS: Record<string, unknown> = { orders: ShoppingBagIcon, revenue: BanknotesIcon, profit: CurrencyDollarIcon, fees: TruckIcon, tax: ReceiptPercentIcon, cost: CubeIcon, ads: MegaphoneIcon, after_ads: CalculatorIcon, rebate: GiftIcon, margin: ChartPieIcon }

/** Verde quando positivo, vermelho quando negativo e cor padrão quando zerado (pedido do dono, 27/12/2026). */
function signTone(value: number | null | undefined): string | undefined {
  if (!value) return undefined
  return value > 0 ? 'text-success' : 'text-danger'
}

const MARGIN_FORMULA = '(Receita − custo dos produtos − tarifas − frete − cupom − imposto − Ads) ÷ Receita'

const rebateHint = computed(() => {
  const s = props.summary
  const base = s.fee_rebate_orders ? `Desconto na tarifa do ML em ${int(s.fee_rebate_orders)} ${s.fee_rebate_orders === 1 ? 'venda' : 'vendas'}` : 'Desconto na tarifa do ML'
  return s.orders_without_rebate ? `${base} · ${int(s.orders_without_rebate)} ainda sem leitura` : base
})

const adsHint = computed(() => {
  const s = props.summary
  const split = s.ads_unsold === null
    ? 'Rateado nas vendas filtradas'
    : `${brl(s.ads_cost_sales)} nas vendas · ${brl(s.ads_unsold)} Ads sem venda`
  return s.orders_ads_pending ? `${split} · ${int(s.orders_ads_pending)} pendentes` : split
})

interface Card { key: string; label: string; value: string; hint?: string | null; sub?: string | null; note?: string | null; tone?: string }

const cards = computed<Card[]>(() => [
  { key: 'orders', label: 'Vendas', value: int(props.summary.orders), hint: props.summary.cancelled ? `${int(props.summary.cancelled)} canceladas (fora dos totais)` : `${int(props.summary.units)} unidades` },
  { key: 'revenue', label: 'Faturamento', value: brl(props.summary.revenue), hint: `Ticket médio ${brl(props.summary.ticket)}` },
  { key: 'profit', label: 'Lucro antes Ads', value: brl(props.summary.net_profit), hint: props.summary.net_profit_pct === null ? 'Sem custo nos itens' : `${pct(props.summary.net_profit_pct)} do faturamento`, tone: props.summary.net_profit < 0 ? 'text-danger' : 'text-success' },
  props.summary.coupon_cost
    ? { key: 'fees', label: 'Tarifas, frete e cupom', value: brl(props.summary.fee + props.summary.shipping_cost + props.summary.coupon_cost), hint: `Tarifa ${brl(props.summary.fee)} · frete ${brl(props.summary.shipping_cost)} · cupom ${brl(props.summary.coupon_cost)} (${int(props.summary.coupon_orders)} vendas, desconto ${brl(props.summary.coupon_discount)})` }
    : { key: 'fees', label: 'Tarifas + frete', value: brl(props.summary.fee + props.summary.shipping_cost), hint: `Tarifa ${brl(props.summary.fee)} · frete ${brl(props.summary.shipping_cost)}` },
  { key: 'rebate', label: 'Ganhos com Rebate', value: brl(props.summary.fee_rebate ?? 0), hint: rebateHint.value },
  { key: 'tax', label: 'Imposto + despesas', value: brl(props.summary.tax + props.summary.fixed_expenses), hint: `Imposto ${brl(props.summary.tax)} · fixas ${brl(props.summary.fixed_expenses)}` },
  { key: 'cost', label: 'Custo dos produtos', value: brl(props.summary.cost), hint: `Do ${erp.value} (PEPS) pelo SKU` },
  { key: 'ads', label: 'Custo com Ads', value: brl(props.summary.ads_cost), hint: adsHint.value },
  {
    key: 'margin', label: 'Margem de Contribuição',
    value: props.summary.contribution_margin_pct === null || props.summary.contribution_margin_pct === undefined ? '—' : pct(props.summary.contribution_margin_pct),
    sub: brl(props.summary.contribution_margin ?? 0), hint: null, note: MARGIN_FORMULA,
    tone: signTone(props.summary.contribution_margin)
  },
  { key: 'after_ads', label: 'Lucro pós Ads (Lucro Líquido)', value: brl(props.summary.net_profit_after_ads), hint: props.summary.net_profit_after_ads_pct === null ? 'Sem custo nos itens' : `${pct(props.summary.net_profit_after_ads_pct)} do faturamento`, tone: signTone(props.summary.net_profit_after_ads) }
])

const max = computed(() => Math.max(1, ...props.daily.map((d) => d.revenue)))
const labelEvery = computed(() => Math.max(1, Math.ceil(props.daily.length / 12)))

function dayLabel(date: string): string {
  const [, m, d] = date.split('-')
  return `${d}/${m}`
}
</script>

<template>
  <section v-if="isNew" class="nv space-y-4" aria-label="Resumo das vendas">
    <div class="grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-5">
      <KpiTile v-for="card in cards" :key="card.key" :label="card.label" :value="card.value" :hint="card.hint" :sub="card.sub" :note="card.note" :tone="card.tone" :icon="ICONS[card.key] as never" :data-test="`kpi-${card.key}`" />
    </div>
    <p v-if="summary.orders_without_cost" class="rounded-panel border border-warning bg-warning-soft px-4 py-3 text-[14px] text-ink" role="status">
      <strong class="text-warning">{{ int(summary.orders_without_cost) }} {{ summary.orders_without_cost === 1 ? 'venda está' : 'vendas estão' }} sem custo</strong> de algum item no ERP; o lucro dela não entra no total. O custo vem do SKU em Produtos.
    </p>
    <div class="panel p-5">
      <div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p class="panel-title">Faturamento por dia</p>
        <p class="panel-sub">Passe o mouse na barra para ver o dia</p>
      </div>
      <BarChart :labels="daily.map((d) => d.date)" :values="daily.map((d) => d.revenue)" :format="brl" :height="200" caption="Faturamento por dia no período" />
    </div>
  </section>
  <section v-else class="space-y-4" aria-label="Resumo das vendas">
    <div class="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
      <div v-for="card in cards" :key="card.key" class="card p-4" :data-test="`kpi-${card.key}`">
        <p class="text-[12px] font-medium text-ink-2">{{ card.label }}</p>
        <p class="mt-1 text-[20px] font-semibold leading-tight" :class="card.tone ?? 'text-ink'" data-numeric>{{ card.value }}</p>
        <p v-if="card.sub" class="text-[13px] font-semibold" :class="card.tone ?? 'text-ink-2'" data-numeric>{{ card.sub }}</p>
        <p v-if="card.hint" class="mt-1 text-[11px] text-ink-3">{{ card.hint }}</p>
        <p v-if="card.note" class="mt-1 text-[10px] leading-snug text-ink-3">{{ card.note }}</p>
      </div>
    </div>

    <p v-if="summary.orders_without_cost" class="rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-warning" role="status">
      {{ int(summary.orders_without_cost) }} {{ summary.orders_without_cost === 1 ? 'venda está' : 'vendas estão' }} sem custo de algum item no {{ erp }}; o lucro dela não entra no total. O custo vem do SKU em Produtos.
    </p>

    <div class="card p-4">
      <div class="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <p class="text-[13px] font-semibold text-ink">Faturamento por dia</p>
        <p class="text-[11px] text-ink-3">Passe o mouse na barra para ver o dia</p>
      </div>
      <div class="flex h-32 items-end gap-[2px]" role="img" aria-label="Faturamento diário no período">
        <div
          v-for="day in daily"
          :key="day.date"
          class="group relative flex h-full max-w-[4rem] flex-1 items-end"
          :title="`${dayLabel(day.date)}: ${int(day.orders)} vendas · ${brl(day.revenue)} · lucro ${brl(day.net_profit)}`"
        >
          <div class="w-full rounded-t bg-primary opacity-70 group-hover:opacity-100" :style="{ height: `${Math.max(2, (day.revenue / max) * 100)}%` }" />
        </div>
      </div>
      <div class="mt-1 flex gap-[2px] text-[10px] text-ink-3">
        <span v-for="(day, i) in daily" :key="day.date" class="flex-1 overflow-visible whitespace-nowrap">{{ i % labelEvery === 0 ? dayLabel(day.date) : '' }}</span>
      </div>
    </div>
  </section>
</template>
