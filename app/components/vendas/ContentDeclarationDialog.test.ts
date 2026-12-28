import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ContentDeclarationDialog from './ContentDeclarationDialog.vue'
import type { DceEmission, SaleRow } from '../../types/sales'

function row(id: number, shippingId: number, packId: number | null = null, cartSize = 0): SaleRow {
  return { order_id: id, pack_id: packId, cart: cartSize ? { pack_id: packId, size: cartSize, position: 1, order_ids: [] } : null, shipping: { id: shippingId, status: 'ready_to_ship', label: '', tone: 'warn', loaded: true },
    stage: { key: 'approved', label: 'Aprovado', document: 'dce', late: false, post_deadline: null, release_date: null, dce_ready: true,
      dce_deadline: '2026-12-31T10:00:00-03:00', ml_url: '' } } as unknown as SaleRow
}
const emission = (id: string, orderIds: number[], status: DceEmission['status'], extra: Partial<DceEmission> = {}): DceEmission =>
  ({ id, status, order_ids: orderIds, ml_status: null, dce_key: null, error: null, files: [], at: '', ...extra })

describe('ContentDeclarationDialog', () => {
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  it('confirma (uma DC-e por envio), emite e acompanha até o ML confirmar, com o resultado de cada envio', async () => {
    vi.useFakeTimers()
    const client = {
      contentDeclarations: vi.fn(() => Promise.resolve({ ok: true, blocked: [], carts: [
        { order_ids: [20, 21], emission: emission('e1', [20, 21], 'processando') },
        { order_ids: [2], emission: emission('e2', [2], 'processando') }] })),
      contentDeclarationStatus: vi.fn(() => Promise.resolve({ emissions: [
        emission('e1', [20, 21], 'emitida', { dce_key: '69895886', files: [{ document: 'DCE', key: '69895886', format: 'pdf' }] }),
        emission('e2', [2], 'erro', { error: 'Erro fiscal no Mercado Livre (500): x' })] }))
    }
    const w = mount(ContentDeclarationDialog, { props: { client: client as never, accountId: 'acc', rows: [row(20, 9000, 555, 2), row(21, 9000, 555, 2), row(2, 1002)] } })

    expect(w.get('[data-test="dce-confirma"]').text()).toContain('2 DC-e')
    expect(w.findAll('[data-test="dce-envio"]').map((e) => e.text())).toEqual(['Carrinho #555 com 2 vendas: será emitida 1 DC-e para as 2', 'Venda #2'])
    expect(w.find('[data-test="dce-carrinho-junto"]').exists()).toBe(false)
    expect(client.contentDeclarations).not.toHaveBeenCalled()

    await w.get('[data-test="dce-emitir"]').trigger('click')
    await flushPromises()
    expect(client.contentDeclarations).toHaveBeenCalledWith('acc', [20, 21, 2])
    expect(w.get('[data-test="dce-resumo"]').text()).toContain('Emitindo')

    await vi.advanceTimersByTimeAsync(3000)
    await flushPromises()
    expect(client.contentDeclarationStatus).toHaveBeenCalledWith('acc', [20, 21, 2])
    expect(w.get('[data-test="dce-resumo"]').text()).toBe('1 de 2 DC-e emitidas')
    expect(w.emitted('updated')).toHaveLength(1) // a lista se atualiza assim que o ML confirma
    const results = w.findAll('[data-test="dce-resultado"]')
    expect(results[0]!.text()).toContain('nº 69895886')
    expect(results[0]!.find('[data-test="dce-baixar-dce-pdf"]').exists()).toBe(true)
    expect(results[1]!.text()).toContain('Erro fiscal no Mercado Livre (500)')

    await w.get('[aria-label="Fechar"]').trigger('click')
    expect(w.emitted('close')![0]).toEqual([true])
  })

  it('alguma venda não apta: nada é emitido e mostra o motivo de cada uma', async () => {
    const blocked = { ok: false, carts: [], blocked: [{ order_id: 1, reason: 'ainda não é o dia de postar (Em aberto)' }] }
    const client = { contentDeclarations: vi.fn(() => Promise.reject(Object.assign(new Error('422'), { data: blocked }))), contentDeclarationStatus: vi.fn() }
    const w = mount(ContentDeclarationDialog, { props: { client: client as never, accountId: 'acc', rows: [row(1, 1001)] } })

    await w.get('[data-test="dce-emitir"]').trigger('click')
    await flushPromises()

    expect(w.get('[data-test="dce-bloqueado"]').text()).toContain('Nada foi emitido')
    expect(w.get('[data-test="dce-motivo"]').text()).toBe('Venda #1: ainda não é o dia de postar (Em aberto)')
    expect((w.get('[data-test="dce-emitir"]').element as HTMLButtonElement).disabled).toBe(true)
    expect(client.contentDeclarationStatus).not.toHaveBeenCalled()
    await w.get('[aria-label="Fechar"]').trigger('click')
    expect(w.emitted('close')![0]).toEqual([false])
  })
  it('marcar só uma venda do carrinho: avisa que a outra vai junto, numa DC-e só', () => {
    const client = { contentDeclarations: vi.fn(), contentDeclarationStatus: vi.fn() }
    const w = mount(ContentDeclarationDialog, { props: { client: client as never, accountId: 'acc', rows: [row(20, 9000, 555, 2)] } })
    expect(w.get('[data-test="dce-envio"]').text()).toBe('Carrinho #555 com 2 vendas: será emitida 1 DC-e para as 2')
    expect(w.get('[data-test="dce-carrinho-junto"]').text()).toContain('vão juntas')
    expect(w.get('[data-test="dce-confirma"]').text()).toContain('uma DC-e')
  })
})
