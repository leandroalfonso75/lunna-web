import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

/** Estoque do Lunna no ML (17/12/2026): ligar mostra a prévia e pede confirmação antes de gravar. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))
const Card = (await import('./StockSyncCard.vue')).default

const PLAN = [{ item_id: 'MLB1', variation_id: null, title: 'Kit 20 presilhas', sku: 'PRES-K20', current: 50, target: 46, source: 'lunna', paused: false }]
const ERP = [{ item_id: 'MLB2', variation_id: null, title: 'Batom', sku: 'BATOM', current: 16, target: 0, source: 'erp', paused: false }]
const PAUSED = [{ item_id: 'MLB3', variation_id: null, title: 'Base', sku: 'BASE', current: 0, target: 7, source: 'erp', paused: true }]
const base = { enabled: false, erp: false, reactivate: false, simulated: false, listings: 1, erp_listings: 0, plan: PLAN, erp_preview: [], reactivate_preview: null, log: [] }
beforeEach(() => api.mockReset())

describe('StockSyncCard', () => {
  it('abre com a prévia; ligar pede confirmação e só então grava', async () => {
    api.mockImplementation((url: string, opts?: { method?: string }) => Promise.resolve(
      opts?.method === 'PATCH' ? { ...base, enabled: true, plan: [], updated: 1 } : base))
    const w = mount(Card, { props: { accountId: 'acc', nickname: 'LOJA_B', isAdmin: true } })
    await w.get('button').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="estoque-ml-previa"]').text()).toContain('PRES-K20')
    expect(w.get('[data-test="estoque-ml-previa"]').text()).toContain('46')

    await w.get('[data-test="estoque-ml-ligar"]').trigger('click')
    expect(api).not.toHaveBeenCalledWith('/api/stock_sync', expect.objectContaining({ method: 'PATCH' }))
    expect(w.text()).toContain('gravar agora no Mercado Livre o estoque de 1 anúncio')
    await w.get('[data-test="estoque-ml-confirmar"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/stock_sync', { method: 'PATCH', query: { account_id: 'acc' }, body: { enabled: true } })
  })

  it('produtos do ERP: mostra o que muda ao incluir e só grava depois de confirmar; reativar é opção à parte', async () => {
    let state: Record<string, unknown> = { ...base, enabled: true, plan: [], erp_preview: ERP }
    api.mockImplementation((_url: string, opts?: { method?: string; body?: Record<string, boolean> }) => {
      if (opts?.method === 'PATCH' && opts.body?.erp) state = { ...state, erp: true, erp_preview: null, reactivate_preview: PAUSED, updated: 1 }
      if (opts?.method === 'PATCH' && opts.body?.reactivate) state = { ...state, reactivate: true, reactivate_preview: null, updated: 1 }
      return Promise.resolve(state)
    })
    const w = mount(Card, { props: { accountId: 'acc', nickname: 'LOJA_B', isAdmin: true } })
    await w.get('button').trigger('click')
    await flushPromises()
    const erp = w.get('[data-test="estoque-ml-erp-previa"]').text()
    expect(erp).toContain('BATOM')
    expect(erp).toContain('ERP')
    expect(w.find('[data-test="estoque-ml-reativar"]').exists()).toBe(false)

    await w.get('[data-test="estoque-ml-erp-incluir"]').trigger('click')
    expect(api).not.toHaveBeenCalledWith('/api/stock_sync', expect.objectContaining({ method: 'PATCH' }))
    expect(w.text()).toContain('gravar agora no Mercado Livre o estoque de 1 anúncio')
    await w.get('[data-test="estoque-ml-erp-confirmar"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/stock_sync', { method: 'PATCH', query: { account_id: 'acc' }, body: { erp: true } })

    expect(w.get('[data-test="estoque-ml-reativar"]').text()).toContain('Desligado')
    expect(w.get('[data-test="estoque-ml-reativar-previa"]').text()).toContain('volta a ficar ativo')
    await w.get('[data-test="estoque-ml-reativar-ligar"]').trigger('click')
    await w.get('[data-test="estoque-ml-reativar-confirmar"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/stock_sync', { method: 'PATCH', query: { account_id: 'acc' }, body: { reactivate: true } })
    expect(w.get('[data-test="estoque-ml-reativar"]').text()).toContain('Ligado')
  })
})
