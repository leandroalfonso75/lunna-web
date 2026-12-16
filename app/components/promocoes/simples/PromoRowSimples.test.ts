import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import PromoRowSimples from './PromoRowSimples.vue'
import { simpleState } from '../../../lib/promotionStatus'
import type { PromotionItemRow } from '../../../types/promotions'

/** Linha enxuta da regra nova (09/12/2026): uma situação só, com a frase do que o Lunna vai fazer. */
function makeRow(over: Partial<PromotionItemRow> = {}): PromotionItemRow {
  const offer = { promotion_id: 'P1', type: 'DEAL', label: 'Evento do ML', name: '12.12', status: 'candidate', price: 39.04, margin_pct: 25, profit: 9.76, profit_before_ads: 11, margin_before_ads_pct: 28, meli_amount: 0, valid: true, reason: null, start_date: null, finish_date: null, action: 'aderir' as const }
  return {
    item_id: 'MLB1', title: 'Stick teste', sku: 'SKU1', thumbnail: null, permalink: null, listing_type: 'gold_special', logistic_type: null, stock: 5,
    catalog: null, synced_with_catalog: false, sold_total: 10, sold_30d: 2, catalog_info: null, full_price: 49.9, cost: 20,
    base: null, ads: { spend: 0, units: 0, unit: 0, days: 15 }, current: { ...offer, name: 'Desconto próprio', type: 'PRICE_DISCOUNT', price: 44, margin_pct: 32, profit: 14, action: 'manter' }, best: offer, gain: -4.2, offers_count: 2,
    settings: { limit_mode: 'margin', min_margin_pct: 25, max_margin_pct: 30, min_price: null, max_price: null, apply_to_sku: false, apply_to_variations: false, rules_note: null, automation_enabled: true, effective_min_pct: 25, effective_max_pct: 30 },
    status: { key: 'acima_maxima', label: 'Acima da máxima', tone: 'warn' }, review: null, manual: false, notes: null, review_dismissed: false,
    ...over
  } as PromotionItemRow
}

describe('PromoRowSimples', () => {
  it('fora dos limites com oferta melhor: "Muda na próxima rodada" e para onde vai', async () => {
    const w = mount(PromoRowSimples, { props: { row: makeRow(), selected: false } })
    expect(w.get('[data-test="situacao-simples"]').text()).toBe('Muda na próxima rodada')
    expect(w.text()).toContain('vai para 12.12 a R$')
    await w.trigger('click')
    expect(w.emitted('toggle')).toHaveLength(1)
  })

  it('limite com data aparece na linha e no selo', () => {
    const row = makeRow({ settings: { ...makeRow().settings, temp_limit: { mode: 'margin', min_margin_pct: 5, max_margin_pct: null, min_price: null, max_price: null, until: '2026-12-20', active: true } } })
    const w = mount(PromoRowSimples, { props: { row, selected: false } })
    expect(w.text()).toContain('Limite com data')
    expect(w.text()).toContain('até 20/12')
  })

  it('situações da regra nova: preço cheio, programado, sem custo e precisa de você', () => {
    expect(simpleState(makeRow({ status: { key: 'preco_cheio', label: 'Fica no preço cheio', tone: 'ok' } }))).toBe('full_price')
    expect(simpleState(makeRow({ status: { key: 'programado', label: 'Programado', tone: 'ok' } }))).toBe('scheduled')
    expect(simpleState(makeRow({ status: { key: 'sem_custo', label: 'Sem custo', tone: 'neutral' } }))).toBe('no_cost')
    expect(simpleState(makeRow({ status: { key: 'para_revisar', label: 'Para revisar', tone: 'bad' } }))).toBe('needs_you')
    expect(simpleState(makeRow({ status: { key: 'minima_inalcancavel', label: 'Mínima inalcançável', tone: 'warn' }, unreachable: { min_pct: 25, full_price_margin: -3, closest: null, loss: true } }))).toBe('needs_you')
    expect(simpleState(makeRow({ status: { key: 'ok', label: 'Na melhor', tone: 'ok' }, best: null }))).toBe('ok')
  })

  it('Precisa de você vem da API (needs): sem custo mostra "Resolvido, aplicar promoção"; prejuízo mostra "Ciente"', async () => {
    const noCost = mount(PromoRowSimples, { props: { row: makeRow({ status: { key: 'sem_custo', label: 'Sem custo', tone: 'neutral' }, needs: ['sem_custo'] }), selected: false, isAdmin: true } })
    await noCost.get('[data-test="resolvido-aplicar"]').trigger('click')
    expect(noCost.emitted('resolve')).toHaveLength(1)
    const loss = mount(PromoRowSimples, { props: { row: makeRow({ status: { key: 'minima_inalcancavel', label: 'x', tone: 'warn' }, needs: ['prejuizo'] }), selected: false, isAdmin: true } })
    expect(loss.get('[data-test="situacao-simples"]').text()).toBe('Precisa de você')
    await loss.get('[data-test="ciente"]').trigger('click')
    expect(loss.emitted('dismiss')).toHaveLength(1)
    expect(simpleState(makeRow({ status: { key: 'ok', label: 'ok', tone: 'ok' }, best: null, needs: ['catalogo'] }))).toBe('needs_you')
  })

  it('guia Sem promoção: mostra o motivo e as ações que cabem (melhor oferta, mesmo assim, ciente)', async () => {
    const np = { code: 'proxima_rodada' as const, text: 'Cabe 12.12 a R$ 39,04 (margem 25,0%); a rotina aplica na próxima rodada.', offers: 2, reasons: [], blocked: null }
    const withBest = mount(PromoRowSimples, { props: { row: makeRow({ current: null, status: { key: 'sem_promocao', label: 'Sem promoção', tone: 'warn' }, no_promo: np }), selected: false, isAdmin: true, noPromo: true } })
    expect(withBest.get('[data-test="motivo-sem-promocao"]').text()).toContain('a rotina aplica na próxima rodada')
    expect(withBest.find('[data-test="aplicar-mesmo-assim"]').exists()).toBe(false)
    await withBest.get('[data-test="aplicar-melhor"]').trigger('click')
    await withBest.get('[data-test="ciente"]').trigger('click')
    expect(withBest.emitted('best')).toHaveLength(1)
    expect(withBest.emitted('dismiss')).toHaveLength(1)
    expect(withBest.emitted('toggle')).toBeUndefined()

    const blocked = { promotion_id: null, type: 'PRICE_DISCOUNT', label: 'Desconto próprio', name: null, price: 45, margin_pct: 7.5, reason: 'abaixo da margem mínima', shortfall: 'margem 7.5%, mínima 9.0%: faltam 1.5 p.p.' }
    const forced = mount(PromoRowSimples, { props: { row: makeRow({ current: null, best: null, status: { key: 'preco_cheio', label: 'Fica no preço cheio', tone: 'ok' }, no_promo: { ...np, code: 'limites', text: 'Nenhuma oferta cabe nos seus limites; fica no preço cheio.', blocked } }), selected: false, isAdmin: true, noPromo: true } })
    expect(forced.find('[data-test="aplicar-melhor"]').exists()).toBe(false)
    expect(forced.get('[data-test="oferta-mesmo-assim"]').text()).toContain('faltam 1.5 p.p.')
    await forced.get('[data-test="aplicar-mesmo-assim"]').trigger('click')
    expect(forced.emitted('force')).toHaveLength(1)

    // fora da guia, a linha segue como antes (sem as ações novas)
    const outside = mount(PromoRowSimples, { props: { row: makeRow({ current: null, status: { key: 'sem_promocao', label: 'Sem promoção', tone: 'warn' }, no_promo: np }), selected: false, isAdmin: true } })
    expect(outside.find('[data-test="aplicar-melhor"]').exists()).toBe(false)
  })
})
