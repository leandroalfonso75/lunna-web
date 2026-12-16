import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../stores/session'

/** "Montar envio Full" (16/12/2026): ajustes recalculam na API; "Enviar" editável recalcula o resumo na tela. */
const row = (sku: string, over = {}) => ({ item_id: `MLB-${sku}`, group: 'Stick', title: `Stick ${sku}`, sku, thumbnail: null, status: 'active', logistic_type: null,
  sales_period: 3, sales_30d: 3, sales_60d: 3, per_day: 0.1, full_stock: 0, available: 10, suggested: 3, send: 3, missing: 0, unit_cost: 10, tags: ['enviar'], ...over })
const api = vi.fn(async (url: string, _opts: Record<string, unknown>) => (url === '/api/full_plan/candidates'
  ? { candidates: [{ item_id: 'MLB-S', family_id: 'F1', title: 'Stick', sku: null, thumbnail: null, variations: 50, sales_period: 65, full_stock: 0, available: 900, suggested: 44, missing: 30 }] }
  : url === '/api/full_plan/search'
  ? { results: [{ item_id: 'MLB-X', family_id: 'F2', title: 'Escova', sku: null, thumbnail: null, variations: 3 }] }
  : url === '/api/full_plan'
  ? { stock_source: 'erp', summary: {}, rows: [row('A'), row('B', { suggested: 2, send: 2, missing: 4, available: 2, tags: ['enviar', 'falta'] }), row('C', { sales_period: 0, suggested: 0, send: 0, tags: ['sem_venda'] })] }
  : new Blob(['x'])))
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))
vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
const FullPlanPanel = (await import('./FullPlanPanel.vue')).default

describe('FullPlanPanel', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const s = useSessionStore()
    s.setAccounts([{ id: 'acc', seller_id: 1, nickname: 'LOJA', status: 'active' } as never])
    api.mockClear()
  })

  it('carrega com os ajustes, recalcula ao mudar, edita "Enviar" e baixa a planilha com o ajustado', async () => {
    const w = mount(FullPlanPanel, { props: { itemIds: ['MLB-A'] } })
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/full_plan', { method: 'POST', query: { account_id: 'acc' }, body: { item_ids: ['MLB-A'], cover_days: 30, base_days: 30, zero_sales: 'skip' } })
    expect(w.get('[data-test="envio-full-unidades"]').text()).toBe('5')

    await w.get('[data-test="envio-full-cobrir-45"]').trigger('click')
    await flushPromises()
    expect(api.mock.calls.at(-1)![1]).toMatchObject({ body: { cover_days: 45 } })

    await w.get('[data-test="envio-full-enviar-A"]').setValue('7')
    expect(w.get('[data-test="envio-full-unidades"]').text()).toBe('9')
    // enviar menos por escolha não vira "falta comprar" (16/12/2026): a falta é só o que o estoque não cobre
    await w.get('[data-test="envio-full-enviar-B"]').setValue('1')
    expect(w.get('[data-test="envio-full-resumo"]').text()).toContain('Falta comprar4')
    expect(w.get('[data-test="envio-full-linha-B"]').text()).toContain('ajustado (sugestão 2)')
    await w.get('[data-test="envio-full-filtro-sem_venda"]').trigger('click')
    expect(w.findAll('[data-test^="envio-full-linha-"]').map((x) => x.attributes('data-test'))).toEqual(['envio-full-linha-C'])

    await w.get('[data-test="envio-full-planilha"]').trigger('click')
    await flushPromises()
    const call = api.mock.calls.find((c) => c[0] === '/api/full_plan/sheet')!
    expect((call[1] as { body: { rows: { sku: string; send: number }[] } }).body.rows.find((r) => r.sku === 'A')!.send).toBe(7)
  })
  it('sem anúncios marcados: passo 1 lista os com sugestão; escolhe, adiciona outro por código, Avançar e Voltar', async () => {
    const w = mount(FullPlanPanel, { props: { itemIds: [], accountId: 'acc' } })
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/full_plan/candidates', { query: { account_id: 'acc' } })
    expect(w.find('[data-test="envio-full-passo1"]').exists()).toBe(true)
    expect(w.get('[data-test="envio-full-avancar"]').attributes('disabled')).toBeDefined()
    await w.get('[data-test="envio-full-candidato-MLB-S"]').trigger('click')

    await w.get('[data-test="envio-full-adicionar-abrir"]').trigger('click')
    await w.get('[data-test="envio-full-busca"]').setValue('escova')
    await new Promise((r) => setTimeout(r, 400))
    await flushPromises()
    await w.get('[data-test="envio-full-resultado"]').trigger('click')
    expect(w.get('[data-test="envio-full-avancar"]').text()).toContain('2 anúncios')

    await w.get('[data-test="envio-full-avancar"]').trigger('click')
    await flushPromises()
    expect(api.mock.calls.at(-1)![1]).toMatchObject({ body: { item_ids: ['MLB-S', 'MLB-X'] } })
    expect(w.findAll('[data-test="envio-full-anuncio"]')).toHaveLength(2)

    await w.get('[data-test="envio-full-voltar"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="envio-full-passo1"]').exists()).toBe(true)
    expect(w.get('[data-test="envio-full-avancar"]').text()).toContain('2 anúncios') // a seleção continua
  })
})
