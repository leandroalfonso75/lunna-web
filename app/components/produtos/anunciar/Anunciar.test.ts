import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import ChannelPicker from './ChannelPicker.vue'
import ListingsCard from './ListingsCard.vue'
import PublishConfirmDialog from './PublishConfirmDialog.vue'
import { normTitle, resizeListings, rowIssues, titleMax, type Listing, type PublicationData, type Slot } from '../../../lib/catalogPublications'

/** "Anunciar / Publicar" (30/11/2026): canal, tabela de anúncios, planilha e confirmação. */
const slots: Slot[] = [
  { key: 'v127', name: '127V', sku: 'SEC-127', gtin: '7891000000014', stock: 5, cost: 60, photos: 2, cover_id: 1 },
  { key: 'v220', name: '220V', sku: 'SEC-220', gtin: '7891000000021', stock: 3, cost: 60, photos: 1, cover_id: 1 }
]
const listing = (over: Partial<Listing> = {}): Listing => ({ key: 'a', title: 'Secador Turbo', price: 199.9, type: 'classico', eans: { v127: '7891000000014', v220: '7891000000021' }, ...over })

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
  it('resume os anúncios, os itens no ML e a promoção com o preço final', async () => {
    const data = {
      account_id: 'x', category: { id: 'MLB1', name: 'Secadores', path: 'Beleza › Secadores' }, listings: [listing(), listing({ key: 'b', title: 'Outro', type: 'premium', price: 219.9 })],
      description: '', technical_sheet: [], ml_attributes: {}, variation_attributes: {}, package: { width: 1, height: 1, length: 1, weight: 1, extra: false, final: {} },
      shipping: { free: true, flex: false, pickup: false }, warranty: { type: 'fabrica', time: 12, unit: 'meses' }, regulatory: { anvisa: '', anvisa_na: true, conama: '', conama_na: true },
      promotion: { active: true, percent: 10, start: '2026-12-01', new_campaign: false, end: null }, notes: ''
    } as PublicationData
    const w = mount(PublishConfirmDialog, { props: { data, slots, account: 'LOJA', userProducts: true } })
    expect(w.text()).toContain('Serão criados 2 anúncios com 2 variações cada (4 itens no Mercado Livre')
    expect(w.text()).toMatch(/R\$\s179,91/)
    expect(w.text()).toMatch(/R\$\s197,91/)
    expect(w.text()).toContain('nada é criado')
    await w.get('[data-test="publicar-confirmar"]').trigger('click')
    expect(w.emitted('confirm')).toHaveLength(1)
  })
})
