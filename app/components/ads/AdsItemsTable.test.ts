import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import AdsItemsTable from './AdsItemsTable.vue'
import type { AdsItemsResponse } from '../../types/ads'

/** Seção Ads (27/11/2026): vendas atribuídas pelo ML x vendas reais do anúncio, e o custo de Ads por venda real. */
function metrics(over: Record<string, unknown> = {}) {
  return { clicks: 98, prints: 54762, cost: 46.26, total_amount: 917.96, direct_amount: 0, indirect_amount: 0, units: 4, direct_units: 3, indirect_units: 1,
    organic_units: 0, organic_amount: 0, acos: 5.04, roas: 19.84, ctr: 0.18, cpc: 0.47, cvr: 4.08, real_units: 2, cost_per_real_sale: 23.13, ...over }
}

function response(over: Partial<AdsItemsResponse> = {}): AdsItemsResponse {
  return {
    window: '7d', live: false, live_error: false, daily: true, total: 1, page: 1, per_page: 50, sort: 'cost', dir: 'desc', flags: {},
    items: [{ item_id: 'MLB7410035586', title: 'Secador Gama 2100w', thumbnail: null, permalink: null, price: 279.7, status: 'active', status_label: 'Ativo',
      campaign: { id: 1, name: 'Curva A', status: 'active' }, listing_type: 'gold_special', logistic_type: 'fulfillment', catalog: false,
      buy_box_winner: null, recommended: null, has_discount: false, metrics: metrics(), flag: null }] as unknown as AdsItemsResponse['items'],
    totals: metrics() as unknown as AdsItemsResponse['totals'], ...over
  }
}

const filters = { campaignId: '', status: '', flag: '', q: '' } as never

describe('AdsItemsTable', () => {
  it('mostra vendas atribuídas pelo ML, vendas reais e o custo de Ads por venda real, com a explicação', () => {
    const w = mount(AdsItemsTable, { props: { response: response(), loading: false, filters, campaigns: [] } })

    expect(w.text()).toContain('Vendas atribuídas (ML)')
    expect(w.get('[data-test="item-qtde-com-ads"]').text()).toBe('4')
    expect(w.get('[data-test="item-vendas-reais"]').text()).toBe('2')
    expect(w.get('[data-test="item-ads-por-venda-real"]').text().replace(/\s/g, ' ')).toBe('R$ 23,13')
    expect(w.get('[data-test="ads-dica-atribuidas"]').text()).toContain('outros anúncios da mesma família, pedidos cancelados e compras indiretas')
    expect(w.get('[data-test="ads-dica-atribuidas"]').text()).toContain('o mesmo usado em Vendas')
    expect(w.text()).toContain('vendas reais 2')
  })

  it('anúncio sem venda real no período mostra "—" no custo por venda real', () => {
    const r = response()
    r.items[0]!.metrics = metrics({ real_units: 0, cost_per_real_sale: null }) as never
    const w = mount(AdsItemsTable, { props: { response: r, loading: false, filters, campaigns: [] } })

    expect(w.get('[data-test="item-vendas-reais"]').text()).toBe('0')
    expect(w.get('[data-test="item-ads-por-venda-real"]').text()).toBe('—')
  })

  describe('anúncio pai (27/12/2026)', () => {
    function variation(id: string, cost: number) {
      return { item_id: id, title: `Base ${id}`, thumbnail: null, permalink: null, price: 39.9, status: 'active', status_label: 'Ativo',
        campaign: { id: 1, name: 'Maquiagens', status: 'active' }, listing_type: null, logistic_type: null, catalog: false,
        buy_box_winner: null, recommended: null, has_discount: false, metrics: metrics({ cost }), flag: null, skus: [`SKU-${id}`] }
    }
    function parent(over: Record<string, unknown> = {}) {
      return { ...variation('x', 50), key: 'F1:1', item_id: null, group: true, title: 'Base Stick Multifuncional', price: 39.9, price_max: 49.9,
        variations_count: 2, variations: [variation('MLB11', 30), variation('MLB12', 20)], skus: ['SKU-MLB11', 'SKU-MLB12'], ...over }
    }

    it('mostra uma linha por pai com a quantidade de variações e abre a lista de variações', async () => {
      const r = response({ total: 1, ads_total: 2, items: [parent()] as never })
      const w = mount(AdsItemsTable, { props: { response: r, loading: false, filters, campaigns: [] } })

      expect(w.findAll('[data-test="ad-parent-row"]')).toHaveLength(1)
      expect(w.get('[data-test="ad-parent-row"]').text()).toContain('Base Stick Multifuncional')
      expect(w.get('[data-test="ad-parent-count"]').text()).toBe('2 variações')
      expect(w.findAll('[data-test="ad-variation-row"]')).toHaveLength(0)
      expect(w.text()).toContain('1 linhas (2 anúncios, variações agrupadas pelo anúncio pai)')

      await w.get('[data-test="ad-parent-toggle"]').trigger('click')
      const rows = w.findAll('[data-test="ad-variation-row"]')
      expect(rows).toHaveLength(2)
      expect(rows[0]!.text()).toContain('MLB11')
      expect(rows[0]!.text()).toContain('SKU SKU-MLB11')

      await w.get('[data-test="ad-parent-toggle"]').trigger('click')
      expect(w.findAll('[data-test="ad-variation-row"]')).toHaveLength(0)
    })

    it('na busca, o pai já vem aberto e a variação encontrada fica destacada', () => {
      const r = response({ items: [parent({ matched_item_ids: ['MLB12'] })] as never })
      const w = mount(AdsItemsTable, { props: { response: r, loading: false, filters, campaigns: [] } })

      const rows = w.findAll('[data-test="ad-variation-row"]')
      expect(rows).toHaveLength(2)
      expect(rows[1]!.classes()).toContain('bg-primary-soft')
      expect(rows[0]!.classes()).not.toContain('bg-primary-soft')
    })
  })

  describe('coluna Campanha (29/12/2026)', () => {
    it('mostra a campanha numa coluna própria e ordenável, com a situação e o aviso de outra campanha', async () => {
      const r = response()
      Object.assign(r.items[0]!, {
        campaign: { id: 2, name: 'Secadores', status: 'paused', status_label: 'Pausada' },
        other_campaigns: [{ id: 3, name: 'Catálogo', status: 'active', status_label: 'Ativa' }]
      })
      const w = mount(AdsItemsTable, { props: { response: r, loading: false, filters, campaigns: [] } })

      const cell = w.get('[data-test="item-campanha"]')
      expect(cell.text()).toContain('Secadores')
      expect(cell.text()).toContain('Pausada')
      expect(w.get('[data-test="item-outras-campanhas"]').text()).toBe('Também em: Catálogo')

      const header = w.findAll('th button').find((b) => b.text().startsWith('Campanha'))!
      await header.trigger('click')
      expect(w.emitted('sort')?.[0]).toEqual(['campaign'])
    })

    it('sem outra campanha não mostra aviso', () => {
      const w = mount(AdsItemsTable, { props: { response: response(), loading: false, filters, campaigns: [] } })
      expect(w.get('[data-test="item-campanha"]').text()).toBe('Curva A')
      expect(w.find('[data-test="item-outras-campanhas"]').exists()).toBe(false)
    })
  })
})
