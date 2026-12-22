import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import type { OlistReturnPreview } from '../../types/claims'

/** Nota de devolução pelo Olist (22/12/2026): conferência, escolha de estoque (uma a uma e em lote) e resultado. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
const OlistReturnDialog = (await import('./OlistReturnDialog.vue')).default

const claim = (id: number, restock: boolean, extra: Record<string, unknown> = {}) => ({
  claim_id: id, order_id: 9000 + id, buyer: 'Ana', reason: restock ? 'comprador desistiu da compra' : 'produto chegou quebrado ou danificado',
  suggestion: { restock, why: 'motivo' }, emission: null, ready: true, problems: [], cfop: '2202', total: 100,
  sale_invoice: { id: 41, number: '002947', serie: '2', key: '3526', status: 'Emitida DANFE', cancelled: false, date: '2026-12-01' },
  items: [{ codigo: 'SKU-1', descricao: 'Secador', quantidade: 1, valor_unitario: 100 }], ...extra
})
const preview: OlistReturnPreview = {
  nature: { id: 339, name: 'Devolução de venda de terceiros', source: 'nota nº 002195' },
  claims: [claim(1, false), claim(2, true), claim(3, true, { ready: false, problems: ['a nota de venda nº 003063 está cancelada no Olist'] })] as never
}
const emission = (id: number, status: string, extra: Record<string, unknown> = {}) => ({
  id: `e${id}`, status, restock: false, number: '003100', serie: '2', access_key: '4126', sefaz_status: 'Autorizada', link: 'https://danfe',
  cfop: '2202', sale_number: '002947', sale_serie: '2', stock_status: 'estornado', amount: 100, error: null, at: '', ...extra
})

beforeEach(() => { api.mockReset(); vi.useRealTimers() })
const at = <T>(list: T[], i: number) => list[i] as T

describe('OlistReturnDialog', () => {
  it('sugere pelo motivo, atalhos em lote, emite só as prontas e acompanha até a nota sair', async () => {
    vi.useFakeTimers()
    api.mockImplementation((url: string, opts: { method?: string }) => {
      if (url.endsWith('/preview')) return Promise.resolve(preview)
      if (opts?.method === 'POST') return Promise.resolve({ results: [
        { claim_id: 1, ok: true, message: 'Emitindo no Olist…', emission: emission(1, 'processando') },
        { claim_id: 2, ok: true, message: 'Emitindo no Olist…', emission: emission(2, 'processando') }] })
      return Promise.resolve({ emissions: { 1: emission(1, 'emitida'), 2: emission(2, 'erro', { error: 'A nota nº 003101 saiu com CFOP 1202 (esperado 2202).' }) } })
    })
    const w = mount(OlistReturnDialog, { props: { accountId: 'acc', claimIds: [1, 2, 3] } })
    await flushPromises()

    expect(api).toHaveBeenCalledWith('/api/claims/olist_return_invoices/preview', { method: 'POST', query: { account_id: 'acc' }, body: { claim_ids: [1, 2, 3] } })
    expect(w.get('[data-test="olist-dev-aviso"]').text()).toContain('Devolução de venda de terceiros')
    const lines = w.findAll('[data-test="olist-dev-linha"]')
    expect(lines).toHaveLength(2)
    expect((at(lines, 0).get('[data-test="olist-dev-estoque-avariado"]').element as HTMLInputElement).checked).toBe(true)
    expect((at(lines, 1).get('[data-test="olist-dev-estoque-volta"]').element as HTMLInputElement).checked).toBe(true)
    expect(w.get('[data-test="olist-dev-bloqueadas"]').text()).toContain('cancelada no Olist')
    expect(w.get('[data-test="olist-dev-emitir"]').text()).toBe('Emitir 2 notas')

    await w.get('[data-test="olist-dev-todas-avariadas"]').trigger('click')
    await at(lines, 1).get('[data-test="olist-dev-estoque-volta"]').setValue(true)
    await w.get('[data-test="olist-dev-emitir"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/claims/olist_return_invoices', { method: 'POST', query: { account_id: 'acc' },
      body: { claims: [{ claim_id: 1, restock: false }, { claim_id: 2, restock: true }] } })
    expect(w.get('[data-test="olist-dev-resumo"]').text()).toContain('Emitindo no Olist')

    await vi.advanceTimersByTimeAsync(3100)
    await flushPromises()
    expect(w.get('[data-test="olist-dev-resumo"]').text()).toBe('1 de 2 notas emitidas')
    const results = w.findAll('[data-test="olist-dev-resultado"]')
    const ok = at(results, 0)
    const bad = at(results, 1)
    expect(ok.text()).toContain('Nota nº 003100')
    expect(ok.text()).toContain('entrada de estoque estornada (avariado)')
    expect(ok.text()).toContain('Abrir DANFE e XML')
    expect(bad.text()).toContain('CFOP 1202 (esperado 2202)')
    w.unmount()
  })
})
