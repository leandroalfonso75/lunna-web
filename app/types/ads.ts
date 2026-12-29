/** Contratos de `GET /api/ads` e `GET /api/ads/items` (seção Ads). */
import type { Tone } from './sales'

export interface AdsMetrics {
  clicks: number
  prints: number
  cost: number
  total_amount: number
  direct_amount: number
  indirect_amount: number
  units: number
  direct_units: number
  indirect_units: number
  organic_units: number
  organic_amount: number
  /** Lista de anúncios: unidades realmente vendidas do anúncio no período (pedidos não cancelados, como em Vendas). */
  real_units?: number
  /** Lista de anúncios: investimento ÷ vendas reais. */
  cost_per_real_sale?: number | null
  acos: number | null
  roas: number | null
  ctr: number | null
  cpc: number | null
  cvr: number | null
}

export interface AdsDay {
  date: string
  cost: number
  total_amount: number
  clicks: number
  units: number
}

export interface AdsCampaign {
  id: number
  name: string
  status: { key: string; label: string; tone: Tone }
  strategy: string | null
  channel: string | null
  acos_target: number | null
  roas_target: number | null
  daily_budget: number | null
  budget: number | null
  automatic_budget: boolean | null
  date_created: string | null
  last_updated: string | null
  metrics: AdsMetrics
  acos_state: 'ok' | 'warn' | 'bad' | 'neutral'
  ads_count: number
  daily: { date: string; cost: number; total_amount: number }[]
}

export interface AdsResponse {
  period: { from: string; to: string; preset: string; days: number }
  summary: AdsMetrics
  previous: AdsMetrics | null
  daily: AdsDay[]
  campaigns: AdsCampaign[]
  sync: { last_sync_at: string | null; recent_sync_at: string | null; campaigns: number; ads: number }
}

export interface AdsItemFlag {
  key: 'sem_venda' | 'acos_alto' | 'bom'
  label: string
  tone: Tone
}

export interface AdsItem {
  item_id: string
  title: string | null
  thumbnail: string | null
  permalink: string | null
  price: number | null
  status: string
  status_label: string
  campaign: { id: number | null; name: string; status: string | null; status_label?: string | null }
  listing_type: string | null
  logistic_type: string | null
  catalog: boolean | null
  buy_box_winner: boolean | null
  recommended: boolean | null
  has_discount: boolean | null
  metrics: AdsMetrics
  flag: AdsItemFlag | null
  /** Linha da lista: `item_id` no anúncio simples, `família:campanha` no anúncio pai. */
  key?: string
  family_id?: string | null
  /** SKUs completos do anúncio (no pai, de todas as variações). */
  skus?: string[]
}

/**
 * Linha da lista de anúncios (27/12/2026): anúncio simples ou anúncio pai (família) com as variações.
 * No pai, `item_id` é null e as métricas são a soma das variações, com ACOS/ROAS recalculados pela API.
 */
export interface AdsItemRow extends Omit<AdsItem, 'item_id'> {
  key: string
  item_id: string | null
  group: boolean
  variations_count: number
  variations: AdsItem[]
  /** maior preço entre as variações (pai) */
  price_max?: number | null
  /** busca: variações encontradas (a tela já abre o pai nelas) */
  matched_item_ids?: string[]
  /** outras campanhas em que a mesma família está (ex.: o anúncio de catálogo) */
  other_campaigns?: { id: number | null; name: string; status: string | null; status_label?: string | null }[]
}

/** Uma célula da evolução semanal (semana ou total de 28 dias). */
export interface AdsWeeklyCell {
  cost: number
  total_amount: number
  units: number
  /** faturamento real (Ads + orgânico) dos anúncios na semana, base do TACOS */
  revenue: number
  acos: number | null
  roas: number | null
  tacos: number | null
  /** investimento contra a semana anterior */
  trend?: 'up' | 'down' | null
}

export interface AdsWeeklyRow {
  key: string
  group: boolean
  item_id: string | null
  family_id: string | null
  title: string | null
  thumbnail: string | null
  permalink: string | null
  skus: string[]
  in_campaign: boolean
  variations_count: number
  variations: AdsWeeklyRow[]
  weeks: AdsWeeklyCell[]
  total: AdsWeeklyCell
}

/** `GET /api/ads/campaigns/:id/weekly`: 4 semanas de 7 dias até hoje e o total de 28 dias. */
export interface AdsWeekly {
  campaign: { id: number; name: string }
  account: string
  weeks: { label: string; from: string; to: string }[]
  total: { label: string; from: string; to: string }
  days_missing: number
  tacos_available: boolean
  summary: { weeks: AdsWeeklyCell[]; total: AdsWeeklyCell }
  rows: AdsWeeklyRow[]
}

/** Período escolhido: atalho (today, yesterday, 7d…) ou datas (period = 'custom'). */
export interface AdsRange {
  period: string
  from: string
  to: string
}

export interface AdsItemsResponse {
  window: string
  /** true quando o período foi consultado no Mercado Livre na hora (hoje, ontem, datas, 60 dias). */
  live: boolean
  live_error: boolean
  /** true quando investimento, cliques, impressões e vendas atribuídas vêm das linhas diárias (as mesmas de Vendas). */
  daily?: boolean
  /** uma linha por anúncio pai (ou anúncio simples) */
  items: AdsItemRow[]
  /** linhas (pais e simples) que passam no filtro */
  total: number
  /** anúncios dentro dessas linhas (contando cada variação) */
  ads_total?: number
  page: number
  per_page: number
  sort: string
  dir: 'asc' | 'desc'
  totals: AdsMetrics
  flags: Record<string, number>
}

export interface AdsItemsFilters {
  campaignId: string
  status: '' | 'active' | 'paused'
  flag: '' | 'sem_venda' | 'acos_alto' | 'bom'
  q: string
  sort: string
  dir: 'asc' | 'desc'
  page: number
  perPage: number
}

/** Métricas somadas de uma janela (anúncio, família, campanha ou conta). */
export interface AdsAnalysisMetrics {
  cost: number
  revenue: number
  clicks: number
  prints: number
  units: number
  roas: number | null
  acos: number | null
  ctr: number | null
  cvr: number | null
  cpc: number | null
}

export interface AdsAnalysisSignal {
  type: string
  priority: 'alta' | 'media' | 'baixa'
  value: number | null
  detail: string
  item_ids?: string[]
  /** anúncio e todos os SKUs dele (nunca abreviar) */
  items_skus?: { item_id: string; skus: string[] }[]
  /** explicação simples e passo a passo da ação */
  situation?: string
  steps?: string[]
  campaign_id?: number
}

export interface AdsAnalysisItem extends AdsAnalysisMetrics {
  item_id: string
  title: string | null
  status: string
  campaign_id: number | null
  campaign: string | null
  thumbnail: string | null
  permalink: string | null
  price: number | null
  image_quality: string | null
  catalog: boolean | null
  buy_box_winner: boolean | null
  recommended: boolean | null
  date_created: string | null
  age_days: number | null
}

export interface AdsAnalysisFamily {
  key: string
  family_id: string | null
  name: string | null
  domain: string | null
  thumbnail: string | null
  n_items: number
  n_active: number
  campaigns: number[]
  campaign_names: string[]
  metrics: AdsAnalysisMetrics
  previous: AdsAnalysisMetrics
  month: AdsAnalysisMetrics
  variation: { cost: number | null; revenue: number | null; roas: number | null }
  /** ROAS de Equilíbrio = 1 ÷ margem bruta, com o custo real; null sem custo. */
  economics: { price: number; cost: number | null; margin_pct: number; roas_equilibrio: number | null; complete: boolean; alert: string | null } | null
  sample: { cvr_ok: boolean; ctr_ok: boolean }
  items: AdsAnalysisItem[]
  signals: AdsAnalysisSignal[]
  untouchable: { reason: string; until: string | null } | null
}

export interface AdsAnalysisCampaign {
  id: number
  name: string
  status: string
  strategy: string | null
  roas_target: number | null
  acos_target: number | null
  budget: number | null
  daily_budget: number | null
  families: number
  attribution: 'exata' | 'compartilhada'
  metrics: AdsAnalysisMetrics
  equilibrium: number | null
  auction: {
    impression_share: number | null
    top_impression_share: number | null
    lost_by_budget: number | null
    lost_by_ad_rank: number | null
    acos_benchmark: number | null
    consistent: boolean | null
    prev_impression_share: number | null
    synced_at: string | null
  }
  acos_vs_benchmark: number | null
}

export interface AdsAnalysisQueueItem {
  n?: number
  /** explicação simples e passo a passo da ação */
  situation?: string
  steps?: string[]
  key: string
  class: 'destravar' | 'desperdicio' | 'alocacao' | 'orcamento' | 'posicao' | 'ajuste'
  class_label: string
  title: string
  signal: string
  value: number | null
  value_how: string | null
  evidence: string
  action: string
  check_before: string
  reassess: string
  /** Códigos dos anúncios envolvidos (vazio em item de campanha) e as campanhas em que estão. */
  item_ids: string[]
  items_skus?: { item_id: string; skus: string[] }[]
  campaigns: string[]
  /** perdido = dinheiro gasto sem retorno (vermelho); deixou_de_ganhar = receita que não veio (preto). */
  value_kind: 'perdido' | 'deixou_de_ganhar'
  value_label: string
  /** Já decidido nos últimos 7 dias (feito ou ignorado). */
  decided?: { id: number; status: 'feito' | 'ignorado'; at: string } | null
}

/** Uma decisão da fila, com o "antes" (gravado na hora) e o "depois" (7 dias fechados seguintes; parcial até completar). */
export interface AdsDecision {
  /** campanha(s) em que os anúncios da decisão estão hoje */
  campaigns_now?: string[]
  id: number
  key: string
  signal: string
  class: string
  class_label: string
  title: string | null
  action: string | null
  value: number | null
  status: 'feito' | 'ignorado'
  decided_at: string
  user: string | null
  before: { cost?: number; revenue?: number; roas?: number | null; clicks?: number; prints?: number; tacos?: number | null; period?: { from: string; to: string } }
  after: AdsMetricsWindow | null
  /** Histórico de Ações: dia da revisão (8º dia) e quando foi arquivada */
  review_at?: string | null
  archived_at?: string | null
  follow_ups: { type: 'feito' | 'aguardar'; at: string; signal?: string; title?: string | null; action?: string | null; value?: number | null; user?: string | null }[]
}

/** Métricas de Ads de uma janela (soma dos dias). */
export interface AdsMetricsWindow { cost: number; revenue: number; roas: number | null; clicks: number; prints: number; from: string; to: string; days: number; partial: boolean }

/** Ação "Feito" no Histórico de Ações: espera até a revisão; na revisão traz a evolução e as sugestões atuais do item. */
export interface AdsHistoryItem extends AdsDecision {
  review_at: string
  due: boolean
  days_left: number
  evolution: { since: AdsMetricsWindow | null; last_week: AdsMetricsWindow | null }
  suggestions: (AdsAnalysisQueueItem & { persists: boolean })[]
}

/** `GET /api/ads/diagnosis`: veredito de uma família ou campanha, no formato do plugin. */
export interface AdsDiagnosis {
  scope: { kind: 'familia' | 'campanha'; key: string; name: string | null; items?: number; active?: number; families?: number; period: { from: string; to: string } }
  symptom: string
  verdict: string
  evidence: string[]
  discarded: string[]
  actions: { action: string; reassess: string }[]
  avoid: string[]
  uncertainty: string[]
}

export interface AdsAnalysisHealth extends AdsAnalysisMetrics {
  organic: number
  total_revenue: number
  tacos: number | null
  ads_share: number | null
  tacos_state: 'ok' | 'warn' | 'bad' | 'sem_dados'
  previous: AdsAnalysisMetrics & { organic: number; total_revenue: number; tacos: number | null; ads_share: number | null }
  variation: { cost: number | null; revenue: number | null; roas: number | null; tacos: number | null; organic: number | null }
}

/** `GET /api/ads/analysis`: análise e fila de decisões de Product Ads (só recomenda). */
export interface AdsAnalysis {
  period: { from: string; to: string; days: number; prev_from: string; prev_to: string }
  rules: { min_clicks: number; min_prints: number; relevant_cost: number; maturity_days: number; max_actions: number; tacos_target: number[]; tacos_bad: number; reference_equilibrium: number; note: string }
  health: AdsAnalysisHealth
  campaigns: AdsAnalysisCampaign[]
  families: AdsAnalysisFamily[]
  queue: AdsAnalysisQueueItem[]
  next_round: AdsAnalysisQueueItem[]
  watch: AdsAnalysisQueueItem[]
  untouchables: { key: string; name: string | null; reason: string; until: string | null }[]
  closing: { tacos: number | null; previous_tacos: number | null; target: number[]; direction: string; text: string }
  decisions: AdsDecision[]
  /** quantas sugestões saíram da Análise: no Histórico de Ações (feitas) ou ignoradas (15 dias) */
  routed: { history: number; ignored: number }
  history: AdsHistoryItem[]
  ignored: (AdsDecision & { back_on: string })[]
  structure: AdsStructure
  generated_at: string
}

export type AdsStructureType = 'dividir' | 'mover' | 'ativar' | 'reativar' | 'reduzir'

/** Sugestão de estrutura de campanhas (só recomendação): dividir, mover, ativar, reativar ou reduzir. */
export interface AdsStructureSuggestion {
  type: AdsStructureType
  title: string | null
  key: string
  item_ids: string[]
  items_skus?: { item_id: string; skus: string[] }[]
  from_campaign: string | null
  to_campaign: string | null
  daily_budget: number
  frees_from: { campaign_id: number; amount: number } | null
  /** Dinheiro novo (além do realocado) que a sugestão pede por dia */
  new_money?: number | null
  /** Orçamento que a campanha de origem fica depois de dividir/mover */
  origin_budget_after?: number | null
  /** Piso do ROAS Objetivo (equilíbrio × 1,35): descer aos poucos até ele */
  roas_floor?: number | null
  /** ROAS Objetivo da campanha existente que continua valendo (origem ou destino) */
  keep_origin_roas?: number | null
  roas_target: number | null
  value: number | null
  within_limit: boolean
  note?: string | null
  rationale: string
  expected: string
  check_before: string
  /** "estrutura_<tipo>": com a key, identifica a sugestão para Feito/Ignorar */
  signal: string
  decided: { id: number; status: 'feito' | 'ignorado'; at: string } | null
}

export interface AdsStructureCampaignLedger {
  id: number | null
  name: string
  new: boolean
  budget_before: number
  budget_after: number
  roas_before: number | null
  roas_after: number | null
  changes: string[]
}

export interface AdsStructure {
  daily_max: number | null
  current_daily: number
  suggestions: AdsStructureSuggestion[]
  /** Sugestões que ficaram para a próxima rodada (limite de 7 por rodada) */
  next_round: { type: AdsStructureType; title: string | null; value: number | null }[]
  plan: {
    current_daily: number; new_daily: number; reallocated_daily: number; after_daily: number; daily_max: number | null; fits: boolean; note: string | null
    /** Como cada campanha fica depois da rodada inteira (orçamento e ROAS Objetivo antes → depois) */
    campaigns: AdsStructureCampaignLedger[]
  }
  /** Rodada semanal: campanhas travadas por mudança recente e data da próxima rodada */
  round: { cadence_days: number; last_round_at: string | null; next_round_on: string; locked: { name: string; until_on: string; reason: string }[] }
}
