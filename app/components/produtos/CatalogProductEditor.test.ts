import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../stores/session'
import type { CatalogProduct } from '../../lib/catalogProducts'

/** "Criar Produto com IA" (26/11/2026): referências, variação que é kit, rascunho pela IA e campos fiscais só como sugestão. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), show: vi.fn() }) }))

const CatalogProductEditor = (await import('./CatalogProductEditor.vue')).default

function product(over: Partial<CatalogProduct> = {}): CatalogProduct {
  return {
    id: 5, kind: 'simple', status: 'rascunho', name: null, sku: null, gtin: null, unit: 'UN', price: null, cost_price: null, weight_net: null, weight_gross: null,
    package_width: null, package_height: null, package_length: null, package_source: null, stock_control: true, initial_stock: null, min_stock: null, max_stock: null,
    location: null, preparation_days: null, ncm: null, cest: null, icms_origin: null, sped_item_type: null, brand: null, line: null, model: null, category: null,
    condition: 'novo', sale_format: 'unidade', titles: [], description: null, technical_sheet: [], keywords: null, seo_title: null, seo_description: null, video_url: null,
    warranty: null, supplier: null, regulatory: {}, notes: null, references: { links: [], text: '' }, no_reference_skus: false, use_component_references: false, kit_with_variations: false, kit_simple_sku: null, kit_simple_quantity: 1, kit_parent_sku: null, kit_parent_quantity: 1, use_component_photos: false, kit_components: [], variation_axes: [],
    variations: [], common_components: [], ai_suggestions: {}, ai_review: [], ai_generated_at: null, ai_error: null, erp_exports: {}, created_at: '', updated_at: '',
    assets: [], components_info: {}, ...over
  }
}

function asAdmin() {
  const session = useSessionStore()
  session.user = { id: 'u1', name: 'Ana', email: 'a@x.com', role: 'admin' }
  session.selectedAccountId = 'acc'
}

beforeEach(() => {
  setActivePinia(createPinia())
  api.mockReset()
})

describe('CatalogProductEditor', () => {
  it('salva as referências e pede o rascunho à IA; mostra o "Para conferir" e a sugestão fiscal sem aplicar', async () => {
    asAdmin()
    const generated = product({ name: 'Secador Cadence Rouge', status: 'em_revisao', titles: ['Secador Cadence Rouge Style 2000W com Difusor'], ai_generated_at: '2026-11-26T22:00:00Z',
      ai_review: ['Potência não confirmada nas referências.'], ai_suggestions: { fiscal: { ncm: '85163100', why: 'secador de cabelo' } }, references: { links: ['https://x.com/p'], text: 'Secador' } })
    api.mockImplementation(async (url: string, opts?: { method?: string }) => {
      if (url === '/api/catalog_products/5' && opts?.method === 'PATCH') return product({ references: { links: ['https://x.com/p'], text: 'Secador' } })
      if (url === '/api/catalog_products/5/generate') return generated
      return {}
    })
    const w = mount(CatalogProductEditor, { props: { product: product() } })

    expect((w.get('[data-test="produto-gerar"]').element as HTMLButtonElement).disabled).toBe(true) // sem referência
    await w.get('[data-test="produto-links"]').setValue('https://x.com/p')
    await w.get('[data-test="produto-texto"]').setValue('Secador')
    await w.get('[data-test="produto-gerar"]').trigger('click')
    await flushPromises()

    const patch = api.mock.calls.find(([url, o]) => url === '/api/catalog_products/5' && o?.method === 'PATCH')
    expect(patch?.[1].body.references).toEqual({ links: ['https://x.com/p'], text: 'Secador' })
    expect(api).toHaveBeenCalledWith('/api/catalog_products/5/generate', { method: 'POST', body: { replace: false } })
    expect(w.get('[data-test="para-conferir"]').text()).toContain('Potência não confirmada')
    expect((w.get('[data-test="campo-nome"]').element as HTMLInputElement).value).toBe('Secador Cadence Rouge')

    await w.get('[data-test="aba-fiscal"]').trigger('click')
    expect((w.get('[data-test="campo-ncm"]').element as HTMLInputElement).value).toBe('') // só sugestão
    await w.get('[data-test="usar-ncm"]').trigger('click')
    expect((w.get('[data-test="campo-ncm"]').element as HTMLInputElement).value).toBe('85163100')
  })

  it('variações: monta a grade, marca uma como kit e mostra os itens comuns a todas as variações-kit', async () => {
    asAdmin()
    api.mockResolvedValue({ items: [] })
    const w = mount(CatalogProductEditor, { props: { product: product({ kind: 'variations' }) } })

    await w.findAll('button').find((b) => b.text() === '+ Voltagem')!.trigger('click')
    await w.get('[data-test="eixo-Voltagem"]').setValue('127V, 220V')
    await w.get('[data-test="montar-grade"]').trigger('click')
    expect(w.findAll('[data-test="variacao-linha"]').map((r) => r.text())).toEqual([expect.stringContaining('127V'), expect.stringContaining('220V')])
    expect(w.find('[data-test="itens-comuns"]').exists()).toBe(false)

    await w.findAll('[data-test="variacao-kit"]')[0]!.setValue(true)
    expect(w.find('[data-test="itens-comuns"]').exists()).toBe(true)
    expect(w.find('[data-test="variacao-componente-picker"]').exists()).toBe(true)
  })

  it('EAN inválido e título acima de 60 caracteres bloqueiam "Marcar como pronto"', async () => {
    asAdmin()
    const w = mount(CatalogProductEditor, { props: { product: product({ name: 'Batom', gtin: '7891234567890', titles: ['x'.repeat(61)] }) } })

    expect(w.get('[data-test="produto-problemas"]').text()).toContain('EAN do produto inválido')
    expect(w.get('[data-test="produto-problemas"]').text()).toContain('61 caracteres')
    expect((w.get('[data-test="produto-pronto"]').element as HTMLButtonElement).disabled).toBe(true)
  })

  it('kit: escolhe os SKUs ou "Não tenho / não quero SKUs de referência"', async () => {
    asAdmin()
    const w = mount(CatalogProductEditor, { props: { product: product({ kind: 'kit', sale_format: 'kit' }) } })

    expect(w.find('[data-test="kit-componentes"]').exists()).toBe(true)
    expect(w.find('[data-test="kit-busca"]').exists()).toBe(true)
    await w.get('[data-test="kit-sem-skus"]').setValue(true)
    expect(w.find('[data-test="kit-busca"]').exists()).toBe(false)
  })

  it('mostra as orientações do custo (PEPS) e do texto das referências', async () => {
    asAdmin()
    const w = mount(CatalogProductEditor, { props: { product: product({ description: 'x' }) } })
    expect(w.get('[data-test="produto-texto-dica"]').text()).toContain('ficha técnica, descrição, perguntas e respostas e avaliações')
    expect(w.get('[data-test="custo-dica"]').text()).toContain('método PEPS (Primeiro que entra, primeira que sai)')
  })

  it('colar (Ctrl+V) um print anexa a imagem de referência', async () => {
    asAdmin()
    api.mockResolvedValue({ id: 9, kind: 'referencia', name: 'colada.png', mime: 'image/png', variation_key: null, position: 1 })
    const w = mount(CatalogProductEditor, { props: { product: product() } })
    const file = new File([new Uint8Array([137, 80, 78, 71])], 'image.png', { type: 'image/png' })
    const paste = new Event('paste', { bubbles: true }) as ClipboardEvent
    Object.defineProperty(paste, 'clipboardData', { value: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => file }] } })
    w.get('[data-test="produto-colar"]').element.dispatchEvent(paste)
    await new Promise((r) => setTimeout(r, 50))
    await flushPromises()

    const call = api.mock.calls.find(([url]) => url === '/api/catalog_products/5/assets')
    expect(call?.[1].body.data).toMatch(/^data:image\/png;base64,/)
    expect(call?.[1].body.name).toMatch(/^colada-/)
  })

  it('combina dois tipos de variação (Cor e Tamanho): os botões dos outros tipos continuam e a grade traz todas as combinações', async () => {
    asAdmin()
    const w = mount(CatalogProductEditor, { props: { product: product({ kind: 'variations' }) } })

    await w.get('[data-test="tipo-sugestao-Cor"]').trigger('click')
    expect(w.find('[data-test="tipo-sugestao-Cor"]').exists()).toBe(false)
    expect(w.find('[data-test="tipo-sugestao-Tamanho"]').exists()).toBe(true) // segue dando para adicionar outro tipo
    await w.get('[data-test="tipo-sugestao-Tamanho"]').trigger('click')
    await w.get('[data-test="eixo-Cor"]').setValue('Azul, Verde')
    await w.get('[data-test="eixo-Tamanho"]').setValue('P, M, G')
    expect(w.text()).toContain('2 × 3 = 6 variações')
    await w.get('[data-test="montar-grade"]').trigger('click')

    expect(w.findAll('[data-test="variacao-linha"]').map((r) => r.find('td').text())).toEqual(['Azul / P', 'Azul / M', 'Azul / G', 'Verde / P', 'Verde / M', 'Verde / G'])
    await w.get('[data-test="eixo-novo"]').setValue('Material')
    await w.get('[data-test="eixo-adicionar"]').trigger('click')
    expect(w.find('[data-test="adicionar-tipo"]').exists()).toBe(false) // limite de 3 tipos
  })

  it('"Repetir em todas": o preço e o estoque da 1ª variação vão para todas as outras', async () => {
    asAdmin()
    const row = (cor: string, price: number | null) => ({ attrs: { Cor: cor }, sku: null, gtin: null, price, stock: null, kit: false, components: [] })
    const w = mount(CatalogProductEditor, { props: { product: product({ kind: 'variations', variation_axes: ['Cor'], variations: [row('Azul', null), row('Verde', 50), row('Preto', null)] }) } })

    expect(w.find('[data-test="repetir-preco"]').exists()).toBe(false) // só aparece com o 1º preço preenchido
    await w.findAll('[data-test="variacao-preco"]')[0]!.setValue('129.9')
    await w.findAll('[data-test="variacao-estoque"]')[0]!.setValue('5')
    expect(w.findAll('[data-test="repetir-preco"]')).toHaveLength(1)

    await w.get('[data-test="repetir-preco"]').trigger('click')
    await w.get('[data-test="repetir-estoque"]').trigger('click')
    expect(w.findAll('[data-test="variacao-preco"]').map((i) => (i.element as HTMLInputElement).value)).toEqual(['129.9', '129.9', '129.9']) // substitui o 50
    expect(w.findAll('[data-test="variacao-estoque"]').map((i) => (i.element as HTMLInputElement).value)).toEqual(['5', '5', '5'])
  })

  it('kit: a caixa "usar como referências os produtos do kit" só aparece com componentes e, marcada, desabilita Links e Texto', async () => {
    asAdmin()
    const w = mount(CatalogProductEditor, { props: { product: product({ kind: 'kit', sale_format: 'kit', references: { links: ['https://x.com/a'], text: 'manual' } }) } })
    const disabled = (sel: string) => (w.get(sel).element as HTMLTextAreaElement).disabled

    expect(w.find('[data-test="kit-usar-componentes"]').exists()).toBe(false) // sem componentes
    await w.setProps({ product: product({ kind: 'kit', sale_format: 'kit', kit_components: [{ sku: 'LS-DIF', quantity: 1 }], references: { links: ['https://x.com/a'], text: 'manual' } }) })
    expect(w.get('[data-test="kit-usar-componentes"]').text()).toContain('Usar como referências os produtos que formarão o(s) kit(s)')

    await w.get('[data-test="kit-usar-componentes-caixa"]').setValue(true)
    expect(disabled('[data-test="produto-links"]')).toBe(true)
    expect(disabled('[data-test="produto-texto"]')).toBe(true)
    expect((w.get('[data-test="produto-texto"]').element as HTMLTextAreaElement).value).toBe('manual') // o conteúdo fica

    await w.get('[data-test="kit-sem-skus"]').setValue(true) // "Não tenho / não quero SKUs": a caixa some e é desmarcada
    expect(w.find('[data-test="kit-usar-componentes"]').exists()).toBe(false)
    expect(disabled('[data-test="produto-links"]')).toBe(false)
    expect(disabled('[data-test="produto-texto"]')).toBe(false)
  })

  it('kit = produto com variações + produto simples: importa as variações do pai, monta um kit por variação e salva', async () => {
    asAdmin()
    const parts = {
      simple: { sku: 'LS-DIF', name: 'Difusor Universal', cost: 7.6, price: 43.9, ok: true },
      parent: { sku: 'LS-SCN01', name: 'Secador Mondial SCN-01', ok: true }, axis: 'Voltagem',
      children: [{ sku: 'LS-SCN01-110', name: 'Secador - 127V', gtin: null, cost: 85.98, price: 209.9, value: '127V' },
        { sku: 'LS-SCN01-220', name: 'Secador - 220V', gtin: null, cost: 85.98, price: null, value: '220V' },
        { sku: 'LS-SCN01-BIV', name: 'Secador - Bivolt', gtin: null, cost: 90, price: 219.9, value: 'Bivolt' }]
    }
    api.mockImplementation(async (url: string, opts?: { method?: string; body?: Record<string, unknown> }) => {
      if (url === '/api/catalog_products/kit_parts') return parts
      if (url === '/api/catalog_products/5' && opts?.method === 'PATCH') return product({ kind: 'kit', ...(opts.body as Partial<CatalogProduct>) })
      return {}
    })
    const w = mount(CatalogProductEditor, { props: { product: product({ kind: 'kit', sale_format: 'kit' }) } })

    expect(w.find('[data-test="kit-simples-sku"]').exists()).toBe(false) // começa em "Não"
    expect(w.find('[data-test="kit-componentes"]').exists()).toBe(true)
    await w.get('[data-test="kit-tipo-variacoes"]').trigger('click')
    expect(w.find('[data-test="kit-componentes"]').exists()).toBe(false)
    await w.get('[data-test="kit-simples-sku"]').setValue('LS-DIF')
    await w.get('[data-test="kit-pai-sku"]').setValue('LS-SCN01')
    await new Promise((r) => setTimeout(r, 550))
    await flushPromises()

    expect(w.get('[data-test="kit-simples-ok"]').text()).toContain('Difusor Universal')
    expect(w.get('[data-test="kit-pai-ok"]').text()).toContain('3 variações')
    expect(w.findAll('[data-test="kit-previa-linha"]')).toHaveLength(3)
    expect(w.findAll('[data-test="kit-previa-preco"]').map((c) => c.text().replace(/\s/g, ' '))).toEqual(['R$ 253,80', '—', 'R$ 263,80']) // preço cheio da variação + do simples
    expect(w.get('[data-test="kit-sem-preco"]').text()).toContain('LS-SCN01-220')
    expect(w.text()).not.toContain('SKU sugerido') // sem sugestão de SKU
    await w.findAll('[data-test="kit-previa-entra"]')[2]!.setValue(false) // Bivolt não vira kit
    await w.get('[data-test="kit-montar"]').trigger('click')
    await flushPromises()

    const patch = api.mock.calls.find(([url, o]) => url === '/api/catalog_products/5' && o?.method === 'PATCH')
    const body = patch?.[1].body
    expect(body.sku).toBeNull()
    expect(body).toMatchObject({ kit_with_variations: true, kit_simple_sku: 'LS-DIF', kit_parent_sku: 'LS-SCN01', variation_axes: ['Voltagem'],
      common_components: [{ sku: 'LS-DIF', quantity: 1 }], kit_components: [] })
    expect(body.variations.map((v: { attrs: Record<string, string>; sku: string | null; price: number | null; kit: boolean; components: { sku: string }[] }) => [v.attrs.Voltagem, v.sku, v.price, v.kit, v.components[0]?.sku]))
      .toEqual([['127V', null, 253.8, true, 'LS-SCN01-110'], ['220V', null, null, true, 'LS-SCN01-220']])
    expect(w.get('[data-test="kits-por-variacao"]').text()).toContain('LS-SCN01')
    expect(w.findAll('[data-test="variacao-composicao"]').map((c) => c.text())).toEqual(['LS-SCN01-110 + LS-DIF', 'LS-SCN01-220 + LS-DIF'])
    expect(w.find('[data-test="kit-usar-componentes"]').exists()).toBe(true) // a caixa de referências dos componentes aparece
  })

  it('kit com variações: responder "Não" com kits montados pede confirmação e tira a grade', async () => {
    asAdmin()
    const kitRow = (v: string) => ({ attrs: { Voltagem: v }, sku: `K-${v}`, gtin: null, price: null, stock: null, kit: true, components: [{ sku: `P-${v}`, quantity: 1 }] })
    const w = mount(CatalogProductEditor, { props: { product: product({ kind: 'kit', kit_with_variations: true, kit_simple_sku: 'LS-DIF', kit_parent_sku: 'LS-SCN01',
      variation_axes: ['Voltagem'], variations: [kitRow('127V'), kitRow('220V')], common_components: [{ sku: 'LS-DIF', quantity: 1 }] }) } })

    expect(w.findAll('[data-test="variacao-linha"]')).toHaveLength(2)
    await w.get('[data-test="kit-tipo-diferentes"]').trigger('click')
    expect(w.get('[data-test="kit-variacoes-confirmar"]').text()).toContain('tira os 2 kits')
    expect(w.findAll('[data-test="variacao-linha"]')).toHaveLength(2)
    await w.get('[data-test="kit-tipo-diferentes"]').trigger('click')
    expect(w.find('[data-test="produto-variacoes"]').exists()).toBe(false)
    expect(w.find('[data-test="kit-componentes"]').exists()).toBe(true)
  })

  it('kit comum: preço sugerido pela soma dos preços cheios dos componentes (só com o preço vazio)', async () => {
    asAdmin()
    const info = { 'LS-DIF': { name: 'Difusor', cost: 7.6, price: 43.9, gtin: null }, 'LS-SEC': { name: 'Secador', cost: 86, price: 209.9, gtin: null } }
    const w = mount(CatalogProductEditor, { props: { product: product({ description: 'x', kind: 'kit', sale_format: 'kit', components_info: info }) } })

    await w.setProps({ product: product({ description: 'x', kind: 'kit', sale_format: 'kit', components_info: info, kit_components: [{ sku: 'LS-SEC', quantity: 1 }] }) })
    await flushPromises()
    expect((w.get('[data-test="campo-preco"]').element as HTMLInputElement).value).toBe('209.9') // 1º componente
    await w.setProps({ product: product({ description: 'x', kind: 'kit', sale_format: 'kit', price: 209.9, components_info: info, kit_components: [{ sku: 'LS-DIF', quantity: 2 }, { sku: 'LS-SEC', quantity: 1 }] }) })
    await flushPromises()
    expect(w.get('[data-test="kit-preco-sugerido"]').text().replace(/\s/g, ' ')).toContain('R$ 297,70') // 2 × 43,90 + 209,90
    expect((w.get('[data-test="campo-preco"]').element as HTMLInputElement).value).toBe('297.7')

    await w.setProps({ product: product({ description: 'x', kind: 'kit', sale_format: 'kit', price: 250, components_info: { ...info, 'LS-X': { name: 'X', cost: 1, price: null, gtin: null } },
      kit_components: [{ sku: 'LS-DIF', quantity: 1 }, { sku: 'LS-X', quantity: 1 }] }) })
    await flushPromises()
    expect(w.get('[data-test="kit-preco-faltando"]').text()).toContain('LS-X')
    expect((w.get('[data-test="campo-preco"]').element as HTMLInputElement).value).toBe('250') // não troca o preço preenchido
  })

  it('kit: "Usar como referências as fotos dos produtos do kit" desabilita anexar e colar fotos', async () => {
    asAdmin()
    const w = mount(CatalogProductEditor, { props: { product: product({ kind: 'kit', sale_format: 'kit', kit_components: [{ sku: 'LS-DIF', quantity: 1 }] }) } })

    expect(w.get('[data-test="kit-usar-fotos"]').text()).toBe('Usar como referências as fotos dos produtos que formarão o(s) kit(s).')
    expect(w.get('[data-test="kit-usar-fotos"]').classes()).toContain('font-semibold') // destaque maior
    expect(w.get('[data-test="kit-usar-componentes"]').classes()).toContain('bg-primary-soft')
    await w.get('[data-test="kit-usar-fotos-caixa"]').setValue(true)
    expect((w.get('[data-test="produto-anexar"]').element as HTMLInputElement).disabled).toBe(true)
    expect(w.get('[data-test="produto-colar"]').attributes('aria-disabled')).toBe('true')

    const paste = new Event('paste', { bubbles: true }) as ClipboardEvent
    Object.defineProperty(paste, 'clipboardData', { value: { items: [{ kind: 'file', type: 'image/png', getAsFile: () => new File([new Uint8Array([1])], 'a.png', { type: 'image/png' }) }] } })
    w.get('[data-test="produto-colar"]').element.dispatchEvent(paste)
    await flushPromises()
    expect(api.mock.calls.some(([url]) => String(url).endsWith('/assets'))).toBe(false)

    await w.setProps({ product: product({ kind: 'kit', sale_format: 'kit', use_component_photos: true, kit_components: [] }) }) // sem componentes: some e desmarca
    expect(w.find('[data-test="kit-usar-fotos"]').exists()).toBe(false)
    expect((w.get('[data-test="produto-anexar"]').element as HTMLInputElement).disabled).toBe(false)
  })

  it('fotos de referência: anexar e colar seguem disponíveis até 12 (antes sumiam na 6ª, 14/12/2026)', async () => {
    asAdmin()
    api.mockResolvedValue(new Blob(['x']))
    const ref = (id: number) => ({ id, kind: 'referencia', name: `f${id}.png`, mime: 'image/png', variation_key: null, position: id })
    const w = mount(CatalogProductEditor, { props: { product: product({ assets: Array.from({ length: 6 }, (_, i) => ref(i + 1)) as never }) } })
    expect(w.findAll('[data-test="produto-foto-ref"]')).toHaveLength(6)
    expect(w.find('[data-test="produto-anexar"]').exists()).toBe(true)
    expect(w.find('[data-test="produto-colar"]').exists()).toBe(true)
    await w.setProps({ product: product({ assets: Array.from({ length: 11 }, (_, i) => ref(i + 1)) as never }) })
    expect(w.find('[data-test="produto-anexar"]').exists()).toBe(true)
    await w.setProps({ product: product({ assets: Array.from({ length: 12 }, (_, i) => ref(i + 1)) as never }) })
    expect(w.find('[data-test="produto-anexar"]').exists()).toBe(false)
  })

  it('com variações: a caixa vem antes das fotos; só marcada pergunta a quantidade, e só com ela abre os cards (19/12/2026)', async () => {
    asAdmin()
    api.mockResolvedValue({})
    const info = { job: {}, daily_limit: 60, remaining_today: 60, color_product: false, scenes: [], arts: [] }
    const ref = (id: number, key: string | null) => ({ id, kind: 'referencia', name: `f${id}.png`, mime: 'image/png', variation_key: key, position: id })
    const base = { kind: 'variations', images_info: info, assets: [ref(1, 'ref:1'), ref(2, null)] } as never as Partial<CatalogProduct>
    const w = mount(CatalogProductEditor, { props: { product: product(base) } })
    const refs = () => w.get('[data-test="produto-referencias"]')
    expect(refs().html().indexOf('refs-por-variacao')).toBeLessThan(refs().html().indexOf('produto-anexar'))
    expect(refs().get('[data-test="refs-por-variacao"]').text()).toContain('como o tom de pele da modelo, em caso de maquiagens, por exemplo.')
    expect(refs().find('[data-test="refs-quantidade"]').exists()).toBe(false)
    expect(refs().findAll('[data-test="produto-foto-ref"]')).toHaveLength(2) // a do card não some
    expect(refs().text()).toContain('(até 12)')

    await refs().get('[data-test="refs-por-variacao"] input').setValue(true)
    await flushPromises()
    expect(api).toHaveBeenCalledWith(expect.stringMatching(/images\/estimate$/), { method: 'POST', body: { plan: { enabled: true } } })
    expect(refs().find('[data-test="refs-quantidade"]').exists()).toBe(true)
    expect(refs().find('[data-test="refs-bloco-1"]').exists()).toBe(false)
    expect(refs().find('[data-test="produto-anexar"]').exists()).toBe(false)

    await w.setProps({ product: product({ ...base, reference_variations: 3, images_info: { ...info, plan: { enabled: true } } } as never) })
    expect(refs().findAll('[data-test^="refs-bloco-"]')).toHaveLength(3)
    expect(refs().text()).toContain('Fotos gerais')
    await refs().get('[data-test="refs-por-variacao"] input').setValue(false)
    await flushPromises()
    expect(refs().find('[data-test="refs-quantidade"]').exists()).toBe(false)
    expect(refs().findAll('[data-test="produto-foto-ref"]')).toHaveLength(2)
    w.unmount()
  })

  it('antes do rascunho abrem só os cards 1, 2 e 3; depois, 4. Revisão e 5. Fotos; logotipos da IA em uso (19/12/2026)', async () => {
    asAdmin()
    useSessionStore().company = { ai_brands: { text: ['claude'], image: ['claude', 'gemini'] } } as never
    api.mockResolvedValue({})
    const info = { job: {}, daily_limit: 60, remaining_today: 60, color_product: false, scenes: [], arts: [] }
    const base = { kind: 'variations', images_info: info } as never as Partial<CatalogProduct>
    const w = mount(CatalogProductEditor, { props: { product: product(base) } })
    const numbers = () => w.findAll('p').map((p) => p.text()).filter((t) => /^[1-9]\. [A-Z]/.test(t))
    expect(numbers()).toEqual(['1. Referências', '2. Variações', '3. Rascunho com IA'])
    expect(w.get('[data-test="produto-ia-gerar"]').findAll('img').map((i) => i.attributes('alt'))).toEqual(['Claude'])

    await w.setProps({ product: product({ ...base, ai_generated_at: '2026-12-19T12:00:00Z', status: 'em_revisao' }) })
    expect(numbers()).toEqual(['2. Variações', '3. Rascunho com IA', '4. Revisão do cadastro', '5. Fotos do anúncio'])
    expect(w.get('[data-test="fotos-gerar"]').findAll('[data-test="ia-logos"] img').map((i) => i.attributes('alt'))).toEqual(['Claude', 'Gemini'])
    await w.setProps({ product: product({ description: 'anúncio replicado', images_info: info } as never) }) // conteúdo já salvo não some
    expect(numbers().slice(-2)).toEqual(['3. Revisão do cadastro', '4. Fotos do anúncio'])
    w.unmount()
  })

  it('imagens diferentes por variação: sem uma foto em cada uma não avança, inclusive na acrescentada na grade (19/12/2026)', async () => {
    asAdmin()
    api.mockResolvedValue(new Blob(['x']))
    const v = (key: string | undefined, tom: string) => ({ key, attrs: { Tom: tom }, sku: null, gtin: null, price: null, stock: null, kit: false, components: [] })
    const ref = (id: number, key: string | null) => ({ id, kind: 'referencia', name: 'f', mime: 'image/png', variation_key: key, position: id })
    const make = (vars: unknown[], assets: unknown[], enabled = true) => product({ kind: 'variations', name: 'Pó', references: { links: ['https://x.com'], text: '' }, variation_axes: ['Tom'], variations: vars, assets,
      images_info: { job: {}, daily_limit: 60, remaining_today: 60, color_product: true, scenes: [], arts: [], plan: { enabled } } } as never)
    const off = (w: { get: (s: string) => { element: Element } }, t: string) => (w.get(`[data-test="${t}"]`).element as HTMLButtonElement).disabled
    const two = [v('a', 'BR01'), v('b', 'BR02')]

    const w = mount(CatalogProductEditor, { props: { product: make(two, [ref(1, 'a'), ref(2, null)]) } })
    expect(w.get('[data-test="fotos-faltando"]').text()).toContain('Falta: BR02.')
    expect(w.get('[data-test="refs-bloco-2"]').text()).toContain('falta foto')
    expect(['produto-gerar', 'produto-pronto', 'produto-anunciar', 'produto-salvar'].map((t) => off(w, t))).toEqual([true, true, true, false])

    await w.setProps({ product: make(two, [ref(1, 'a'), ref(2, 'b')]) })
    expect(w.find('[data-test="fotos-faltando"]').exists()).toBe(false)
    expect(off(w, 'produto-gerar')).toBe(false)

    await w.get('[data-test="eixo-Tom"]').setValue('BR01, BR02, BR03')
    await w.get('[data-test="montar-grade"]').trigger('click')
    expect(w.get('[data-test="fotos-faltando"]').text()).toContain('Falta: BR03.')
    expect(off(w, 'produto-gerar')).toBe(true)

    await w.setProps({ product: make(two, [], false) }) // caixa desmarcada: não exige
    expect(off(w, 'produto-gerar')).toBe(false)
    w.unmount()
  })

  it('produto já criado: referências de criação ocultas atrás do botão; em rascunho novo ficam abertas', async () => {
    const novo = mount(CatalogProductEditor, { props: { product: product() } })
    expect(novo.find('[data-test="produto-referencias"]').exists()).toBe(true)
    expect(novo.find('[data-test="mostrar-referencias"]').exists()).toBe(false)

    const criado = mount(CatalogProductEditor, { props: { product: product({ status: 'pronto', ai_generated_at: '2026-12-10T22:00:00Z' }) } })
    expect(criado.find('[data-test="produto-referencias"]').exists()).toBe(false)
    await criado.get('[data-test="mostrar-referencias"]').trigger('click')
    expect(criado.find('[data-test="produto-referencias"]').exists()).toBe(true)
    expect(criado.get('[data-test="mostrar-referencias"]').text()).toContain('Ocultar referências')
  })

  it('kit de 1 produto com várias unidades: um SKU só, com a quantidade', async () => {
    asAdmin()
    const w = mount(CatalogProductEditor, { props: { product: product({ kind: 'kit', kit_components: [{ sku: 'A', quantity: 1 }, { sku: 'B', quantity: 1 }] }) } })
    await w.get('[data-test="kit-tipo-unidades"]').trigger('click')
    expect(w.text()).toContain('SKU do produto e quantidade de unidades')
    expect(w.findAll('[data-test="kit-item"]')).toHaveLength(1)
    expect((w.get('[data-test="kit-item"] input').element as HTMLInputElement).value).toBe('2')
    expect(w.find('[data-test="kit-busca"]').exists()).toBe(false)
  })

  it('Modelo com as palavras-chave: junta inteiras até 110 caracteres; desmarcar volta ao Modelo de antes (14/12/2026)', async () => {
    asAdmin()
    const kw = 'mascara de cilios, boca rosa, rimel, efeito volume, vegano, a prova dagua, maquiagem olhos, aplicador silicone, longa duracao'
    const w = mount(CatalogProductEditor, { props: { product: product({ description: 'x', model: 'BR-01', keywords: kw }) } })
    const box = w.get('[data-test="modelo-palavras-chave"]')
    await box.setValue(true)
    const model = (w.get('[data-test="campo-modelo"]').element as HTMLInputElement).value
    expect(model.length).toBeLessThanOrEqual(110)
    expect(model.startsWith('mascara de cilios boca rosa rimel')).toBe(true)
    expect(model).not.toContain('longa duracao') // não coube inteira
    await box.setValue(false)
    expect((w.get('[data-test="campo-modelo"]').element as HTMLInputElement).value).toBe('BR-01')
  })

  it('refazer títulos e palavras-chave: troca só esses campos, conta os caracteres e mostra as buscas reais (18/12/2026)', async () => {
    asAdmin()
    const before = product({ name: 'Pó Compacto', titles: ['Pó Compacto Boca Rosa'], keywords: 'x', description: 'fica' })
    const title = 'Pó Compacto Facial Translúcido Boca Rosa Cobertura Média 9g'
    api.mockImplementation(async (url: string) => (url === '/api/catalog_products/5/titles'
      ? { ...before, titles: [title], keywords: 'pó facial, pó compacto', title_warnings: [], keyword_research: { terms: [
          { term: 'pó facial', google: 1, ml: 6, level: 'alta', used: true }, { term: 'pó compacto vult', google: 5, ml: null, level: 'baixa' }] } }
      : before))
    const w = mount(CatalogProductEditor, { props: { product: before } })
    const tab = w.findAll('button').find((b) => b.text().startsWith('Títulos'))!
    await tab.trigger('click')
    expect(w.get('[data-test="contador-titulo"]').classes()).toContain('text-warning') // 21 caracteres: curto

    await w.get('[data-test="refazer-titulos"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/catalog_products/5/titles', { method: 'POST' })
    expect((w.get('[data-test="campo-titulo"]').element as HTMLInputElement).value).toBe(title)
    expect(w.get('[data-test="contador-titulo"]').text()).toBe('59/60')
    expect(w.get('[data-test="contador-titulo"]').classes()).toContain('text-success')
    expect(w.get('[data-test="buscas-reais"]').text()).toContain('1 de 2 encontradas')
    expect(w.get('[data-test="buscas-reais"]').text()).toContain('6º')
  })

  it('avisa quando o título cita uma variação; marca igual à cor não conta (18/12/2026)', async () => {
    asAdmin()
    const v = (tom: string) => ({ attrs: { Tom: tom }, sku: null, gtin: null, components: [] }) as unknown as CatalogProduct['variations'][number]
    const w = mount(CatalogProductEditor, { props: { product: product({ kind: 'variations', name: 'Pó', brand: 'Boca Rosa', variation_axes: ['Tom'], variations: [v('Jujuba'), v('Rosa')],
      titles: ['Pó Compacto Boca Rosa JUJUBA 9g', 'Pó Compacto Boca Rosa 9g'] }) } })
    await w.findAll('button').find((b) => b.text().startsWith('Títulos'))!.trigger('click')
    const warnings = w.findAll('[data-test="titulo-variacao"]')
    expect(warnings).toHaveLength(1)
    expect(warnings[0]!.text()).toContain('Cita a variação Jujuba')
  })
})
