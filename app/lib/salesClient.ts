import type { ContentDeclarationResult, DceEmission, ErpInvoiceMode, LabelContent, LabelFormat, LabelsOutcome, ShippingLabelsPreview, ErpInvoicePreview, ErpInvoiceResult, SaleDetail, SalesFilters, SalesResponse } from '../types/sales'

type ApiFn = (path: string, options?: Record<string, unknown>) => Promise<any>

/** Monta os parâmetros de `GET /api/sales` a partir dos filtros da tela (só envia o que foi escolhido). */
export function buildSalesQuery(accountId: string, f: SalesFilters): Record<string, string> {
  const query: Record<string, string> = { account_id: accountId, sort: f.sort, dir: f.dir, page: String(f.page), per_page: String(f.perPage) }
  Object.assign(query, buildPeriodQuery(f))
  if (f.stage) query.stage = f.stage
  if (f.status) query.status = f.status
  if (f.shipping) query.shipping = f.shipping
  if (f.logistic) query.logistic = f.logistic
  if (f.q.trim()) query.q = f.q.trim()
  return query
}

/** Período da tela (`period` ou `from`/`to`): o detalhe usa o mesmo, porque o rateio do custo de Ads depende dele. */
export function buildPeriodQuery(f: Pick<SalesFilters, 'period' | 'from' | 'to'>): Record<string, string> {
  if (f.period.startsWith('month:')) return { month: f.period.slice(6) }
  return f.period === 'custom' && f.from && f.to ? { from: f.from, to: f.to } : { period: f.period }
}

/** Leituras da seção Vendas (`/api/sales`). Sem composables do Nuxt, para testar direto. */
export function createSalesClient(api: ApiFn) {
  return {
    list(params: Record<string, string>, options: { signal?: AbortSignal } = {}): Promise<SalesResponse> {
      return api('/api/sales', { query: params, signal: options.signal })
    },
    detail(accountId: string, orderId: number, period: Record<string, string> = {}): Promise<SaleDetail> {
      return api(`/api/sales/${orderId}`, { query: { account_id: accountId, ...period } })
    },
    /** Baixa de novo os últimos 3 meses (pedidos + envios). Só administradores. */
    sync(accountId: string): Promise<{ queued: boolean }> {
      return api('/api/sales/sync', { method: 'POST', query: { account_id: accountId } })
    },
    /** Nota fiscal no ERP: conferência (destinatário, itens e valores no modo escolhido, o que falta, naturezas). */
    erpInvoicePreview(accountId: string, orderIds: number[], mode: ErpInvoiceMode, values: Record<string, Record<string, string>> = {}): Promise<ErpInvoicePreview> {
      return api('/api/sales/erp_invoices/preview', { method: 'POST', query: { account_id: accountId }, body: { order_ids: orderIds, mode, values } })
    },
    /** "Emitir DC-e" (conta CPF): emite no ML, uma por envio, em segundo plano. Recusa (422) com o motivo de cada venda não apta. */
    contentDeclarations(accountId: string, orderIds: number[]): Promise<ContentDeclarationResult> {
      return api('/api/sales/content_declarations', { method: 'POST', query: { account_id: accountId }, body: { order_ids: orderIds } })
    },
    /** "Gerar etiquetas": relê os envios no ML e diz o que sai (uma etiqueta por envio) e o que não sai, com o motivo. */
    shippingLabelsPreview(accountId: string, orderIds: number[]): Promise<ShippingLabelsPreview> {
      return api('/api/sales/shipping_labels/preview', { method: 'POST', query: { account_id: accountId }, body: { order_ids: orderIds } })
    },
    /**
     * Arquivo com todas as etiquetas (PDF, ou ZPL num .zip). O ML passa os envios para "etiqueta gerada". Nas contas com
     * DC-e, `content` escolhe somente a etiqueta ou etiqueta e DC-e; `labels` diz o que saiu (cabeçalho X-Lunna-Labels).
     */
    async shippingLabels(accountId: string, orderIds: number[], format: LabelFormat, content?: LabelContent): Promise<{ blob: Blob; labels: LabelsOutcome | null }> {
      let labels: LabelsOutcome | null = null
      const body: Record<string, unknown> = { order_ids: orderIds, label_format: format }
      if (content) body.label_content = content
      const blob = await api('/api/sales/shipping_labels', {
        method: 'POST', query: { account_id: accountId }, body, responseType: 'blob',
        onResponse({ response }: { response: Response }) { labels = (response.headers.get('X-Lunna-Labels') as LabelsOutcome | null) ?? null }
      })
      return { blob, labels }
    },
    /** Situação das emissões de DC-e das vendas (acompanhar até terminar). */
    contentDeclarationStatus(accountId: string, orderIds: number[]): Promise<{ emissions: DceEmission[] }> {
      return api('/api/sales/content_declarations', { query: { account_id: accountId, 'order_ids[]': orderIds.map(String) } })
    },
    /** Arquivo (PDF/XML) da DC-e ou do CT-e, pelo ML. */
    contentDeclarationFile(accountId: string, emissionId: string, key: string, doctype: 'pdf' | 'xml'): Promise<Blob> {
      return api(`/api/sales/content_declarations/${emissionId}/file`, { query: { account_id: accountId, key, doctype }, responseType: 'blob' })
    },
    /** Nota fiscal no ERP: cria o pedido, gera e autoriza a nota de cada venda. */
    erpInvoiceEmit(accountId: string, orderIds: number[], mode: ErpInvoiceMode, natureId: number | null, values: Record<string, Record<string, string>> = {}): Promise<{ results: ErpInvoiceResult[] }> {
      return api('/api/sales/erp_invoices', { method: 'POST', query: { account_id: accountId }, body: { order_ids: orderIds, mode, values, nature_id: natureId } })
    }
  }
}

export type SalesClient = ReturnType<typeof createSalesClient>
