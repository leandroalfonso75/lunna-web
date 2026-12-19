import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { Asset, CatalogProduct } from '../../lib/catalogProducts'
import { matchVariation, withOwnCount } from '../../lib/variationImages'

/** Imagens próprias por variação (18/12/2026): contas, amostra e confirmação com total e custo antes de gerar. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))

const VariationImagesPlan = (await import('./VariationImagesPlan.vue')).default

const keys = ['a', 'b', 'c', 'd', 'e']
const variations = keys.map((k, i) => ({ key: k, sku: `LS-BR0${i + 1}`, attrs: { Tom: `BR0${i + 1}` } }))
const ref = (k: string, i: number): Asset => ({ id: i + 1, kind: 'referencia', name: 'r', mime: 'image/png', variation_key: k, position: 1 })
const scenes = ['capa_ia', 'branco_ia', 'branco_ia_2', 'uso', 'detalhe', 'ambiente', 'conteudo', 'modelo', 'amostra', 'mao'].map((k) => ({ key: k, label: k, default: false }))

const product = (over: Partial<CatalogProduct> = {}) => ({
  id: 9, variations, assets: keys.map(ref), images_info: { job: {}, daily_limit: 60, remaining_today: 60, color_product: true, scenes }, ...over
}) as unknown as CatalogProduct
const estimate = (images: number, fits = images) => ({ images, cost_usd: 5.1, cost_max_usd: 6.4, usd_brl: 5, cost_brl: 25.5, cost_max_brl: 32, remaining_today: 60, daily_limit: 60, fits_today: fits, minutes: 18 })
const show = (p = product()) => mount(VariationImagesPlan, { props: { product: p, canEdit: true, running: false, thumbs: {}, guidance: 'fundo claro' } })

beforeEach(() => { api.mockReset() })

beforeEach(() => setActivePinia(createPinia()))

describe('VariationImagesPlan', () => {
  it('3 próprias × 5 variações + 7 em comum = 22; mostra total e custo e só gera depois do sim', async () => {
    api.mockImplementation(async (url: string) => (url.endsWith('/estimate') ? { plan: {}, own: 3, common: 7, variations: 5, total: 22, done: 0, without_photo: [], estimate: estimate(22) } : product()))
    const w = show()
    expect(w.get('[data-test="plano-total"]').text()).toContain('22 imagens')
    expect(w.get('[data-test="plano-dica-anexar"]').text()).toBe('Dá para anexar várias fotos de uma vez, e a IA acha a variação pelo SKU ou pelo nome do arquivo.')

    await w.get('[data-test="plano-gerar"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="imagens-confirmar-total"]').text()).toBe('22')
    expect(w.get('[data-test="imagens-confirmar-custo"]').text()).toMatch(/R\$\s25,50/)
    expect(w.text()).toContain('3 próprias × 5 variações = 15')
    expect(api.mock.calls.some(([u]) => String(u).endsWith('/images'))).toBe(false)

    await w.get('[data-test="imagens-confirmar-sim"]').trigger('click')
    await flushPromises()
    const [, opts] = api.mock.calls.find(([u]) => String(u).endsWith('/images'))!
    expect(opts.body).toMatchObject({ confirmed_images: 22, images_guidance: 'fundo claro' })
    expect(opts.body.plan.slots.filter((s: { own: boolean }) => s.own).map((s: { scene: string }) => s.scene)).toEqual(['capa_ia', 'modelo', 'amostra'])
    expect(w.emitted('update')).toHaveLength(1)
    w.unmount()
  })

  it('variação desmarcada ou sem foto real sai da conta; a amostra vale só para a variação escolhida', async () => {
    api.mockResolvedValue({ plan: {}, own: 3, common: 7, variations: 3, total: 16, done: 0, without_photo: ['BR05'], estimate: estimate(3) })
    const w = show(product({ assets: keys.slice(0, 4).map(ref) }))
    await w.get('[data-test="plano-var-a"] input[type="checkbox"]').setValue(false)
    expect(w.get('[data-test="plano-total"]').text()).toContain('16 imagens')
    expect(w.get('[data-test="plano-total"]').text()).toContain('1 sem foto real')

    await w.get('[data-test="plano-amostra-b"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_products/9/images/estimate', expect.objectContaining({ body: expect.objectContaining({ sample_key: 'b', plan: expect.objectContaining({ targets: ['b', 'c', 'd', 'e'] }) }) }))
    expect(w.get('[data-test="imagens-confirmar"]').text()).toContain('Amostra')
    w.unmount()
  })

  it('avisa quando passa do limite do dia e quais variações ficam de fora', async () => {
    api.mockResolvedValue({ plan: {}, own: 3, common: 7, variations: 50, total: 157, done: 0, without_photo: ['BR51'], estimate: estimate(157, 37) })
    const w = show()
    await w.get('[data-test="plano-gerar"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="imagens-confirmar-limite"]').text()).toContain('cerca de 37 imagens hoje')
    expect(w.get('[data-test="imagens-confirmar"]').text()).toContain('BR51')
    w.unmount()
  })

  it('a sugestão da IA completa só as orientações vazias', async () => {
    api.mockImplementation(async (url: string) => (url.endsWith('/notes') ? { notes: { a: 'da IA', b: 'pele média' } } : {}))
    const w = show(product({ images_info: { ...product().images_info!, plan: { slots: [{ scene: 'modelo~2', own: true }], notes: { a: 'minha' } } } }))
    await w.get('[data-test="plano-sugerir"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_products/9/images/notes', { method: 'POST', body: { keys: ['b', 'c', 'd', 'e'] } })
    expect((w.get('[aria-label="Orientação de BR01"]').element as HTMLInputElement).value).toBe('minha')
    expect((w.get('[aria-label="Orientação de BR02"]').element as HTMLInputElement).value).toBe('pele média')
    w.unmount()
  })
})

describe('regras do plano', () => {
  it('sempre completa 10 e mantém as escolhas ao mudar a quantidade', () => {
    for (let n = 1; n <= 10; n++) for (const color of [true, false]) {
      const s = withOwnCount([], n, color)
      expect([s.length, s.filter((x) => x.own).length]).toEqual([10, n])
      expect(s.filter((x) => x.own).some((x) => x.scene === 'arte')).toBe(false)
    }
    const s = withOwnCount([{ scene: 'mao', own: true }, { scene: 'conteudo', own: false }], 2, true)
    expect(s.slice(0, 3).map((x) => x.scene)).toEqual(['mao', 'capa_ia', 'conteudo'])
  })

  it('acha a variação pelo nome do arquivo e não adivinha quando há dúvida', () => {
    expect(matchVariation('LS-BR02.jpg', variations)).toBe('b')
    expect(matchVariation('foto br03 frente.PNG', variations)).toBe('c')
    expect(matchVariation('BR01 e BR02.jpg', variations)).toBeNull()
    expect(matchVariation('IMG_2231.jpg', variations)).toBeNull()
  })
})
