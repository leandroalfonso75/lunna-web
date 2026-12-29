import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../stores/session'

/** "Montar envio Full" (16/12/2026): ajustes recalculam na API; "Enviar" editável recalcula o resumo na tela. */
const row = (sku: string, over = {}) => ({ item_id: `MLB-${sku}`, group: 'Stick', title: `Stick ${sku}`, sku, thumbnail: null, status: 'active', logistic_type: null,
  sales_period: 3, sales_30d: 3, sales_60d: 3, per_day: 0.1, full_stock: 0, in_transit: 0, available: 10, suggested: 3, send: 3, missing: 0, unit_cost: 10, tags: ['enviar'], ...over })
const inbound = { id: 'in1', reference: 'Envio 77', status: 'a_caminho', sent_at: '2026-12-20T12:00:00-03:00', checked_at: null, units: 12, received: 2, in_transit: 10, lines: [] }
const apiDefault = async (url: string, _opts: Record<string, unknown>) => (url === '/api/full_plan/candidates'
  ? { candidates: [{ item_id: 'MLB-S', family_id: 'F1', title: 'Stick', sku: null, thumbnail: null, variations: 50, sales_period: 65, full_stock: 0, in_transit: 10, available: 900, suggested: 44, missing: 30, full_status: 'nunca', catalog: null },
      { item_id: 'MLB-E', family_id: 'F9', title: 'Escova', sku: null, thumbnail: null, variations: 1, sales_period: 34, full_stock: 11, in_transit: 0, available: 128, suggested: 23, missing: 0, full_status: 'full', catalog_and_traditional: true,
        catalog: { item_id: 'MLB-EC', status: 'perdendo', price: 329.8, price_to_win: 248, winner_price: 251.9,
          url: 'https://www.mercadolivre.com.br/p/MLB36730116' } }] }
  : url === '/api/full_inbounds'
  ? (_opts?.method === 'POST' ? inbound : { inbounds: [inbound] })
  : url === '/api/full_inbounds/parse'
  ? { files: [{ name: 'Inbound-85194775-preparation-instructions.pdf', reference: '85194775', total: 285, sum: 285, total_ok: true, already: null,
      lines: [{ inventory_id: 'DMDQ80149', sku: 'LS-SC13-BIV-DIF', title: 'Kit', quantity: 60, item_id: 'MLB-S', item_title: 'Stick' }, { inventory_id: 'ZZZZ00000', sku: 'X', title: 'Outro', quantity: 225, item_id: null, item_title: null }] },
    { name: 'velho.pdf', reference: '77', total: 3, sum: 3, total_ok: true, already: { id: 'old' }, lines: [] }] }
  : url.startsWith('/api/full_inbounds/')
  ? { ...inbound, status: 'recebido' }
  : url === '/api/full_plan/search'
  ? { results: [{ item_id: 'MLB-X', family_id: 'F2', title: 'Escova', sku: null, thumbnail: null, variations: 3 }] }
  : url === '/api/full_plan'
  ? { stock_source: 'erp', summary: {}, rows: [row('A', { in_transit: 4, tags: ['enviar', 'a_caminho'], full_status: 'ja_esteve', listings: [{ item_id: 'MLB-A', title: 'Stick A', catalog: false }, { item_id: 'MLB-AC', title: 'Stick A cat', catalog: true }] }), row('B', { suggested: 2, send: 2, missing: 4, available: 2, tags: ['enviar', 'falta'] }), row('C', { sales_period: 0, suggested: 0, send: 0, tags: ['sem_venda'] })] }
  : new Blob(['x']))
const api = vi.fn(apiDefault)
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))
vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))
const FullPlanPanel = (await import('./FullPlanPanel.vue')).default

describe('FullPlanPanel', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    const s = useSessionStore()
    s.setAccounts([{ id: 'acc', seller_id: 1, nickname: 'LOJA', status: 'active' } as never])
    api.mockClear()
  })

  it('carrega com os ajustes, recalcula ao mudar, edita "Enviar" e baixa a planilha com o ajustado', async () => {
    const w = mount(FullPlanPanel, { props: { itemIds: ['MLB-A'] } })
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/full_plan', { method: 'POST', query: { account_id: 'acc' }, body: { item_ids: ['MLB-A'], cover_days: 30, base_days: 30, zero_sales: 'skip' } })
    expect(w.get('[data-test="envio-full-unidades"]').text()).toBe('5')

    await w.get('[data-test="envio-full-cobrir-45"]').trigger('click')
    await flushPromises()
    expect(api.mock.calls.at(-1)![1]).toMatchObject({ body: { cover_days: 45 } })

    await w.get('[data-test="envio-full-enviar-A"]').setValue('7')
    expect(w.get('[data-test="envio-full-unidades"]').text()).toBe('9')
    // enviar menos por escolha não vira "falta comprar" (16/12/2026): a falta é só o que o estoque não cobre
    await w.get('[data-test="envio-full-enviar-B"]').setValue('1')
    expect(w.get('[data-test="envio-full-resumo"]').text()).toContain('Falta comprar4')
    expect(w.get('[data-test="envio-full-linha-B"]').text()).toContain('ajustado (sugestão 2)')
    await w.get('[data-test="envio-full-filtro-sem_venda"]').trigger('click')
    expect(w.findAll('[data-test^="envio-full-linha-"]').map((x) => x.attributes('data-test'))).toEqual(['envio-full-linha-C'])

    await w.get('[data-test="envio-full-planilha"]').trigger('click')
    await flushPromises()
    const call = api.mock.calls.find((c) => c[0] === '/api/full_plan/sheet')!
    expect((call[1] as { body: { rows: { sku: string; send: number }[] } }).body.rows.find((r) => r.sku === 'A')!.send).toBe(7)
  })
  it('sem anúncios marcados: passo 1 lista os com sugestão; escolhe, adiciona outro por código, Avançar e Voltar', async () => {
    const w = mount(FullPlanPanel, { props: { itemIds: [], accountId: 'acc' } })
    await flushPromises()
    await w.get('[data-test="envio-full-caminho-nao"]').trigger('click')
    expect(api).toHaveBeenCalledWith('/api/full_plan/candidates', { query: { account_id: 'acc' } })
    expect(w.find('[data-test="envio-full-passo1"]').exists()).toBe(true)
    expect(w.get('[data-test="envio-full-avancar"]').attributes('disabled')).toBeDefined()
    await w.get('[data-test="envio-full-candidato-MLB-S"]').trigger('click')

    await w.get('[data-test="envio-full-adicionar-abrir"]').trigger('click')
    await w.get('[data-test="envio-full-busca"]').setValue('escova')
    await new Promise((r) => setTimeout(r, 400))
    await flushPromises()
    await w.get('[data-test="envio-full-resultado"]').trigger('click')
    expect(w.get('[data-test="envio-full-avancar"]').text()).toContain('2 anúncios')

    await w.get('[data-test="envio-full-avancar"]').trigger('click')
    await flushPromises()
    expect(api.mock.calls.at(-1)![1]).toMatchObject({ body: { item_ids: ['MLB-S', 'MLB-X'] } })
    expect(w.findAll('[data-test="envio-full-anuncio"]')).toHaveLength(2)

    await w.get('[data-test="envio-full-voltar"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="envio-full-passo1"]').exists()).toBe(true)
    expect(w.get('[data-test="envio-full-avancar"]').text()).toContain('2 anúncios') // a seleção continua
  })

  it('passo 2: exclui variações (somem do resumo, da planilha e do registro), desfaz, e exclui o anúncio inteiro', async () => {
    const fam = (sku: string, over = {}) => row(sku, { family_id: 'F1', ...over })
    api.mockImplementation(async (url: string) => (url === '/api/full_plan'
      ? { stock_source: 'erp', summary: {}, rows: [fam('A'), fam('B', { send: 2 }), fam('C', { send: 1 })] }
      : url === '/api/full_inbounds' ? { inbounds: [] } : new Blob(['x'])) as never)
    const w = mount(FullPlanPanel, { props: { itemIds: ['MLB-A'], accountId: 'acc' } })
    await flushPromises()
    expect(w.get('[data-test="envio-full-unidades"]').text()).toBe('6')
    await w.get('[data-test="envio-full-enviar-A"]').setValue('5')
    await w.get('[data-test="envio-full-excluir-B"]').trigger('click')
    expect(w.find('[data-test="envio-full-linha-B"]').exists()).toBe(false)
    expect(w.get('[data-test="envio-full-unidades"]').text()).toBe('6')
    expect(w.get('[data-test="envio-full-restaurar"]').text()).toContain('1 excluída')

    await w.get('[data-test="envio-full-planilha"]').trigger('click')
    await flushPromises()
    const sheet = api.mock.calls.find((c) => c[0] === '/api/full_plan/sheet')!
    expect((sheet[1] as { body: { rows: { sku: string }[] } }).body.rows.map((r) => r.sku)).toEqual(['A', 'C'])
    await w.get('[data-test="envio-full-registrar"]').trigger('click')
    await w.get('[data-test="envio-full-registrar-confirmar"]').trigger('click')
    await flushPromises()
    const post = api.mock.calls.find((c) => c[0] === '/api/full_inbounds' && (c[1] as { method?: string })?.method === 'POST')!
    expect((post[1] as { body: { lines: unknown[] } }).body.lines).toEqual([{ item_id: 'MLB-A', quantity: 5 }, { item_id: 'MLB-C', quantity: 1 }])

    await w.get('[data-test="envio-full-restaurar"]').trigger('click')
    expect(w.find('[data-test="envio-full-linha-B"]').exists()).toBe(true)

    // excluir todas as variações tira o anúncio do plano
    for (const sku of ['A', 'B', 'C']) await w.get(`[data-test="envio-full-excluir-${sku}"]`).trigger('click')
    await flushPromises()
    expect(w.findAll('[data-test="envio-full-anuncio"]')).toHaveLength(0)
    expect(w.findAll('[data-test="envio-full-grupo"]')).toHaveLength(0)
    api.mockImplementation(apiDefault)
  })

  it('passo 2: "Excluir anúncio" tira o anúncio do plano e, ao voltar, ele fica desmarcado no passo 1', async () => {
    api.mockImplementation((async (url: string, o: Record<string, unknown>) => (url === '/api/full_plan'
      ? { stock_source: 'erp', summary: {}, rows: [row('A', { family_id: 'F1' }), row('E', { family_id: 'F9', group: 'Escova' })]
        .filter((r) => (o as { body: { item_ids: string[] } }).body.item_ids.includes((r as { family_id?: string }).family_id === 'F1' ? 'MLB-S' : 'MLB-E')) }
      : apiDefault(url, o))) as never)
    const w = mount(FullPlanPanel, { props: { itemIds: [], accountId: 'acc' } })
    await flushPromises()
    await w.get('[data-test="envio-full-caminho-nao"]').trigger('click')
    await w.get('[data-test="envio-full-candidato-MLB-S"]').trigger('click')
    await w.get('[data-test="envio-full-candidato-MLB-E"]').trigger('click')
    await w.get('[data-test="envio-full-avancar"]').trigger('click')
    await flushPromises()
    expect(w.findAll('[data-test="envio-full-anuncio"]')).toHaveLength(2)
    api.mockClear()
    await w.get('[data-test="envio-full-excluir-anuncio"]').trigger('click')
    await flushPromises()
    expect(w.findAll('[data-test="envio-full-anuncio"]').map((x) => x.text())).toEqual([expect.stringContaining('Escova')])
    expect(api.mock.calls.find((c) => c[0] === '/api/full_plan')![1]).toMatchObject({ body: { item_ids: ['MLB-E'] } })
    await w.get('[data-test="envio-full-voltar"]').trigger('click')
    expect(w.get('[data-test="envio-full-avancar"]').text()).toContain('1 anúncio')
    expect(w.get('[data-test="envio-full-candidato-MLB-S"]').classes()).not.toContain('bg-primary-soft')
    api.mockImplementation(apiDefault)
  })

  it('"A caminho": mostra a coluna e os envios, registra o envio montado e fecha um envio à mão', async () => {
    const w = mount(FullPlanPanel, { props: { itemIds: [], accountId: 'acc' } })
    await flushPromises()
    await w.get('[data-test="envio-full-caminho-nao"]').trigger('click')
    expect(w.get('[data-test="envio-full-passo1"]').text()).toContain('A caminho')
    expect(w.get('[data-test="envio-full-candidato-MLB-S"]').findAll('td').map((t) => t.text())).toContain('10')
    expect(w.get('[data-test="envio-full-a-caminho"]').text()).toContain('10 unidades a caminho do Full em 1 envio')
    await w.get('[data-test="envio-full-a-caminho-ver"]').trigger('click')
    expect(w.get('[data-test="envio-full-inbound-in1"]').text()).toContain('Envio 77')
    await w.get('[data-test="envio-full-inbound-in1"]').findAll('button').find((b) => b.text() === 'já chegou')!.trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/full_inbounds/in1', { method: 'PATCH', query: { account_id: 'acc' }, body: { status: 'recebido' } })

    await w.get('[data-test="envio-full-candidato-MLB-S"]').trigger('click')
    await w.get('[data-test="envio-full-avancar"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="envio-full-linha-A"]').text()).toContain('4 a caminho')
    await w.get('[data-test="envio-full-registrar"]').trigger('click')
    await w.get('[data-test="envio-full-registrar-numero"]').setValue('Envio 88')
    await w.get('[data-test="envio-full-registrar-data"]').setValue('2026-12-26')
    await w.get('[data-test="envio-full-registrar-confirmar"]').trigger('click')
    await flushPromises()
    const post = api.mock.calls.find((c) => c[0] === '/api/full_inbounds' && (c[1] as { method?: string })?.method === 'POST')!
    expect(post[1]).toMatchObject({ body: { reference: 'Envio 88', sent_at: '2026-12-26T12:00:00-03:00', lines: [{ item_id: 'MLB-A', quantity: 3 }, { item_id: 'MLB-B', quantity: 2 }] } })
  })

  it('antes do passo 1: "envio a caminho?" — anexa o PDF do ML, mostra a prévia e registra com número e entrada prevista', async () => {
    const w = mount(FullPlanPanel, { props: { itemIds: [], accountId: 'acc' } })
    await flushPromises()
    expect(w.get('[data-test="envio-full-caminho"]').text()).toContain('Você tem envio a caminho? Se sim, anexe o arquivo dos produtos gerado pelo Mercado Livre')
    expect(w.get('[data-test="envio-full-caminho-registrados"]').text()).toContain('Envio #Envio 77') // já registrados aparecem aqui
    await w.get('[data-test="envio-full-caminho-sim"]').trigger('click')
    const input = w.get('[data-test="envio-full-caminho-arquivo"]')
    const file = new File(['%PDF'], 'Inbound-85194775-preparation-instructions.pdf', { type: 'application/pdf' })
    Object.defineProperty(input.element, 'files', { value: [file], configurable: true })
    await input.trigger('change')
    await flushPromises()
    const call = api.mock.calls.find((c) => c[0] === '/api/full_inbounds/parse')!
    expect((call[1] as { body: FormData }).body.getAll('files[]')).toHaveLength(1)
    const prev = w.get('[data-test="envio-full-previa-85194775"]')
    expect(prev.text()).toContain('2 produtos · 285 unidades')
    expect(prev.text()).toContain('não encontrado nesta conta')
    expect(prev.text()).toContain('60 unidades reconhecidas')
    expect(w.get('[data-test="envio-full-previa-77"]').text()).toContain('já registrado')
    await prev.get('[data-test="envio-full-previa-data"]').setValue('2027-01-04')
    expect(w.get('[data-test="envio-full-caminho-registrar"]').text()).toContain('Registrar envio e continuar')
    await w.get('[data-test="envio-full-caminho-registrar"]').trigger('click')
    await flushPromises()
    const posts = api.mock.calls.filter((c) => c[0] === '/api/full_inbounds' && (c[1] as { method?: string })?.method === 'POST')
    expect(posts).toHaveLength(1)
    expect(posts[0]![1]).toMatchObject({ body: { reference: '85194775', expected_at: '2027-01-04', lines: [{ item_id: 'MLB-S', inventory_id: 'DMDQ80149', quantity: 60 }] } })
    expect(w.find('[data-test="envio-full-passo1"]').exists()).toBe(true)
  })

  it('selos: ícone do Full ou "Sem envio Full", catálogo ganhando/perdendo com preço para ganhar, tradicional + catálogo', async () => {
    const w = mount(FullPlanPanel, { props: { itemIds: [], accountId: 'acc' } })
    await flushPromises()
    await w.get('[data-test="envio-full-caminho-nao"]').trigger('click')
    expect(w.get('[data-test="envio-full-candidato-MLB-S"]').find('[data-test="selo-sem-full"]').text()).toBe('Sem envio Full')
    const esc = w.get('[data-test="envio-full-candidato-MLB-E"]')
    expect(esc.find('[data-test="selo-full"]').attributes('title')).toBe('No Full hoje')
    expect(esc.get('[data-test="selo-catalogo"]').text()).toMatch(/Perdendo catálogo · preço para ganhar R\$\s?248,00/)
    const ver = esc.get('[data-test="ver-catalogo"]')
    expect(ver.attributes('href')).toBe('https://www.mercadolivre.com.br/p/MLB36730116')
    expect(ver.attributes('target')).toBe('_blank')
    expect(esc.text()).toContain('tradicional + catálogo')

    await w.get('[data-test="envio-full-candidato-MLB-S"]').trigger('click')
    await w.get('[data-test="envio-full-avancar"]').trigger('click')
    await flushPromises()
    const a = w.get('[data-test="envio-full-linha-A"]')
    expect(a.find('[data-test="selo-full"]').attributes('title')).toBe('Já teve envio, hoje fora do Full')
    expect(a.text()).toContain('tradicional + catálogo (MLB-AC)')
  })
})
