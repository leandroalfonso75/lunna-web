import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../stores/session'
import { buildErpEditBody, type ErpCatalogProduct } from '../../lib/catalogProducts'

/** Editar a ficha vinda do ERP (28/11/2026): só o que mudou vai no corpo; o envio ao ERP passa por uma prévia. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))

const ErpProductEditor = (await import('./ErpProductEditor.vue')).default

function product(over: Partial<ErpCatalogProduct> = {}): ErpCatalogProduct {
  return {
    id: 7, kind: 'simple', status: 'pronto', name: 'Escova', sku: 'ESC', gtin: null, unit: 'UN', price: '296.91', cost_price: null, weight_net: null, weight_gross: null,
    package_width: null, package_height: null, package_length: null, package_source: 'erp', stock_control: true, initial_stock: null, min_stock: null, max_stock: null,
    location: null, preparation_days: null, ncm: '85163200', cest: null, icms_origin: 0, sped_item_type: null, brand: 'Gama', line: null, model: null, category: null,
    condition: 'novo', sale_format: 'unidade', titles: [], description: 'Texto', technical_sheet: [], keywords: null, seo_title: null, seo_description: null, video_url: null,
    warranty: null, supplier: null, regulatory: {}, notes: null, references: {}, no_reference_skus: false, use_component_references: false, kit_with_variations: false,
    kit_simple_sku: null, kit_simple_quantity: 1, kit_parent_sku: null, kit_parent_quantity: 1, use_component_photos: false, kit_components: [], variation_axes: [],
    variations: [], common_components: [], ai_suggestions: {}, ai_review: [], ai_generated_at: null, ai_error: null, erp_exports: {}, created_at: '', updated_at: '',
    assets: [{ id: 1, kind: 'foto', name: 'a.jpg', mime: 'image/jpeg', variation_key: null, position: 1, from_erp: true }, { id: 2, kind: 'foto', name: 'b.jpg', mime: 'image/jpeg', variation_key: null, position: 2, from_erp: true }],
    components_info: {}, source: 'erp', erp_key: 'olist', erp_id: 10, erp_synced_at: null, erp_warnings: [], erp_payload: {}, erp_name: 'Olist', erp_stock: null,
    local_overrides: {}, channels: [], ...over
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  api.mockReset()
  const session = useSessionStore()
  session.user = { id: 'u1', name: 'Ana', email: 'a@x.com', role: 'admin' }
  session.company = { erp: { key: 'olist', name: 'Olist', status: 'active' } } as never
})

describe('buildErpEditBody', () => {
  it('só o que mudou: campos, variações (SKU/preço e valor da variação) e fotos quando a ordem muda', () => {
    const o = product({ kind: 'variations', variation_axes: ['Tom'], variations: [{ key: 'erp-11', attrs: { Tom: '101' }, sku: 'B-1', gtin: null, price: 10, stock: 1, kit: false, components: [] }] })
    const d: ErpCatalogProduct = JSON.parse(JSON.stringify(o))
    d.price = '289.9'
    d.name = 'Escova '
    d.variations[0]!.price = 12
    d.variations[0]!.attrs.Tom = '102'

    expect(buildErpEditBody(o, d, [1, 2])).toEqual({ fields: { price: '289.9' }, variations: { 'erp-11': { price: 12, attrs: { Tom: '102' } } } })
    expect(buildErpEditBody(o, o, [2, 1]).photos).toEqual([2, 1])
    expect(buildErpEditBody(o, o, [1, 2, 9], [9]).photos).toEqual([1, 2, 9])
    expect(buildErpEditBody(o, o, [1, 2])).toEqual({})
  })
})

describe('ErpProductEditor', () => {
  it('Salvar apenas no Lunna manda só o que mudou, no modo lunna', async () => {
    api.mockResolvedValue({ product: product({ price: '289.9' }), changes: [{ key: 'price' }], erp: null })
    const w = mount(ErpProductEditor, { props: { product: product(), thumbs: {} } })
    expect((w.get('[data-test="salvar-lunna"]').element as HTMLButtonElement).disabled).toBe(true)

    await w.get('[data-test="editar-price"]').setValue('289.9')
    await w.get('[data-test="salvar-lunna"]').trigger('click')
    await flushPromises()

    expect(api).toHaveBeenCalledWith('/api/catalog_products/7/erp_edit', { method: 'POST', body: { fields: { price: 289.9 }, mode: 'lunna', dry_run: false } })
    expect(w.emitted('saved')).toBeTruthy()
  })

  it('Salvar no Lunna e ERP mostra a prévia (vai / fica só no Lunna) e só envia depois de confirmar', async () => {
    api.mockImplementation(async (_url: string, opts: { body: { dry_run: boolean } }) => opts.body.dry_run
      ? { product: product(), changes: [{ key: 'price', label: 'Preço de venda', from: '296.91', to: 289.9, erp: true }, { key: 'brand', label: 'Marca', from: 'Gama', to: 'Outra', erp: false, reason: 'o Olist pede a marca pelo código dele' }], erp: null }
      : { product: product(), changes: [], erp: { results: [{ what: 'produto', ok: false, error: '403 sem permissão' }], not_sent: [] } })
    const w = mount(ErpProductEditor, { props: { product: product(), thumbs: {} } })
    await w.get('[data-test="editar-price"]').setValue('289.9')
    await w.get('[data-test="editar-brand"]').setValue('Outra')
    await w.get('[data-test="salvar-lunna-erp"]').trigger('click')
    await flushPromises()

    expect(api).toHaveBeenCalledTimes(1)
    expect(w.get('[data-test="erp-vai"]').text()).toContain('Preço de venda')
    expect(w.get('[data-test="erp-nao-vai"]').text()).toContain('pede a marca pelo código')

    await w.get('[data-test="erp-confirmar"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenLastCalledWith('/api/catalog_products/7/erp_edit', expect.objectContaining({ body: expect.objectContaining({ mode: 'erp', dry_run: false }) }))
    expect(w.get('[data-test="erp-resultado"]').text()).toContain('não foi ao Olist — 403 sem permissão')
    await w.get('[data-test="erp-resultado-ok"]').trigger('click')
    expect(w.emitted('saved')).toBeTruthy()
  })

  it('fotos: mudar a ordem e remover manda a nova lista; cancelar apaga as fotos novas', async () => {
    api.mockResolvedValue({ product: product(), changes: [], erp: null })
    const w = mount(ErpProductEditor, { props: { product: product(), thumbs: {} } })
    await w.get('[aria-label="Mover foto 1 para a direita"]').trigger('click')
    await w.get('[aria-label="Remover foto 1"]').trigger('click') // a que ficou em 1º (id 2)
    await w.get('[data-test="salvar-lunna"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_products/7/erp_edit', { method: 'POST', body: { photos: [1], mode: 'lunna', dry_run: false } })
  })
})
