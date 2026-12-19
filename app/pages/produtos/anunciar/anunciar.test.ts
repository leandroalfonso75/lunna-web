import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { reactive } from 'vue'
import { useSessionStore } from '../../../stores/session'
import { markQuantityAnswered } from '../../../lib/catalogPublications'

/**
 * "Anunciar / Publicar": a pergunta "Quantos anúncios você vai publicar?" aparece SEMPRE depois do canal (01/12/2026):
 * rascunho novo, rascunho salvo com linhas e entrada direta pela URL com ?canal=. O card Anúncios só abre depois.
 */
const api = vi.fn()
const route = reactive<{ params: Record<string, string>; query: Record<string, string> }>({ params: { id: '38' }, query: {} })
const router = { replace: vi.fn(async ({ query }: { query: Record<string, string> }) => { route.query = query }) }
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.stubGlobal('useRoute', () => route)
vi.stubGlobal('useRouter', () => router)
vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
vi.mock('../../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))

const Page = (await import('./[id].vue')).default

const listing = (key: string, title = '') => ({ key, title, price: 49.9, type: 'classico', eans: {} })
function payload(listings: ReturnType<typeof listing>[], quantitySet: boolean) {
  return {
    publication: {
      id: 5, channel: 'mercado_livre', status: 'rascunho', published_at: null, updated_at: '', results: {},
      checks: { ok: false, pending: [], warnings: [] },
      data: { account_id: 'a', category: null, listings, description: '', technical_sheet: [], ml_attributes: {}, variation_attributes: {},
              package: { width: 1, height: 1, length: 1, weight: 1, extra: false, final: {} }, shipping: { free: false, flex: false, pickup: false },
              warranty: { type: 'vendedor', time: 3, unit: 'meses' }, regulatory: { anvisa: '', anvisa_na: false, conama: '', conama_na: false },
              promotion: { mode: 'margin', min_margin_pct: null, max_margin_pct: null, min_price: null, max_price: null, no_automation: false },
              quantity_set: quantitySet, photos: {} }
    },
    context: {
      product: { id: 38, name: 'Gloss', kind: 'variations', sku: 'G', source: 'erp', erp_id: 1, brand: 'L', model: null, variation_axes: ['Cor'], condition: 'novo', cost: 5 },
      slots: [{ key: 'v1', name: 'Mocha', sku: 'G1', gtin: null, stock: 3, cost: 5, photos: 1, cover_id: 1 }, { key: 'v2', name: 'Berry', sku: 'G2', gtin: null, stock: 3, cost: 5, photos: 1, cover_id: 1 }],
      channels: [{ key: 'mercado_livre', name: 'Mercado Livre', connected: true, accounts: [{ id: 'a', nickname: 'LOJA', status: 'active', can_write: true }] }],
      flex_available: null, listing_types: { classico: 'Clássico', premium: 'Premium' }, max_listings: 30, company: { min_margin_pct: 9, max_margin_pct: 15 },
      photos: [], max_pictures: 10
    }
  }
}

beforeEach(() => {
  setActivePinia(createPinia())
  const session = useSessionStore()
  session.user = { id: 'u', name: 'Admin', email: 'a@x', role: 'admin' } as never
  api.mockReset()
  router.replace.mockClear()
  sessionStorage.clear()
  route.query = {}
})

const mountPage = () => mount(Page, { global: { stubs: { NuxtLink: true, PhotosCard: true, PublishConfirmDialog: true } } })

describe('Anunciar: pergunta da quantidade', () => {
  it('rascunho novo: canal → pergunta → só depois o card Anúncios, com a quantidade informada', async () => {
    api.mockImplementation(async (url: string, opts?: { query?: Record<string, unknown>; method?: string; body?: { data?: { listings: unknown[] } } }) => {
      if (opts?.method === 'PATCH') return payload(opts.body!.data!.listings as never, true)
      return payload([listing('a')], false)
    })
    const w = mountPage()
    await flushPromises()
    await w.get('[data-test="canal-mercado_livre"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="anunciar-quantidade-passo"]').exists()).toBe(true)
    expect(w.find('[data-test="anunciar-anuncios"]').exists()).toBe(false)

    await w.get('[data-test="quantidade-passo-input"]').setValue('3')
    await w.get('[data-test="quantidade-passo-continuar"]').trigger('submit')
    await flushPromises()
    expect(w.find('[data-test="anunciar-quantidade-passo"]').exists()).toBe(false)
    expect(w.findAll('[data-test^="anuncio-linha-"]')).toHaveLength(3)
  })

  it('rascunho salvo com linhas (quantity_set) pergunta de novo, com a quantidade do rascunho', async () => {
    api.mockResolvedValue(payload([listing('a', 'Gloss Mocha'), listing('b', 'Gloss Berry')], true))
    route.query = { canal: 'mercado_livre' } // entrada direta pela URL com ?canal=
    const w = mountPage()
    await flushPromises()
    expect(w.find('[data-test="anunciar-quantidade-passo"]').exists()).toBe(true)
    expect((w.get('[data-test="quantidade-passo-input"]').element as HTMLInputElement).value).toBe('2')
    expect(w.find('[data-test="anunciar-anuncios"]').exists()).toBe(false)

    await w.get('[data-test="quantidade-passo-continuar"]').trigger('submit')
    await flushPromises()
    expect(w.findAll('[data-test^="anuncio-linha-"]')).toHaveLength(2)
    expect((w.get('[data-test="titulo-1"]').element as HTMLInputElement).value).toBe('Gloss Mocha')
  })

  it('recarregar a página depois de responder nesta visita fica na edição; escolher o canal de novo pergunta', async () => {
    api.mockResolvedValue(payload([listing('a', 'Gloss')], true))
    markQuantityAnswered(5)
    route.query = { canal: 'mercado_livre' }
    const w = mountPage()
    await flushPromises()
    expect(w.find('[data-test="anunciar-quantidade-passo"]').exists()).toBe(false)
    expect(w.find('[data-test="anunciar-anuncios"]').exists()).toBe(true)

    route.query = {}
    const w2 = mountPage()
    await flushPromises()
    await w2.get('[data-test="canal-mercado_livre"]').trigger('click')
    await flushPromises()
    expect(w2.find('[data-test="anunciar-quantidade-passo"]').exists()).toBe(true)
  })
})

describe('Anunciar: resultado com variações que faltaram (19/12/2026)', () => {
  it('lista as que faltaram, junta avisos iguais numa linha e não deixa o Flex marcado em conta que não tem', async () => {
    const p = payload([listing('a', 'Gloss')], true) as ReturnType<typeof payload> & { publication: { status: string; results: unknown } }
    const flex = 'Flex não ativado: O Mercado Livre recusou: item forbidden'
    p.publication.status = 'erro'
    p.publication.results = { a: { status: 'erro', error: 'falha momentânea', items: { v1: { id: 'MLB1', permalink: 'x', warning: flex }, v3: { id: 'MLB3', permalink: 'x', warning: flex }, v2: { error: 'x' } } } }
    p.publication.data.shipping.flex = true
    ;(p.context as { flex_available: boolean | null }).flex_available = false
    api.mockResolvedValue(p)
    markQuantityAnswered(5)
    route.query = { canal: 'mercado_livre' }
    const w = mountPage()
    await flushPromises()
    expect(w.get('[data-test="resultado-faltam"]').text()).toBe('Faltam 1: Berry')
    expect(w.findAll('[data-test="resultado-aviso"]').map((x) => x.text())).toEqual([`${flex} (2 variações)`])
    expect((w.get('[data-test="envio-flex"]').element as HTMLInputElement).checked).toBe(false)
  })
})
