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
    images_info: { job: {}, daily_limit: 60, remaining_today: 58, color_product: false, scenes: [{ key: 'uso', label: 'Em uso', default: true }, { key: 'detalhe', label: 'Detalhe', default: false }], arts: [{ key: 'diferencial', label: 'Principal diferencial' }] },
    ...over
  } as unknown as CatalogProduct
}

beforeEach(() => {
  setActivePinia(createPinia())
  api.mockReset()
  api.mockImplementation(async (url: string) => url.endsWith('/estimate') ? { estimate: { images: 8, cost_usd: 1.9, cost_max_usd: 2.3, usd_brl: null, cost_brl: null, cost_max_brl: null, remaining_today: 58, daily_limit: 60, fits_today: 8, minutes: 7 } } : (url.includes('/api/catalog_product_assets/') && !url.endsWith('/review') && !url.endsWith('/regenerate') ? new Blob() : product()))
})

describe('CatalogProductPhotos', () => {
  it('mostra a conferência reprovada e o pedido de aprovação; aprovar e mudar a ordem chamam a API', async () => {
    const w = mount(CatalogProductPhotos, { props: { product: product(), canEdit: true } })
    await flushPromises()

    expect(w.get('[data-test="fotos-item-3"]').text()).toContain('Conferência reprovou: texto do rótulo diferente')
    expect(w.get('[data-test="fotos-item-3"]').text()).toContain('2ª tentativa')
    expect(w.get('[data-test="fotos-item-2"]').text()).toContain('Aguardando sua escolha')

    await w.get('[data-test="fotos-item-3"] [data-test="fotos-aprovar"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_product_assets/3/review', { method: 'POST', body: { status: 'aprovada' } })

    await w.get('[aria-label="Usar foto 2 como capa"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_products/9/images/order', { method: 'POST', body: { ids: [3, 2] } })
  })

  it('mostra o total de fotos contra o limite de 10 (artes com o que sobrar)', async () => {
    const w = mount(CatalogProductPhotos, { props: { product: product(), canEdit: true } })
    await flushPromises()
    // padrão do teste: 1 cena (uso) + artes -> 1 + 6 = 7 de 10
    expect(w.get('[data-test="fotos-total"]').text()).toContain('7 de 10 fotos')
    expect(w.get('[data-test="fotos-total"]').text()).toContain('Até 6 artes')
  })

  it('gerar fotos manda as cenas marcadas e o produto (recorte desmarcado por padrão desde 14/12/2026)', async () => {
    const w = mount(CatalogProductPhotos, { props: { product: product(), canEdit: true } })
    await w.get('[data-test="fotos-cena-detalhe"]').setValue(true)
    await w.get('[data-test="fotos-gerar-botao"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenLastCalledWith('/api/catalog_products/9/images/estimate', { method: 'POST', body: expect.objectContaining({ images: expect.any(Number) }) })
    await w.get('[data-test="imagens-confirmar-sim"]').trigger('click')
    await flushPromises()

    expect(api).toHaveBeenCalledWith('/api/catalog_products/9/images', { method: 'POST', body: { white: false, scenes: ['uso', 'detalhe'], arts: ['diferencial'], pessoas: false, images_guidance: '' } })
  })

  it('orientações para as imagens: vêm do produto, vão no pedido de geração e são salvas ao sair do campo (18/12/2026)', async () => {
    const w = mount(CatalogProductPhotos, { props: { product: product({ images_guidance: 'fundo claro' } as Partial<CatalogProduct>), canEdit: true } })
    const field = w.get('[data-test="fotos-orientacoes"]')
    expect((field.element as HTMLTextAreaElement).value).toBe('fundo claro')

    await field.setValue('fundo claro, sem modelo masculino')
    await field.trigger('blur')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_products/9', { method: 'PATCH', body: { images_guidance: 'fundo claro, sem modelo masculino' } })

    await w.get('[data-test="fotos-gerar-botao"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenLastCalledWith('/api/catalog_products/9/images/estimate', { method: 'POST', body: expect.objectContaining({ images: expect.any(Number) }) })
    await w.get('[data-test="imagens-confirmar-sim"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_products/9/images', expect.objectContaining({ body: expect.objectContaining({ images_guidance: 'fundo claro, sem modelo masculino' }) }))
  })

  it('geração que parou (serviço caiu): mostra a mensagem e o botão "Tentar de novo"', async () => {
    const parada = product({ images_info: { ...product().images_info, job: { state: 'failed', message: 'A geração das fotos parou; tente de novo.' } } } as Partial<CatalogProduct>)
    const w = mount(CatalogProductPhotos, { props: { product: parada, canEdit: true } })
    await flushPromises()
    expect(w.text()).toContain('A geração das fotos parou; tente de novo.')
    const btn = w.get('[data-test="fotos-gerar-botao"]')
    expect(btn.text()).toContain('Tentar de novo')
    expect(btn.attributes('disabled')).toBeUndefined()
  })

  it('sem permissão de edição não mostra os botões', () => {
    const w = mount(CatalogProductPhotos, { props: { product: product(), canEdit: false } })
    expect(w.find('[data-test="fotos-gerar"]').exists()).toBe(false)
    expect(w.find('[data-test="fotos-aprovar"]').exists()).toBe(false)
  })
  it('arte com texto: editar o texto antes de aprovar manda o texto novo ao Lunna (que redesenha)', async () => {
    const arte: Asset = { id: 4, kind: 'foto', name: 'a.jpg', mime: 'image/jpeg', variation_key: null, position: 3, origin: 'arte', review_status: 'pendente', scene: 'arte_diferencial', scene_label: 'Arte · Principal diferencial', check: { aprovada: true, arte: { titulo: 'Seca e modela', apoio: '', itens: [{ texto: 'Bivolt', detalhe: '', icone: 'power' }] } } }
    const w = mount(CatalogProductPhotos, { props: { product: product({ assets: [ref, arte] } as Partial<CatalogProduct>), canEdit: true } })
    await flushPromises()

    await w.get('[data-test="fotos-arte-editar"]').trigger('click')
    const inputs = w.findAll('[data-test="fotos-arte-editor"] input')
    await inputs[0]!.setValue('Seca e *modela* de uma vez')
    await inputs[1]!.setValue('Escova de 1.100 W')
    await inputs[4]!.setValue('3 temperaturas')
    await inputs[5]!.setValue('e 2 velocidades')
    await w.get('[data-test="fotos-arte-salvar"]').trigger('click')
    await flushPromises()

    expect(api).toHaveBeenCalledWith('/api/catalog_product_assets/4/art', { method: 'POST', body: { title: 'Seca e *modela* de uma vez', support: 'Escova de 1.100 W', items: [{ text: 'Bivolt', detail: '' }, { text: '3 temperaturas', detail: 'e 2 velocidades' }] } })
  })

  it('com variações: padrão é um conjunto igual para todas; a configuração só abre ao marcar a caixa em destaque (18/12/2026)', async () => {
    const tom = { ...ref, id: 7, variation_key: 'a' }
    const w = mount(CatalogProductPhotos, { props: { product: product({ kind: 'variations', assets: [tom], variations: [{ key: 'a', sku: 'A', attrs: { Tom: 'BR01' } }] } as unknown as Partial<CatalogProduct>), canEdit: true } })
    expect((w.get('[data-test="fotos-por-variacao-caixa"]').element as HTMLInputElement).checked).toBe(false)
    expect(w.find('[data-test="plano-variacoes"]').exists()).toBe(false)
    await w.get('[data-test="fotos-gerar-botao"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="imagens-confirmar"]').text()).toContain('Imagens iguais em todas as variações')
    await w.get('[data-test="imagens-confirmar-sim"]').trigger('click')
    await flushPromises()
    expect(api.mock.calls.find(([u]) => String(u).endsWith('/images'))![1].body).toMatchObject({ variation_keys: [''], single: true })

    await w.get('[data-test="fotos-por-variacao-caixa"]').setValue(true)
    expect(w.find('[data-test="plano-janela"] [data-test="plano-variacoes"]').exists()).toBe(true)
    await w.get('[data-test="plano-n-4"]').trigger('click')
    await w.get('[data-test="plano-fechar"]').trigger('click')
    expect(w.find('[data-test="plano-janela"]').exists()).toBe(false)
    expect(w.find('[data-test="fotos-gerar-botao"]').exists()).toBe(false)
    expect(w.get('[data-test="fotos-plano-resumo"]').text()).toContain('4 próprias × 1 variação com foto real + 6 em comum = 10 imagens')
    await w.get('[data-test="fotos-plano-abrir"]').trigger('click') // reabre com o que foi escolhido
    expect(w.get('[data-test="plano-n-4"]').attributes('aria-checked')).toBe('true')
    await w.get('[data-test="plano-fechar"]').trigger('click')

    await w.get('[data-test="fotos-por-variacao-caixa"]').setValue(false)
    expect(w.find('[data-test="fotos-gerar-botao"]').exists()).toBe(true)
    expect(api.mock.lastCall![1].body.plan.enabled).toBe(false)
    w.unmount()
  })
})
