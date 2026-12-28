import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ErpInvoiceDialog from './ErpInvoiceDialog.vue'
import type { ErpInvoicePreview } from '../../types/sales'

function preview(mode: ErpInvoicePreview['mode']): ErpInvoicePreview {
  const unit = mode === 'custo' ? 15 : mode === 'outro' ? null : 30
  return {
    natures: [{ id: 55, name: 'Venda de mercadoria' }, { id: 56, name: 'Remessa' }], nature_id: 55, nature_error: null, mode,
    sales: [
      { order_id: 9001, pack_id: null, date: '2026-12-16T10:00:00Z', total: (unit ?? 0) * 2, ready: unit !== null, invoice: null,
        problems: unit === null ? ['SKU-1: informe o valor'] : [],
        buyer: { name: 'Ana Souza', doc: '12345678909', doc_type: 'CPF', address: { street: 'Rua A', number: '10', complement: null, district: 'Centro', city: 'Campinas', uf: 'SP', cep: '13010000' } },
        items: [{ item_id: 'MLB1', sku: 'SKU-1', title: 'Stick BR01', quantity: 2, sale_unit: 30, cost_unit: 15, unit }] },
      { order_id: 9002, pack_id: null, date: '2026-12-16T11:00:00Z', total: 40, ready: false, invoice: null, problems: ['SEM-ERP: SKU não encontrado no ERP'],
        buyer: { name: 'Bia', doc: '1', doc_type: 'CPF', address: { street: 'Rua B', number: '1', complement: null, district: null, city: 'X', uf: 'MG', cep: '1' } },
        items: [{ item_id: 'MLB2', sku: 'SEM-ERP', title: 'Outro', quantity: 1, sale_unit: 40, cost_unit: null, unit: 40 }] }
    ]
  }
}

describe('ErpInvoiceDialog', () => {
  it('valor da venda por padrão; outro valor item a item; emite só as vendas prontas e mostra o resultado', async () => {
    const client = {
      erpInvoicePreview: vi.fn((_a: string, _ids: number[], mode: ErpInvoicePreview['mode']) => Promise.resolve(preview(mode))),
      erpInvoiceEmit: vi.fn(() => Promise.resolve({ results: [{ order_id: 9001, ok: true, message: 'Nota nº 321 emitida (Autorizada).',
        invoice: { id: 'x', status: 'emitida' as const, number: 321, serie: 1, access_key: '3526', sefaz_status: 'Autorizada', link: 'https://danfe', erp_order_number: '1500', amount: 25, value_mode: 'outro' as const, error: null, at: '' } }] }))
    }
    const w = mount(ErpInvoiceDialog, { props: { client: client as never, accountId: 'acc', accountName: 'MANUORTIZ', orderIds: [9001, 9002] } })
    await flushPromises()

    expect(client.erpInvoicePreview).toHaveBeenCalledWith('acc', [9001, 9002], 'venda')
    expect(w.get('[data-test="nf-aviso-pedido"]').text()).toContain('Saída MANUORTIZ')
    expect(w.get('[data-test="nf-emitir"]').text()).toBe('Emitir 1 nota')
    expect(w.text()).toContain('SKU não encontrado no ERP')

    await w.get('[data-test="nf-modo-outro"]').setValue(true)
    await flushPromises()
    const input = w.get('[data-test="nf-valor-item"]')
    expect((input.element as HTMLInputElement).value).toBe('30,00')
    await input.setValue('12,50')
    expect(w.text()).toContain('25,00')

    await w.get('[data-test="nf-emitir"]').trigger('click')
    await flushPromises()
    expect(client.erpInvoiceEmit).toHaveBeenCalledWith('acc', [9001], 'outro', 55, { 9001: { MLB1: '12,50' } })
    expect(w.get('[data-test="nf-resumo"]').text()).toBe('1 de 1 nota emitida')
    expect(w.get('[data-test="nf-resultado"]').text()).toContain('Abrir DANFE e XML')
  })
  it('carrinho: mostra que será 1 nota com os produtos das vendas do carrinho', async () => {
    const cart = { natures: [{ id: 55, name: 'Venda' }], nature_id: 55, nature_error: null, mode: 'venda' as const,
      sales: [{ order_id: 9001, order_ids: [9001, 9003], pack_id: 555, date: '2026-12-16T10:00:00Z', total: 85, ready: true, invoice: null, problems: [],
        buyer: { name: 'Ana', doc: '1', doc_type: 'CPF', address: { street: 'Rua A', number: '1', complement: null, district: null, city: 'X', uf: 'SP', cep: '1' } },
        items: [{ key: '9001:MLB1', order_id: 9001, item_id: 'MLB1', sku: 'SKU-1', title: 'Stick BR33', quantity: 1, sale_unit: 30, cost_unit: 15, unit: 30 },
          { key: '9003:MLB1', order_id: 9003, item_id: 'MLB1', sku: 'SKU-2', title: 'Stick BR49', quantity: 1, sale_unit: 25, cost_unit: 10, unit: 25 }] }] }
    const client = { erpInvoicePreview: vi.fn(() => Promise.resolve(cart)), erpInvoiceEmit: vi.fn() }
    const w = mount(ErpInvoiceDialog, { props: { client: client as never, accountId: 'acc', accountName: 'LOJA', orderIds: [9003] } })
    await flushPromises()

    expect(w.get('[data-test="nf-carrinho"]').text()).toBe('Carrinho com 2 vendas: será emitida 1 nota com 2 produtos')
    expect(w.get('[data-test="nf-venda"]').text()).toContain('Carrinho #555 · vendas 9001, 9003')
    expect(w.get('[data-test="nf-emitir"]').text()).toBe('Emitir 1 nota')

    await w.get('[data-test="nf-modo-outro"]').setValue(true)
    await flushPromises()
    expect(w.findAll('[data-test="nf-valor-item"]').map((i) => (i.element as HTMLInputElement).value)).toEqual(['30,00', '25,00'])
  })
  it('NF-e e DC-e: uma confirmação, emite a nota e em seguida a DC-e; resultados separados; nota com erro fica sem DC-e', async () => {
    vi.useFakeTimers()
    const sale = (id: number, sku: string) => ({ order_id: id, pack_id: null, date: '2026-12-16T10:00:00Z', total: 30, ready: true, invoice: null, problems: [],
      buyer: { name: 'Ana', doc: '1', doc_type: 'CPF', address: { street: 'Rua A', number: '1', complement: null, district: null, city: 'X', uf: 'SP', cep: '1' } },
      items: [{ key: `${id}:MLB1`, order_id: id, item_id: 'MLB1', sku, title: 'Stick', quantity: 1, sale_unit: 30, cost_unit: 15, unit: 30 }] })
    const client = {
      erpInvoicePreview: vi.fn(() => Promise.resolve({ natures: [{ id: 55, name: 'Venda' }], nature_id: 55, nature_error: null, mode: 'venda' as const, sales: [sale(1, 'A'), sale(2, 'B')] })),
      erpInvoiceEmit: vi.fn(() => Promise.resolve({ results: [
        { order_id: 1, order_ids: [1], ok: true, message: 'Nota nº 3512 emitida (Autorizada).', invoice: null },
        { order_id: 2, order_ids: [2], ok: false, message: 'O ERP recusou: SKU inativo', invoice: null }] })),
      contentDeclarations: vi.fn(() => Promise.resolve({ ok: true, blocked: [], carts: [{ order_ids: [1], emission: { id: 'e1', status: 'processando', order_ids: [1], ml_status: null, dce_key: null, error: null, files: [], at: '' } }] })),
      contentDeclarationStatus: vi.fn(() => Promise.resolve({ emissions: [{ id: 'e1', status: 'emitida', order_ids: [1], ml_status: 'COVERED', dce_key: '70360514', error: null, files: [], at: '' }] }))
    }
    const w = mount(ErpInvoiceDialog, { props: { client: client as never, accountId: 'acc', accountName: 'MANUORTIZ', orderIds: [1, 2], withDce: true } })
    await flushPromises()

    expect(w.get('h2').text()).toBe('Emitir NF-e e DC-e')
    expect(w.get('[data-test="nfdce-aviso"]').text()).toContain('não dá para desfazer')
    expect(w.get('[data-test="nf-emitir"]').text()).toBe('Emitir 2 notas e DC-e')

    await w.get('[data-test="nf-emitir"]').trigger('click')
    await flushPromises()
    expect(client.contentDeclarations).toHaveBeenCalledWith('acc', [1]) // a venda 2 (nota com erro) fica sem DC-e
    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()

    const dce = w.findAll('[data-test="nfdce-dce-resultado"]').map((e) => e.text())
    expect(dce[0]).toContain('DC-e emitida · nº 70360514')
    expect(dce[1]).toContain('DC-e não emitida, porque a nota deu erro')
    expect(w.findAll('[data-test="nf-resultado"]').map((e) => e.text())[1]).toContain('SKU inativo')
    expect(w.emitted('updated')).toHaveLength(1)
    vi.useRealTimers()
  })
})
