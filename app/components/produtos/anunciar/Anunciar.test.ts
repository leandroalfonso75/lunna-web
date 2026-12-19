import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ChannelPicker from './ChannelPicker.vue'
import ListingsCard from './ListingsCard.vue'
import PublishConfirmDialog from './PublishConfirmDialog.vue'
import { normTitle, resizeListings, rowIssues, titleMax, type Listing, type PhotoGroup, type PublicationData, type Slot } from '../../../lib/catalogPublications'

/** "Anunciar / Publicar" (30/11/2026): canal, tabela de anúncios, planilha, fotos e confirmação. */
vi.stubGlobal('useNuxtApp', () => ({ $api: vi.fn(async () => new Blob()) }))
vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
const PhotosCard = (await import('./PhotosCard.vue')).default
const slots: Slot[] = [
  { key: 'v127', name: '127V', sku: 'SEC-127', gtin: '7891000000014', stock: 5, cost: 60, photos: 2, cover_id: 1 },
  { key: 'v220', name: '220V', sku: 'SEC-220', gtin: '7891000000021', stock: 3, cost: 60, photos: 1, cover_id: 1 }
]
const listing = (over: Partial<Listing> = {}): Listing => ({ key: 'a', title: 'Secador Turbo', price: 199.9, type: 'classico', eans: { v127: '7891000000014', v220: '7891000000021' }, ...over })

beforeEach(() => setActivePinia(createPinia()))

describe('regras da tabela', () => {
  it('título: limite da categoria (no máximo 60), repetidos sem acento/pontuação, EAN inválido e repetido', () => {
    expect(titleMax({ id: 'X', name: 'X', max_title_length: 55 })).toBe(55)
    expect(titleMax({ id: 'X', name: 'X', max_title_length: 120 })).toBe(60)
    expect(normTitle('Secador, Turbo!  Ação')).toBe('secador turbo acao')
    const issues = rowIssues([listing({ title: 'x'.repeat(61) }), listing({ key: 'b', title: 'secador turbo' }), listing({ key: 'c', title: 'Secador Turbo!', price: null, eans: { v127: '7891234567890', v220: '7891234567890' } })], slots, 60)
    expect(issues.a).toEqual(['título com 61 caracteres'])
    expect(issues.b).toEqual([])
    expect(issues.c).toEqual(['título igual ao do anúncio 2', 'sem preço', 'EAN 7891234567890 inválido', 'EAN 7891234567890 inválido', 'EAN 7891234567890 repetido'])
  })

  it('quantidade: acrescenta linhas com o preço e o tipo do primeiro, ou corta do fim', () => {
    const more = resizeListings([listing({ type: 'premium' })], 3, slots)
    expect(more).toHaveLength(3)
    expect(more[2]).toMatchObject({ title: '', price: 199.9, type: 'premium', eans: {} })
    expect(resizeListings(more, 1, slots)).toHaveLength(1)
  })
})

describe('ChannelPicker', () => {
  it('só os canais conectados, com o botão amarelo do Mercado Livre', async () => {
    const w = mount(ChannelPicker, { props: { channels: [{ key: 'mercado_livre', name: 'Mercado Livre', connected: true, accounts: [] }] }, global: { stubs: { NuxtLink: true } } })
    const btn = w.get('[data-test="canal-mercado_livre"]')
    expect(btn.attributes('style')).toContain('background-color: rgb(255, 230, 0)')
    expect(btn.find('img').attributes('src')).toBe('/logistica/ml-oval.png')
    await btn.trigger('click')
    expect(w.emitted('choose')).toEqual([['mercado_livre']])

    const none = mount(ChannelPicker, { props: { channels: [{ key: 'mercado_livre', name: 'Mercado Livre', connected: false, accounts: [] }] }, global: { stubs: { NuxtLink: true } } })
    expect(none.find('[data-test="canal-mercado_livre"]').exists()).toBe(false)
    expect(none.get('[data-test="anunciar-sem-canal"]').text()).toContain('Nenhum canal de venda conectado')
  })
})

describe('ListingsCard', () => {
  const mountCard = (listings: Listing[], extra = {}) => mount(ListingsCard, { props: { listings, slots, max: 60, maxListings: 30, canEdit: true, ...extra } })

  it('um EAN por variação com o nome dela, contador do título e botões da planilha na ordem pedida', async () => {
    const w = mountCard([listing({ title: 'a'.repeat(58) })])
    expect(w.get('[data-test="contador-1"]').text()).toBe('58/60')
    const row = w.get('[data-test="anuncio-linha-1"]')
    expect(row.text()).toContain('127V')
    expect(row.text()).toContain('220V')
    expect((w.get('[data-test="ean-1-v220"]').element as HTMLInputElement).value).toBe('7891000000021')
    const buttons = w.get('[data-test="anuncios-planilha"]').findAll('button').map((b) => b.text())
    expect(buttons).toEqual(['Baixar modelo de planilha de anúncios', 'Fazer upload da planilha de anúncios'])
    expect(w.text()).not.toContain('Importar')

    await w.get('[data-test="ean-1-v127"]').setValue('789 1000000038')
    expect((w.emitted('update:listings')!.at(-1)![0] as Listing[])[0]!.eans.v127).toBe('7891000000038')
    await w.get('[data-test="preco-1"]').setValue('1.299,90')
    expect((w.emitted('update:listings')!.at(-1)![0] as Listing[])[0]!.price).toBe(1299.9)
  })

  it('quantidade, sugerir títulos (só vazios ou todos) e baixar a planilha', async () => {
    const w = mountCard([listing()])
    await w.get('[data-test="anuncios-quantidade"]').setValue('2')
    expect(w.emitted('update:listings')!.at(-1)![0]).toHaveLength(2)
    await w.get('[data-test="sugerir-titulos"]').trigger('click')
    await w.get('[data-test="sugerir-modo"]').setValue('todos')
    await w.get('[data-test="sugerir-titulos"]').trigger('click')
    expect(w.emitted('suggest')).toEqual([[true], [false]])
    await w.get('[data-test="planilha-baixar"]').trigger('click')
    expect(w.emitted('download')).toEqual([[1]])
  })

  it('prévia da planilha: erros por linha e "Preencher a tabela"', async () => {
    const preview = { rows: [{ line: 2, listing: '1', title: 'T', price: '10', type: 'Ouro', variation: '127V', sku: 'SEC-127', ean: '1', errors: ['EAN inválido (dígito verificador)'] }], listings: [listing()], errors: 1, global: [] }
    const w = mountCard([listing()], { preview })
    expect(w.get('[data-test="previa-linha-2"]').text()).toContain('EAN inválido (dígito verificador)')
    await w.get('[data-test="planilha-aplicar"]').trigger('click')
    expect(w.emitted('applyPreview')).toHaveLength(1)
  })
})

describe('PublishConfirmDialog', () => {
  const data = (promotion: PublicationData['promotion']) => ({
    account_id: 'x', category: { id: 'MLB1', name: 'Secadores', path: 'Beleza › Secadores' }, listings: [listing(), listing({ key: 'b', title: 'Outro', type: 'premium', price: 219.9 })],
    description: '', technical_sheet: [], ml_attributes: {}, variation_attributes: {}, package: { width: 1, height: 1, length: 1, weight: 1, extra: false, final: {} },
    shipping: { free: true, flex: false, pickup: false }, warranty: { type: 'fabrica', time: 12, unit: 'meses' }, regulatory: { anvisa: '', anvisa_na: true, conama: '', conama_na: true },
    promotion, quantity_set: true, photos: {}
  }) as PublicationData

  it('resume os anúncios, os itens no ML e a promoção pelas regras da seção Promoções', async () => {
    const w = mount(PublishConfirmDialog, { props: { data: data({ mode: 'margin', min_margin_pct: 12, max_margin_pct: null, min_price: null, max_price: null, no_automation: false }), slots, account: 'LOJA', userProducts: true } })
    expect(w.text()).toContain('Serão criados 2 anúncios com 2 variações cada (4 itens no Mercado Livre')
    expect(w.text()).toContain('Promoção pela rotina da seção Promoções, com margem mínima 12% e máxima padrão.')
    await w.get('[data-test="publicar-confirmar"]').trigger('click')
    expect(w.emitted('confirm')).toHaveLength(1)

    const manual = mount(PublishConfirmDialog, { props: { data: data({ mode: 'margin', min_margin_pct: null, max_margin_pct: null, min_price: null, max_price: null, no_automation: true }), slots, account: 'LOJA', userProducts: true } })
    expect(manual.text()).toContain('Não automatizar')
  })
})

describe('PhotosCard', () => {
  const photo = (id: number, over = {}) => ({ id, name: `f${id}.png`, origin: 'recorte', scene: null, scene_label: null, variation_key: null, review_status: 'aprovada', approved: true, clean: true, ...over })
  const groups: PhotoGroup[] = [{ key: 'v127', name: '127V', kept: [photo(1), photo(2, { origin: 'ia', clean: false, scene_label: 'Em uso' })], off: [photo(3, { approved: false, review_status: 'pendente' })] }]

  it('capa em destaque, contador do limite, mudar a ordem, tirar e recolocar (só desta publicação)', async () => {
    const w = mount(PhotosCard, { props: { groups, max: 10, canEdit: true } })
    await flushPromises()
    expect(w.get('[data-test="foto-v127-1"]').text()).toContain('Capa')
    expect(w.get('[data-test="fotos-contador-v127"]').text()).toContain('2/10')

    await w.get('[data-test="foto-capa-v127-2"]').trigger('click')
    expect(w.emitted('change')!.at(-1)![0]).toEqual({ v127: { order: [2, 1], off: [3] } })
    expect(w.get('[data-test="fotos-capa-aviso-v127"]').text()).toContain('fundo limpo')

    await w.get('[data-test="foto-tirar-v127-1"]').trigger('click')
    expect(w.emitted('change')!.at(-1)![0]).toEqual({ v127: { order: [2], off: [3, 1] } })
    await w.get('[data-test="fotos-fora-mostrar-v127"]').trigger('click') // as fotos fora só aparecem quando pedidas (15/12/2026)
    await w.get('[data-test="foto-recolocar-v127-3"]').trigger('click')
    expect(w.emitted('change')!.at(-1)![0]).toEqual({ v127: { order: [2, 3], off: [1] } })
  })

  it('arrastar e soltar muda a ordem', async () => {
    const w = mount(PhotosCard, { props: { groups, max: 10, canEdit: true } })
    await w.get('[data-test="foto-v127-2"]').trigger('dragstart')
    await w.get('[data-test="foto-v127-1"]').trigger('drop')
    expect(w.emitted('change')!.at(-1)![0]).toEqual({ v127: { order: [2, 1], off: [3] } })
  })
  it('aplicar a ordem numa variação sem fotos avisa em vez de não fazer nada; Recolocar todas', async () => {
    const empty: PhotoGroup[] = [{ key: 'v127', name: '127V', kept: [], off: [photo(3)] }, { key: 'v220', name: '220V', kept: [photo(4)], off: [] }]
    const w = mount(PhotosCard, { props: { groups: empty, max: 10, canEdit: true, customizedOthers: true } })
    await w.get('[data-test="fotos-aplicar-botao"]').trigger('click')
    expect(w.get('[data-test="fotos-aplicar-erro"]').text()).toContain('sem fotos')
    expect(w.emitted('apply')).toBeUndefined()
    await w.get('[data-test="fotos-recolocar-todas-v127"]').trigger('click')
    expect(w.emitted('change')!.at(-1)![0]).toMatchObject({ v127: { order: [3], off: [] } })
  })
})

describe('Fotos: aplicar a ordem da 1ª variação nas outras', () => {
  const photo = (id: number, key: string | null) => ({ id, name: null, origin: 'ia', scene: 'uso', scene_label: 'Em uso', variation_key: key, review_status: 'aprovada', approved: true, clean: false })
  const groups: PhotoGroup[] = [
    { key: 'az', name: 'Azul', kept: [photo(1, 'az'), photo(2, 'az')], off: [photo(3, 'az')] },
    { key: 'am', name: 'Amarela', kept: [photo(4, 'am'), photo(5, 'am')], off: [] }
  ]

  it('só na 1ª variação; pede confirmação se as outras já têm ordem própria; mostra o relato', async () => {
    const w = mount(PhotosCard, { props: { groups, max: 10, canEdit: true, customizedOthers: true } })
    expect(w.findAll('[data-test="fotos-aplicar-botao"]')).toHaveLength(1)
    expect(w.get('[data-test="fotos-grupo-az"]').find('[data-test="fotos-aplicar-botao"]').exists()).toBe(true)
    await w.get('[data-test="fotos-aplicar-botao"]').trigger('click')
    expect(w.emitted('apply')).toBeUndefined()
    await w.get('[data-test="fotos-aplicar-sim"]').trigger('click')
    expect(w.emitted('apply')).toEqual([[{ source: 'az', order: [1, 2], off: [3] }]])

    await w.setProps({ report: [{ slot: 'am', name: 'Amarela', matched: 2, unmatched: 1, method: 'ia', note: null }] })
    expect(w.get('[data-test="fotos-aplicar-relato"]').text()).toContain('Variação Amarela: 2 fotos casadas pela IA; 1 sem equivalente foi para o fim.')
  })

  it('produto sem variações não mostra o botão; EAN aparece como não obrigatório', () => {
    const w = mount(PhotosCard, { props: { groups: [groups[0]!], max: 10, canEdit: true } })
    expect(w.find('[data-test="fotos-aplicar-botao"]').exists()).toBe(false)
    const card = mount(ListingsCard, { props: { listings: [listing()], slots, max: 60, maxListings: 30, canEdit: true } })
    expect(card.get('[data-test="anuncios-tabela"] thead').text()).toContain('EAN por variação (não obrigatório)')
  })
})

describe('QuantityStep', () => {
  it('mesmo número mantém as linhas; mais acrescenta vazias; menos pede confirmação antes de tirar preenchidas', async () => {
    const QuantityStep = (await import('./QuantityStep.vue')).default
    const rows = [listing({ key: 'a', title: 'A' }), listing({ key: 'b', title: 'B' })]
    const w = mount(QuantityStep, { props: { listings: rows, slots, max: 30 } })
    expect((w.get('[data-test="quantidade-passo-input"]').element as HTMLInputElement).value).toBe('2')

    await w.get('form').trigger('submit')
    expect((w.emitted('confirm')!.at(-1)![0] as Listing[]).map((l) => l.title)).toEqual(['A', 'B'])

    await w.get('[data-test="quantidade-passo-input"]').setValue('4')
    await w.get('form').trigger('submit')
    expect((w.emitted('confirm')!.at(-1)![0] as Listing[]).map((l) => l.title)).toEqual(['A', 'B', '', ''])

    await w.get('[data-test="quantidade-passo-input"]').setValue('1')
    await w.get('form').trigger('submit')
    expect(w.emitted('confirm')).toHaveLength(2) // ainda não: pede confirmação
    expect(w.get('[data-test="quantidade-passo-aviso"]').text()).toContain('1 anúncio já preenchido sai')
    await w.get('form').trigger('submit')
    expect((w.emitted('confirm')!.at(-1)![0] as Listing[]).map((l) => l.title)).toEqual(['A'])
  })
})
