import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

/** Estoque do Lunna no ML (17/12/2026): ligar mostra a prévia e pede confirmação antes de gravar. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))
const Card = (await import('./StockSyncCard.vue')).default

const PLAN = [{ item_id: 'MLB1', variation_id: null, title: 'Kit 20 presilhas', sku: 'PRES-K20', current: 50, target: 46 }]
beforeEach(() => api.mockReset())

describe('StockSyncCard', () => {
  it('abre com a prévia; ligar pede confirmação e só então grava', async () => {
    api.mockImplementation((url: string, opts?: { method?: string }) => Promise.resolve(
      opts?.method === 'PATCH' ? { enabled: true, simulated: false, listings: 1, plan: [], log: [], updated: 1 } : { enabled: false, simulated: false, listings: 1, plan: PLAN, log: [] }))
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
})
