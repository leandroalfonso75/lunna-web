import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import type { Asset, CatalogProduct } from '../../lib/catalogProducts'

/** Fotos com IA do "Criar Produto com IA" (29/11/2026): gerar, aprovar foto a foto, ordem/capa; nada vai ao marketplace. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))

const CatalogProductPhotos = (await import('./CatalogProductPhotos.vue')).default

const ref: Asset = { id: 1, kind: 'referencia', name: 'r.jpg', mime: 'image/jpeg', variation_key: null, position: 1, origin: 'real' }
const capa: Asset = { id: 2, kind: 'foto', name: 'capa.jpg', mime: 'image/jpeg', variation_key: null, position: 1, origin: 'recorte', review_status: 'pendente', scene: 'capa', scene_label: 'Capa (fundo branco)', check: { aprovada: true } }
const cena: Asset = { id: 3, kind: 'foto', name: 'uso.png', mime: 'image/png', variation_key: null, position: 2, origin: 'ia', review_status: 'pendente', scene: 'uso', scene_label: 'Em uso', check: { aprovada: false, motivo: 'texto do rótulo diferente', tentativa: 2 } }

function product(over: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: 9, kind: 'simple', variations: [], variation_axes: [], assets: [ref, capa, cena],
    images_info: { job: {}, daily_limit: 60, remaining_today: 58, color_product: false, scenes: [{ key: 'uso', label: 'Em uso', default: true }, { key: 'detalhe', label: 'Detalhe', default: false }] },
    ...over
  } as unknown as CatalogProduct
}

beforeEach(() => {
  setActivePinia(createPinia())
  api.mockReset()
  api.mockImplementation(async (url: string) => (url.includes('/api/catalog_product_assets/') && !url.endsWith('/review') && !url.endsWith('/regenerate') ? new Blob() : product()))
})

describe('CatalogProductPhotos', () => {
  it('mostra a conferência reprovada e o pedido de aprovação; aprovar e mudar a ordem chamam a API', async () => {
    const w = mount(CatalogProductPhotos, { props: { product: product(), canEdit: true } })
    await flushPromises()

    expect(w.get('[data-test="fotos-item-3"]').text()).toContain('Conferência reprovou: texto do rótulo diferente')
    expect(w.get('[data-test="fotos-item-3"]').text()).toContain('2ª tentativa')
    expect(w.get('[data-test="fotos-item-2"]').text()).toContain('Aguardando sua aprovação')

    await w.get('[data-test="fotos-item-3"] [data-test="fotos-aprovar"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_product_assets/3/review', { method: 'POST', body: { status: 'aprovada' } })

    await w.get('[aria-label="Usar foto 2 como capa"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_products/9/images/order', { method: 'POST', body: { ids: [3, 2] } })
  })

  it('gerar fotos manda a capa, as cenas marcadas e o produto', async () => {
    const w = mount(CatalogProductPhotos, { props: { product: product(), canEdit: true } })
    await w.get('[data-test="fotos-cena-detalhe"]').setValue(true)
    await w.get('[data-test="fotos-gerar-botao"]').trigger('click')
    await flushPromises()

    expect(api).toHaveBeenCalledWith('/api/catalog_products/9/images', { method: 'POST', body: { white: true, scenes: ['uso', 'detalhe'], variation_keys: [''] } })
  })

  it('sem permissão de edição não mostra os botões', () => {
    const w = mount(CatalogProductPhotos, { props: { product: product(), canEdit: false } })
    expect(w.find('[data-test="fotos-gerar"]').exists()).toBe(false)
    expect(w.find('[data-test="fotos-aprovar"]').exists()).toBe(false)
  })
})
