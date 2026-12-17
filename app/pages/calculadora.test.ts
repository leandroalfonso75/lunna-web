import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

/** Calculadora de Preços (17/12/2026): cards por canal conectado, preço sugerido, preço editável e lucro antes/pós Ads. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))

const Page = (await import('./calculadora.vue')).default

const CONTEXT = {
  channels: [{ key: 'mercado_livre', label: 'Mercado Livre', account_id: 'acc', nickname: 'LOJA_A', tax_pct: 10, fixed_expenses_pct: 5, min_margin_pct: 15, max_margin_pct: null }],
  other_channels: [{ key: 'shopee', label: 'Shopee' }],
  listing_types: [{ value: 'gold_special', label: 'Clássico' }, { value: 'gold_pro', label: 'Premium' }]
}
function quote(price: number, loss = false) {
  return {
    at: '2026-12-17T15:00:00Z',
    channels: [{
      key: 'mercado_livre', label: 'Mercado Livre', account_id: 'acc', nickname: 'LOJA_A', listing_type: 'gold_special', listing_label: 'Clássico',
      rates: { tax: 10, fixed: 5, ads: 5, target: 15, min: 15 }, suggested_price: 130.55, suggested_rounded: 130.9, warnings: [],
      result: { price, fee: { amount: price * 0.12, pct: 12, source: 'Mercado Livre · tarifa da categoria (Clássico)' }, shipping: { amount: 20, source: 'Mercado Livre · frete grátis' },
        tax: price * 0.1, fixed_expenses: price * 0.05, cost: 40, profit_before_ads: loss ? -5 : 25.4, margin_before_ads_pct: loss ? -5 : 19.4,
        ads: price * 0.05, profit_after_ads: loss ? -10 : 18.85, margin_after_ads_pct: loss ? -10 : 14.4, below_min: true, loss }
    }]
  }
}

beforeEach(() => {
  vi.useRealTimers()
  setActivePinia(createPinia())
  api.mockReset()
  api.mockImplementation((url: string, opts?: { body?: { channels: { price: string }[] } }) => {
    if (url === '/api/price_calculator/context') return Promise.resolve(CONTEXT)
    if (url === '/api/price_calculator/quote') return Promise.resolve(opts?.body?.channels[0]?.price === '90' ? quote(90, true) : quote(130.9))
    return Promise.resolve({ results: [] })
  })
})

const wait = () => new Promise((r) => setTimeout(r, 700))

describe('calculadora.vue', () => {
  it('calcula ao informar o custo; o preço trocado pelo usuário recalcula e destaca o prejuízo', async () => {
    const w = mount(Page)
    await flushPromises()
    expect(w.get('[data-test="calc-vazio"]').exists()).toBe(true)
    expect(w.text()).toContain('Shopee')

    await w.get('[data-test="calc-custo"]').setValue('40')
    await wait()
    await flushPromises()
    const body = api.mock.calls.find(([u]) => u === '/api/price_calculator/quote')?.[1]?.body
    expect(body).toMatchObject({ cost: '40', channels: [{ account_id: 'acc', listing_type: 'gold_special', shipping: 'auto' }] })
    expect(w.get('[data-test="calc-sugerido"]').text()).toContain('130,90')
    expect(w.get('[data-test="calc-lucro-pos"]').text()).toContain('18,85')
    expect(w.get('[data-test="calc-alerta"]').text()).toContain('Abaixo da margem mínima')

    await w.get('[data-test="calc-preco"]').setValue('90')
    await wait()
    await flushPromises()
    expect(w.get('[data-test="calc-alerta"]').text()).toBe('Prejuízo neste preço.')
  })
})
