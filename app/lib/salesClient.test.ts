import { describe, expect, it, vi } from 'vitest'
import type { SalesFilters } from '../types/sales'
import { buildPeriodQuery, buildSalesQuery, createSalesClient } from './salesClient'

const base: SalesFilters = {
  period: '30d', from: '', to: '', status: '', stage: '', shipping: '', logistic: '', q: '',
  sort: 'date', dir: 'desc', page: 1, perPage: 50
}

describe('buildSalesQuery', () => {
  it('manda só o que foi escolhido', () => {
    expect(buildSalesQuery('acc1', base)).toEqual({
      account_id: 'acc1', sort: 'date', dir: 'desc', page: '1', per_page: '50', period: '30d'
    })
  })

  it('inclui situação, envio, logística e busca (sem espaços nas pontas)', () => {
    const query = buildSalesQuery('acc1', { ...base, stage: 'approved', status: 'paid', shipping: 'transit', logistic: 'full', q: '  SKU-1 ' })
    expect(query).toMatchObject({ stage: 'approved', status: 'paid', shipping: 'transit', logistic: 'full', q: 'SKU-1' })
  })

  it('mês escolhido manda month no lugar de period', () => {
    expect(buildPeriodQuery({ period: 'month:2026-10', from: '', to: '' })).toEqual({ month: '2026-10' })
  })

  it('período personalizado manda from/to no lugar de period', () => {
    const query = buildSalesQuery('acc1', { ...base, period: 'custom', from: '2026-09-01', to: '2026-09-30' })
    expect(query).toMatchObject({ from: '2026-09-01', to: '2026-09-30' })
    expect(query).not.toHaveProperty('period')
  })
})

describe('createSalesClient', () => {
  it('list, detail e sync usam as rotas de /api/sales', async () => {
    const api = vi.fn().mockResolvedValue({})
    const client = createSalesClient(api)

    await client.list({ account_id: 'acc1' })
    expect(api).toHaveBeenLastCalledWith('/api/sales', { query: { account_id: 'acc1' }, signal: undefined })

    await client.detail('acc1', 2000001)
    expect(api).toHaveBeenLastCalledWith('/api/sales/2000001', { query: { account_id: 'acc1' } })

    await client.detail('acc1', 2000001, { period: '7d' })
    expect(api).toHaveBeenLastCalledWith('/api/sales/2000001', { query: { account_id: 'acc1', period: '7d' } })

    await client.sync('acc1')
    expect(api).toHaveBeenLastCalledWith('/api/sales/sync', { method: 'POST', query: { account_id: 'acc1' } })
  })

  it('etiquetas: manda a escolha da conta com DC-e e lê o que saiu no cabeçalho X-Lunna-Labels', async () => {
    const blob = new Blob(['PK'])
    type Options = { body?: unknown; onResponse?: (ctx: { response: Response }) => void }
    const api = vi.fn((_path: string, options?: Options) => {
      options?.onResponse?.({ response: new Response(null, { headers: { 'X-Lunna-Labels': 'label_only' } }) })
      return Promise.resolve(blob)
    })
    const client = createSalesClient(api)

    const result = await client.shippingLabels('acc1', [1], 'zpl', 'label')
    expect(result).toEqual({ blob, labels: 'label_only' })
    expect(api.mock.calls[0]?.[1]).toMatchObject({ method: 'POST', query: { account_id: 'acc1' }, responseType: 'blob', body: { order_ids: [1], label_format: 'zpl', label_content: 'label' } })

    await client.shippingLabels('acc1', [1], 'pdf')
    expect(api.mock.calls[1]?.[1]?.body).toEqual({ order_ids: [1], label_format: 'pdf' }) // conta sem DC-e: sem a escolha
  })
})
