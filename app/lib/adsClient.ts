import type { AdsAnalysis, AdsDecision, AdsDiagnosis, AdsItemsFilters, AdsItemsResponse, AdsRange, AdsResponse, AdsWeekly } from '../types/ads'

type ApiFn = (path: string, options?: Record<string, unknown>) => Promise<any>

/** Período no formato da API: datas quando for personalizado, senão o atalho. */
export function rangeQuery(range: AdsRange): Record<string, string> {
  return range.period === 'custom' && range.from && range.to ? { from: range.from, to: range.to } : { period: range.period === 'custom' ? '30d' : range.period }
}

/** Parâmetros de `GET /api/ads/items` a partir dos filtros da tela (só envia o que foi escolhido). */
export function buildAdsItemsQuery(accountId: string, range: AdsRange, f: AdsItemsFilters): Record<string, string> {
  const query: Record<string, string> = { account_id: accountId, ...rangeQuery(range), sort: f.sort, dir: f.dir, page: String(f.page), per_page: String(f.perPage) }
  if (f.campaignId) query.campaign_id = f.campaignId
  if (f.status) query.status = f.status
  if (f.flag) query.flag = f.flag
  if (f.q.trim()) query.q = f.q.trim()
  return query
}

/** Leituras da seção Ads (`/api/ads`). Sem composables do Nuxt, para testar direto. */
export function createAdsClient(api: ApiFn) {
  return {
    overview(accountId: string, range: AdsRange, options: { signal?: AbortSignal } = {}): Promise<AdsResponse> {
      return api('/api/ads', { query: { account_id: accountId, ...rangeQuery(range) }, signal: options.signal })
    },
    items(params: Record<string, string>, options: { signal?: AbortSignal } = {}): Promise<AdsItemsResponse> {
      return api('/api/ads/items', { query: params, signal: options.signal })
    },
    /** Evolução semanal de uma campanha (4 semanas de 7 dias até hoje), lida ao abrir a campanha. */
    weekly(accountId: string, campaignId: number, options: { signal?: AbortSignal } = {}): Promise<AdsWeekly> {
      return api(`/api/ads/campaigns/${campaignId}/weekly`, { query: { account_id: accountId }, signal: options.signal })
    },
    /** Aba Análise: saúde, famílias com sinais, leilão e fila de decisões dos últimos 7 dias fechados. */
    analysis(accountId: string): Promise<AdsAnalysis> {
      return api('/api/ads/analysis', { query: { account_id: accountId } })
    },
    diagnosis(accountId: string, target: { family?: string; campaign_id?: number }): Promise<AdsDiagnosis> {
      return api('/api/ads/diagnosis', { query: { account_id: accountId, ...target } })
    },
    /** Marca um item da fila como feito ou ignorado. Só administradores. */
    decide(accountId: string, key: string, signal: string, status: 'feito' | 'ignorado', parentId?: number): Promise<AdsDecision> {
      return api('/api/ads/decisions', { method: 'POST', query: { account_id: accountId }, body: { key, signal, status, parent_id: parentId } })
    },
    /** Histórico de Ações: aguardar mais 7 dias ou arquivar. Só administradores. */
    review(accountId: string, id: number, op: 'aguardar' | 'arquivar'): Promise<AdsDecision> {
      return api(`/api/ads/decisions/${id}`, { method: 'PATCH', query: { account_id: accountId }, body: { op } })
    },
    undecide(accountId: string, id: number): Promise<unknown> {
      return api(`/api/ads/decisions/${id}`, { method: 'DELETE', query: { account_id: accountId } })
    },
    /** Lê de novo campanhas e métricas no Mercado Livre. Só administradores. */
    sync(accountId: string): Promise<{ queued: boolean }> {
      return api('/api/ads/sync', { method: 'POST', query: { account_id: accountId } })
    }
  }
}

export type AdsClient = ReturnType<typeof createAdsClient>
