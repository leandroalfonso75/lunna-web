import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'

/** Configurações › Contas › Shopee (17/12/2026): retorno da autorização termina a conexão; sem app configurado, avisa. */
const api = vi.fn()
const query: Record<string, string> = {}
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.stubGlobal('useRoute', () => ({ query }))
vi.stubGlobal('navigateTo', vi.fn())
vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))
const Card = (await import('./ShopeeShopsCard.vue')).default

const SHOP = { id: 's1', shop_id: 777, name: 'Loja Teste', region: 'BR', env: 'sandbox', status: 'active', items: 2, items_synced_at: null, last_error: null, connected_at: '' }

beforeEach(() => { api.mockReset(); for (const k of Object.keys(query)) delete query[k] })

describe('ShopeeShopsCard', () => {
  it('sem o app da Shopee configurado: avisa e não mostra o botão', async () => {
    api.mockResolvedValue({ configured: false, env: 'sandbox', shops: [] })
    const w = mount(Card, { props: { isAdmin: true }, global: { stubs: { NuxtLink: true } } })
    await flushPromises()
    expect(w.find('[data-test="shopee-nao-configurada"]').exists()).toBe(true)
    expect(w.find('[data-test="conectar-shopee"]').exists()).toBe(false)
  })

  it('volta da Shopee com code, shop_id e state: conecta e mostra a loja', async () => {
    Object.assign(query, { shopee_code: 'c0de', shop_id: '777', state: 'st' })
    api.mockImplementation((url: string) => url === '/api/shopee_shops/connect'
      ? Promise.resolve({ shop: SHOP })
      : Promise.resolve({ configured: true, env: 'sandbox', shops: [SHOP] }))
    const w = mount(Card, { props: { isAdmin: true }, global: { stubs: { NuxtLink: true } } })
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/shopee_shops/connect', { method: 'POST', body: { code: 'c0de', shop_id: '777', state: 'st' } })
    expect(w.get('[data-test="shopee-aviso"]').text()).toContain('Loja Teste conectada')
    expect(w.get('[data-test="shopee-loja"]').text()).toContain('loja 777')
    expect(w.get('[data-test="conectar-shopee"]').text()).toBe('Conectar outra loja')
  })
})
