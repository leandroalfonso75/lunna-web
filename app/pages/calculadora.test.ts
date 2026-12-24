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
function quoteOne(type: string, price: number, loss = false, profit = 18.85) {
  return {
      key: 'mercado_livre', label: 'Mercado Livre', account_id: 'acc', nickname: 'LOJA_A', listing_type: type, listing_label: type === 'gold_pro' ? 'Premium' : 'Clássico',
      rates: { tax: 10, fixed: 5, ads: 5, target: 15, min: 15 }, suggested_price: price - 0.35, suggested_rounded: price, warnings: [],
      result: { price, fee: { amount: price * 0.12, pct: 12, source: 'Mercado Livre · tarifa da categoria (Clássico)' }, shipping: { amount: 20, source: 'Mercado Livre · frete grátis' },
        tax: price * 0.1, fixed_expenses: price * 0.05, cost: 40, profit_before_ads: loss ? -5 : 25.4, margin_before_ads_pct: loss ? -5 : 19.4,
        ads: price * 0.05, profit_after_ads: loss ? -10 : profit, margin_after_ads_pct: loss ? -10 : 14.4, below_min: true, loss }
  }
}

beforeEach(() => {
  vi.useRealTimers()
  setActivePinia(createPinia())
  api.mockReset()
  api.mockImplementation((url: string, opts?: { body?: { channels: { price: string; listing_type: string }[] } }) => {
    if (url === '/api/price_calculator/context') return Promise.resolve(CONTEXT)
    if (url === '/api/price_calculator/quote') {
      const [classic, premium] = opts?.body?.channels ?? []
      return Promise.resolve({ at: '2026-12-17T15:00:00Z', channels: [
        classic?.price === '90' ? { ...quoteOne('gold_special', 90, true), suggested_rounded: 130.9 } : quoteOne('gold_special', 130.9),
        quoteOne('gold_pro', premium?.price ? Number(premium.price) : 140.9, false, 12) ] })
    }
    return Promise.resolve({ results: [] })
  })
})

const wait = () => new Promise((r) => setTimeout(r, 700))

describe('calculadora.vue', () => {
  it('calcula ao informar o custo; o preço trocado pelo usuário recalcula e destaca o prejuízo', async () => {
    const w = mount(Page)
    await flushPromises()
    expect(w.find('[data-test="calc-vazio"]').exists()).toBe(true)
    expect(w.text()).toContain('Shopee')

    await w.get('[data-test="calc-custo"]').setValue('40')
    await wait()
    await flushPromises()
    const body = api.mock.calls.find(([u]) => u === '/api/price_calculator/quote')?.[1]?.body
    // Clássico e Premium lado a lado, cada um com o seu preço
    expect(body).toMatchObject({ cost: '40', channels: [{ account_id: 'acc', listing_type: 'gold_special', shipping: 'auto' }, { account_id: 'acc', listing_type: 'gold_pro', shipping: 'auto' }] })
    // cartão do canal com o selo de texto "ML", sem o logotipo do Mercado Livre (23/12/2026)
    expect(w.find('img[src*="ml-oval"]').exists()).toBe(false)
    expect(w.get('[data-test="calc-canal-selo"]').text()).toBe('ML')
    const classic = w.get('[data-test="calc-coluna-gold_special"]')
    const premium = w.get('[data-test="calc-coluna-gold_pro"]')
    expect(classic.get('[data-test="calc-sugerido"]').text()).toContain('130,90')
    expect(premium.get('[data-test="calc-sugerido"]').text()).toContain('140,90')
    expect(classic.get('[data-test="calc-lucro-pos"]').text()).toContain('18,85')
    expect(classic.find('[data-test="calc-melhor"]').exists()).toBe(true) // mais lucro pós Ads
    expect(premium.find('[data-test="calc-melhor"]').exists()).toBe(false)
    expect(classic.get('[data-test="calc-alerta"]').text()).toContain('Abaixo da margem mínima')

    await classic.get('[data-test="calc-preco"]').setValue('90')
    await wait()
    await flushPromises()
    expect(w.get('[data-test="calc-coluna-gold_special"] [data-test="calc-alerta"]').text()).toBe('Prejuízo neste preço.')
    expect(w.find('[data-test="calc-coluna-gold_pro"] [data-test="calc-melhor"]').exists()).toBe(true)
  })
})
