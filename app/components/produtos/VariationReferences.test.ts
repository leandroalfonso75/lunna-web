import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { Asset, CatalogProduct } from '../../lib/catalogProducts'
import { referenceBlocks, referenceLimit } from '../../lib/variationImages'

/** Fotos de referência por variação (18/12/2026): só a quantidade libera 6 por variação, até 80. */
const api = vi.fn()
const toast = { success: vi.fn(), error: vi.fn() }
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.mock('../../composables/useToast', () => ({ useToast: () => toast }))
vi.mock('../../lib/imageUpload', () => ({ shrinkImage: async () => 'data:image/png;base64,x' }))

const VariationReferences = (await import('./VariationReferences.vue')).default

const ref = (id: number, key: string | null): Asset => ({ id, kind: 'referencia', name: 'r', mime: 'image/png', variation_key: key, position: id })
const product = (over: Partial<CatalogProduct> = {}) => ({ id: 9, kind: 'variations', variations: [], reference_variations: 0, assets: [], images_info: { plan: { enabled: true } }, ...over }) as unknown as CatalogProduct
const show = (p: CatalogProduct) => mount(VariationReferences, { props: { product: p, canEdit: true, thumbs: {} } })
async function pick(w: ReturnType<typeof show>, names: string[]) {
  const input = w.get('[data-test="refs-anexar-varias"]')
  Object.defineProperty(input.element, 'files', { value: names.map((n) => new File(['x'], n, { type: 'image/png' })) })
  await input.trigger('change')
  await flushPromises()
}

beforeEach(() => { api.mockReset(); toast.success.mockReset(); toast.error.mockReset() })

describe('VariationReferences', () => {
  it('limite: 12 sem variações, 6 por variação, no máximo 80', () => {
    const at = (n: number) => referenceLimit(product({ reference_variations: n }))
    expect([0, 1, 3, 10, 13, 14, 20, 50].map(at)).toEqual([12, 12, 18, 60, 78, 80, 80, 80])
    expect(referenceLimit(product({ kind: 'simple', reference_variations: 10 }))).toBe(12)
    expect(referenceLimit(product({ reference_variations: 10, images_info: { plan: { enabled: false } } as never }))).toBe(12)
  })

  it('informar só a quantidade salva e abre um bloco por variação', async () => {
    api.mockResolvedValue(product({ reference_variations: 3 }))
    const w = show(product())
    expect(w.find('[data-test="refs-bloco-1"]').exists()).toBe(false)
    await w.get('[data-test="refs-quantidade"]').setValue('3')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_products/9', { method: 'PATCH', body: { reference_variations: 3 } })
    await w.setProps({ product: w.emitted('update')![0]![0] as CatalogProduct })
    expect(w.get('[data-test="refs-contador"]').text()).toBe('0 de 18 fotos')
    expect(w.get('[data-test="refs-bloco-3"]').text()).toContain('Variação 3')
  })

  it('várias de uma vez: vai para a variação do nome do arquivo; sem achar, fica nas gerais e avisa', async () => {
    const variations = [{ key: 'a', sku: 'LS-BR01', attrs: { Tom: 'BR01' } }] as unknown as CatalogProduct['variations']
    const w = show(product({ variations, reference_variations: 3 }))
    api.mockResolvedValue(product())
    await pick(w, ['BR01 frente.png', 'variação 2.png', 'IMG_1.png'])
    const sent = api.mock.calls.filter(([u]) => String(u).endsWith('/assets')).map(([, o]) => o.body.variation_key)
    expect(sent).toEqual(['a', 'ref:2', null])
    expect(toast.success.mock.calls[0]![0]).toContain('1 foto ficou em "Fotos gerais"')
  })

  it('blocos usam o nome da variação cadastrada; dá para trocar e mover', async () => {
    const variations = [{ key: 'a', sku: null, attrs: { Tom: 'BR01' } }, { key: 'b', sku: null, attrs: { Tom: 'BR02' } }] as unknown as CatalogProduct['variations']
    const p = product({ variations, reference_variations: 3, assets: [ref(1, 'a'), ref(2, 'b')] })
    expect(referenceBlocks(p).map((b) => [b.key, b.label])).toEqual([['a', 'BR01'], ['b', 'BR02'], ['ref:3', 'Variação 3']])
    api.mockResolvedValue(p)
    const w = show(p)
    await w.get('[aria-label^="Estas fotos são de outra variação? Trocar BR01"]').setValue('b')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_products/9/references/swap', { method: 'POST', body: { from: 'a', to: 'b' } })
    await w.get('[data-test="refs-bloco-2"] [aria-label="De qual variação é esta foto"]').setValue('')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_product_assets/2', { method: 'PATCH', body: { variation_key: '' } })
  })
})
