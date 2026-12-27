import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import SalesSummary from './SalesSummary.vue'
import type { SalesSummary as Summary } from '../../types/sales'

function summary(over: Partial<Summary> = {}): Summary {
  return {
    orders: 3, units: 4, cancelled: 0, revenue: 1000, ticket: 333.33, fee: 120, shipping_cost: 50, coupon_cost: 0, coupon_discount: 0,
    coupon_orders: 0, tax: 100, fixed_expenses: 30, cost: 400, net_profit: 300, net_profit_pct: 30, ads_cost: 60, ads_cost_sales: 50,
    ads_unsold: 10, net_profit_after_ads: 240, net_profit_after_ads_pct: 24, contribution_margin: 270, contribution_margin_pct: 27,
    fee_rebate: 19.23, fee_rebate_orders: 2, orders_without_rebate: 1, orders_ads_pending: 0, orders_without_cost: 0,
    ...over
  } as Summary
}

const card = (w: ReturnType<typeof mount>, key: string) => w.get(`[data-test="kpi-${key}"]`)

describe('SalesSummary', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('Ganhos com Rebate, Margem de Contribuição (% com R$ e fórmula) e Lucro pós Ads (Lucro Líquido) em verde', () => {
    const w = mount(SalesSummary, { props: { summary: summary(), daily: [] } })

    expect(card(w, 'rebate').text()).toContain('Ganhos com Rebate')
    expect(card(w, 'rebate').text()).toContain('19,23')
    expect(card(w, 'rebate').text()).toContain('Desconto na tarifa do ML em 2 vendas · 1 ainda sem leitura')

    const margin = card(w, 'margin')
    expect(margin.text()).toContain('Margem de Contribuição')
    expect(margin.text()).toContain('27')
    expect(margin.text()).toContain('270,00')
    expect(margin.text()).toContain('(Receita − custo dos produtos − tarifas − frete − cupom − imposto − Ads) ÷ Receita')
    expect(margin.find('.text-success').exists()).toBe(true)

    const after = card(w, 'after_ads')
    expect(after.text()).toContain('Lucro pós Ads (Lucro Líquido)')
    expect(after.find('.text-success').exists()).toBe(true)
  })

  it('negativo em vermelho e zerado na cor padrão', () => {
    const neg = mount(SalesSummary, { props: { summary: summary({ net_profit_after_ads: -5, contribution_margin: -1, contribution_margin_pct: -0.1 }), daily: [] } })
    expect(card(neg, 'after_ads').find('.text-danger').exists()).toBe(true)
    expect(card(neg, 'margin').find('.text-danger').exists()).toBe(true)

    const zero = mount(SalesSummary, { props: { summary: summary({ net_profit_after_ads: 0, contribution_margin: 0, contribution_margin_pct: 0 }), daily: [] } })
    expect(card(zero, 'after_ads').find('.text-success').exists()).toBe(false)
    expect(card(zero, 'after_ads').find('.text-danger').exists()).toBe(false)
    expect(card(zero, 'after_ads').find('.text-ink').exists()).toBe(true)
  })
})
