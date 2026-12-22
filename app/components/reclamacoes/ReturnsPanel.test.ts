import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../stores/session'

/** Nota de devolução automática (22/12/2026): emitir nota → Lunna confere sozinho; achada, sai de Sem nota com aviso. */
const api = vi.fn()
const toast = { success: vi.fn(), error: vi.fn() }
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.mock('../../composables/useToast', () => ({ useToast: () => toast }))

const ReturnsPanel = (await import('./ReturnsPanel.vue')).default
const row = (id: number, invoice: Record<string, unknown>) => ({
  claim_id: id, order_id: 2000000000 + id, opened_at: '2026-12-01T10:00:00Z', claim_status: 'closed', closed_at: '2026-12-10T10:00:00Z',
  status: { key: 'devolvido', label: 'Devolvido', tone: 'ok', raw: 'delivered' }, reason: 'Não quero mais', reason_code: null, buyer: 'Ana',
  item: null, order_total: 100, logistic: 'Full', refund: { key: null, label: null, amount: 100, paid: null }, tracking: null, money: null,
  affects_reputation: false, coverage: null, costs: { items: [], total: 0, notes: [], statement: [] }, tab: 'sem_custo', link: null, return_invoice: invoice
})
const semNota = (id: number, extra: Record<string, unknown> = {}) => row(id, { state: 'sem_nota', label: 'SEM NOTA', emit_link: `https://www.mercadolivre.com.br/vendas/${2000000000 + id}/detalhe`, ...extra })
const data = (rows: ReturnType<typeof row>[]) => ({
  tabs: { expiradas: [], sem_custo: rows, com_custos: [], em_andamento: [], sem_nota: rows.filter((r) => r.return_invoice.state === 'sem_nota') },
  summary: { counts: { expiradas: 0, sem_custo: rows.length, com_custos: 0, em_andamento: 0, sem_nota: 0 }, total_cost: 0, by_kind: {}, by_reason: [], refunded_total: 0, no_billing: 0 },
  billing: { synced_at: null, periods: [] }
})

beforeEach(() => {
  setActivePinia(createPinia())
  useSessionStore().selectedAccountId = 'acc'
  api.mockReset(); api.mockResolvedValue({ ok: true }); toast.success.mockReset()
})

async function openSemNota(rows: ReturnType<typeof row>[]) {
  const w = mount(ReturnsPanel, { props: { data: data(rows) as never, loading: false }, global: { stubs: { LogisticBadge: true } } })
  await w.get('[data-test="guia-devolucoes-sem_nota"]').trigger('click')
  return w
}

describe('ReturnsPanel', () => {
  it('emitir nota abre a venda no ML, pede a conferência e mostra Conferindo…; achada a nota, avisa o número', async () => {
    const w = await openSemNota([semNota(1)])
    const link = w.get('[data-test="emitir-nota"]')
    expect(link.attributes()).toMatchObject({ href: 'https://www.mercadolivre.com.br/vendas/2000000001/detalhe', target: '_blank' })
    expect(w.find('[data-test="nota-conferindo"]').exists()).toBe(false)
    await link.trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/claims/1/return_invoice_watch', { method: 'POST', query: { account_id: 'acc' } })
    expect(w.get('[data-test="nota-conferindo"]').text()).toBe('Conferindo…')
    expect(w.get('[data-test="nota-emitida"]').text()).toBe('já emiti')

    await w.setProps({ data: data([row(1, { state: 'com_nota', label: '026382-1', number: '026382', source: 'ml' })]) as never })
    expect(toast.success).toHaveBeenCalledWith('Nota de devolução nº 026382 detectada. A devolução saiu de Sem nota de devolução.')
    expect(w.findAll('[data-test="devolucao-linha"]')).toHaveLength(0)
    w.unmount()
  })

  it('emitir em sequência: cada clique abre a próxima venda selecionada e confere a nota dela', async () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const w = await openSemNota([semNota(1), semNota(2), semNota(3)])
    await w.get('[data-test="selecionar-todas"]').trigger('click')
    expect(w.get('[data-test="abrir-proxima"]').text()).toBe('Emitir em sequência: abrir 1 de 3')
    await w.get('[data-test="abrir-proxima"]').trigger('click')
    await w.get('[data-test="abrir-proxima"]').trigger('click')
    expect(open).toHaveBeenNthCalledWith(2, 'https://www.mercadolivre.com.br/vendas/2000000002/detalhe', '_blank', 'noopener')
    expect(w.get('[data-test="abrir-proxima"]').text()).toBe('Emitir em sequência: abrir 3 de 3')
    await w.get('[data-test="abrir-proxima"]').trigger('click')
    expect(w.get('[data-test="abrir-proxima"]').text()).toBe('Todas as 3 abertas')
    expect(api).toHaveBeenCalledTimes(3)
    open.mockRestore()
    w.unmount()
  })

  it('a conferência que terminou sem achar a nota avisa que o Lunna confere de novo', async () => {
    const w = await openSemNota([semNota(1, { watch_at: '2026-12-22T03:00:00Z', watching: false })])
    expect(w.text()).toContain('ainda não encontrada · confere de novo a cada 30 min')
    w.unmount()
  })

  it('Agência e Flex: emitir pelo Olist (um a um ou em lote); emitindo e falha aparecem na linha; sem token, o aviso', async () => {
    const olist = (id: number, extra: Record<string, unknown> = {}) =>
      row(id, { state: 'sem_nota', label: 'SEM NOTA', emit_link: null, olist: { available: true, emission: null, ...extra } })
    const w = await openSemNota([olist(1), olist(2, { emission: { status: 'processando' } }), olist(3, { emission: { status: 'erro', error: 'CFOP' } }),
      row(4, { state: 'sem_nota', label: 'SEM NOTA', emit_link: null, olist: { available: false, emission: null } })])
    expect(w.find('[data-test="emitir-sequencia"]').exists()).toBe(false) // nenhuma do Full
    expect(w.findAll('[data-test="olist-emitir"]').map((b) => b.text())).toEqual(['Emitir nota', 'Tentar de novo'])
    expect(w.get('[data-test="olist-emitindo"]').text()).toBe('Emitindo no Olist…')
    expect(w.get('[data-test="olist-erro"]').text()).toBe('a última emissão falhou')
    expect(w.get('[data-test="olist-sem-token"]').text()).toContain('token v2')

    await w.get('[data-test="olist-selecionar-todas"]').trigger('click')
    expect(w.get('[data-test="olist-emitir-lote"]').text()).toBe('Emitir 2 notas no Olist') // a que está emitindo fica de fora
    api.mockResolvedValue({ nature: { id: null, name: 'Devolução de venda', source: 'padrão' }, claims: [] })
    await w.get('[data-test="olist-emitir-lote"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/claims/olist_return_invoices/preview', expect.objectContaining({ body: { claim_ids: [1, 3] } }))
    expect(w.find('[data-test="olist-devolucao-dialog"]').exists()).toBe(true)
    w.unmount()
  })
})
