import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AdsWeeklyEvolution from './AdsWeeklyEvolution.vue'
import type { AdsWeekly, AdsWeeklyCell, AdsWeeklyRow } from '../../types/ads'

/** Evolução semanal da campanha (27/12/2026): 4 semanas de 7 dias + total de 28 dias, com os números prontos da API. */
function cell(cost: number, over: Partial<AdsWeeklyCell> = {}): AdsWeeklyCell {
  return { cost, total_amount: cost * 20, units: 1, revenue: cost * 30, acos: 5, roas: 20, tacos: 3.33, trend: null, ...over }
}
function row(key: string, costs: number[], over: Partial<AdsWeeklyRow> = {}): AdsWeeklyRow {
  return { key, group: false, item_id: key, family_id: null, title: `Anúncio ${key}`, thumbnail: null, permalink: null, skus: ['SKU-1'],
    in_campaign: true, variations_count: 1, variations: [], weeks: costs.map((c) => cell(c)), total: cell(costs.reduce((a, b) => a + b, 0)), ...over }
}
function data(): AdsWeekly {
  return {
    campaign: { id: 1, name: 'Secadores' }, account: 'MINHA_LOJA', days_missing: 0, tacos_available: true,
    weeks: [
      { label: '28 / 21 dias', from: '2026-11-30', to: '2026-12-06' }, { label: '21 / 14 dias', from: '2026-12-07', to: '2026-12-13' },
      { label: '14 / 7 dias', from: '2026-12-14', to: '2026-12-20' }, { label: '7 / 0 dias', from: '2026-12-21', to: '2026-12-27' }
    ],
    total: { label: '28 dias', from: '2026-11-30', to: '2026-12-27' },
    summary: { weeks: [cell(100, { trend: 'up' }), cell(200, { trend: 'up' }), cell(150, { trend: 'down' }), cell(0, { trend: 'down', acos: null, roas: null, tacos: null })], total: cell(450) },
    rows: [
      row('F1', [100, 200, 150, 0], { group: true, item_id: null, title: 'Secador 2000w', variations_count: 2,
        variations: [row('MLB1', [60, 120, 90, 0]), row('MLB2', [40, 80, 60, 0])] }),
      row('MLB9', [0, 0, 0, 0], { total: cell(0, { total_amount: 0 }) })
    ]
  }
}

describe('AdsWeeklyEvolution', () => {
  it('mostra as 4 semanas com datas, o total e a linha da campanha com seta, ACOS, ROAS e TACOS', () => {
    const w = mount(AdsWeeklyEvolution, { props: { data: data(), loading: false, error: '' } })

    const heads = w.findAll('[data-test="weekly-week-head"]').map((h) => h.text())
    expect(heads[0]).toContain('28 / 21 dias')
    expect(heads[0]).toContain('30/11/26 - 06/12/26')
    expect(heads[3]).toContain('7 / 0 dias')
    expect(w.text()).toContain('Total 28 dias')

    const campaign = w.get('[data-test="weekly-campaign-row"]')
    expect(campaign.text()).toContain('Campanha inteira')
    expect(campaign.text()).toContain('MINHA_LOJA')
    expect(campaign.findAll('[data-test="weekly-up"]')).toHaveLength(2)
    expect(campaign.findAll('[data-test="weekly-down"]')).toHaveLength(2)
    const tacos = campaign.findAll('[data-test="weekly-tacos"]').map((t) => t.text())
    expect(tacos[0]).toBe('TACOS: 3,3%')
    expect(tacos[3]).toBe('TACOS: —')

    // fundo mais forte na semana de maior investimento; semana sem gasto fica sem cor
    const cells = campaign.findAll('[data-test="weekly-cell"]')
    expect(cells[1]!.attributes('style')).toContain('0.58')
    expect(cells[3]!.attributes('style') ?? '').not.toContain('rgba')
  })

  it('agrupa pelo anúncio pai, abre as variações e esconde os sem investimento até pedir', async () => {
    const w = mount(AdsWeeklyEvolution, { props: { data: data(), loading: false, error: '' } })

    expect(w.findAll('[data-test="weekly-row"]')).toHaveLength(1)
    expect(w.get('[data-test="weekly-row"]').text()).toContain('2 variações')
    await w.get('[data-test="weekly-toggle"]').trigger('click')
    const variations = w.findAll('[data-test="weekly-variation-row"]')
    expect(variations).toHaveLength(2)
    expect(variations[0]!.text()).toContain('MLB1')
    expect(variations[0]!.text()).toContain('SKU: SKU-1')

    expect(w.get('[data-test="weekly-idle"]').text()).toContain('Mostrar 1 anúncio sem investimento')
    await w.get('[data-test="weekly-idle"]').trigger('click')
    expect(w.findAll('[data-test="weekly-row"]')).toHaveLength(2)
  })

  it('avisa dias não lidos e erro de carregamento', () => {
    const d = data()
    d.days_missing = 2
    expect(mount(AdsWeeklyEvolution, { props: { data: d, loading: false, error: '' } }).text()).toContain('2 dias das 4 semanas ainda não foram lidos')
    expect(mount(AdsWeeklyEvolution, { props: { data: null, loading: false, error: 'Falhou' } }).text()).toContain('Falhou')
  })
})
