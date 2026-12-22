/** Seção Reclamações (`GET /api/claims`, `GET /api/claims/:id`): tudo importado do Mercado Livre. */
export interface ClaimOrder {
  order_id: number
  buyer_nickname: string | null
  buyer_name: string | null
  /** cidade/UF do comprador (21/12/2026) */
  buyer_city?: string | null
  total: number | null
  date_created: string | null
  status: string | null
  /** tipo de envio da venda: Full, Agência, Flex, Coleta */
  logistic?: string | null
  logistic_type?: string | null
  item: { item_id: string; title: string | null; sku: string | null; quantity: number | null; thumbnail: string | null } | null
}

export interface ClaimRow {
  claim_id: number
  type: string
  type_label: string
  stage: string | null
  stage_label: string | null
  status: string
  status_label: string
  tone: 'warn' | 'neutral' | 'ok' | 'bad'
  reason_id: string | null
  reason: string | null
  reason_name: string | null
  date_created: string | null
  last_updated: string | null
  resource: string | null
  resource_id: number | null
  title: string | null
  action_responsible: string | null
  action_responsible_label: string | null
  due_date: string | null
  affects_reputation: boolean | null
  has_incentive: boolean | null
  resolution: { reason: string | null; benefited: string[]; closed_by: string | null; date: string | null } | null
  order: ClaimOrder | null
  detailed: boolean
  link: string | null
  /** Devolução: habilitada (null = detalhes ainda não importados) e o que aconteceu com ela */
  /** Reembolso ao comprador: integral, parcial ou sem (pelos pagamentos da venda ou pelo que a reclamação diz) */
  refund?: { key: 'integral' | 'parcial' | 'sem' | null; label: string | null; amount?: number | null; paid?: number | null; source?: string | null }
  /** Custo com frete na devolução: Sim / Sim (previsto) / Não, com o valor e se o ML aplicou cobertura */
  freight?: { key: 'sim' | 'previsto' | 'nao' | null; label?: string | null; amount?: number | null; source?: string | null; covered?: boolean; note?: string | null }
  /** A atender: aberta e o ML aguarda o vendedor */
  to_attend?: boolean
  /** prazo da próxima ação (detalhe da reclamação no ML) */
  deadline?: string | null
  seller_actions?: { action: string; label: string; due_date: string | null; mandatory: boolean | null }[]
  /** para quem o vendedor pode mandar mensagem agora: complainant, mediator */
  reply_targets?: string[]
  /** aguarda o vendedor, mas o ML não libera ações pela integração: responder no painel do ML */
  ml_only?: boolean
  /** ações de resolução que o ML libera agora: allow_return, refund, partial_refund, open_dispute */
  resolve_actions?: string[]
  buyer_wants?: string[]
  what_to_do?: { title: string | null; description: string | null } | null
  last_message?: ClaimMessage | null
  devolution_status?: { enabled: boolean | null; key?: string; label?: string; tone?: string; status?: string | null; shipment_status?: string | null; tracking?: string | null; refund_at?: string | null; money?: string | null; date?: string | null }
}

export interface ClaimMessage {
  sender: string
  sender_label: string
  receiver: string | null
  receiver_label?: string | null
  date: string | null
  text: string
  stage: string | null
  status: string | null
  read_at: string | null
  moderation: Record<string, unknown> | null
  attachments: { filename?: string; original_filename?: string; type?: string; size?: number; date_created?: string }[]
}

export interface ClaimDetail extends ClaimRow {
  detail: Record<string, unknown>
  players: { role: string; role_label: string; type: string; user_id: number }[]
  messages: ClaimMessage[]
  /** text: a linha já em português (21/12/2026), ex.: "Mediação aberta pelo comprador" */
  status_history: { date: string; stage: string; status: string; change_by: string; text?: string }[]
  actions_history: { action_name: string; player_role: string; claim_stage: string; claim_status: string; date_created: string; action_reason_id: string | null; text?: string }[]
  expected_resolutions: { player_role: string; expected_resolution: string; label: string; status: string; date_created: string; details: unknown[]; by_label?: string | null; status_label?: string }[]
  /** a devolução em linhas legíveis; o JSON fica em "Dados completos" */
  evidences_text?: string[]; detail_errors_text?: string[]
  devolution_summary?: { label: string; value?: string | null; date?: string }[]
  evidences: Record<string, unknown>[]
  changes: Record<string, unknown>[]
  reputation: Record<string, unknown>
  devolution: Record<string, unknown> | null
  reason_info: Record<string, unknown>
  resolution_raw: Record<string, unknown> | null
  related_entities: string[]
  detail_errors: Record<string, string>
  raw: Record<string, unknown>
}

export interface ClaimsResponse {
  claims: ClaimRow[]
  sort?: string
  dir?: 'asc' | 'desc'
  period?: { preset: string; month: string | null; from: string | null; to: string | null }
  /** meses com reclamação, do mais novo para o mais antigo (o atual primeiro) */
  months?: { value: string; label: string; current: boolean }[]
  view?: 'atender' | 'abertas' | null
  /** contadores do botão "A atender" (todas as abertas, sem filtro de período) */
  attention?: { to_attend: number; open: number; can_reply: number }
  total: number
  page: number
  per_page: number
  import: { total: number; detailed: number; open: number; listed_at: string | null; full_listed_at: string | null }
}

/** Assistente de contestação: reclamações que afetam a reputação e ainda podem ser contestadas (60 dias). */
export type ContestStatus = 'pendente' | 'contestada' | 'aceita' | 'negada'

export interface ContestClaim {
  claim_id: number
  status: string
  opened_at: string
  deadline: string
  days_left: number
  group: string
  group_label: string
  strength: string
  reason: string
  reason_code: string | null
  order_id: number | null
  sku: string | null
  title: string | null
  logistic: string | null
  open_with_mediator: boolean
  evidence: string[]
  draft: string
  /** texto adaptado de uma contestação aceita pelo ML (mesmo grupo e motivo, ou mesmo motivo) */
  model?: { claim_id: number; same_group: boolean; peculiarities?: string[] }
  /** o texto padrão do grupo, quando o sugerido veio de uma contestação aceita */
  generic_draft?: string
  contest: { status: ContestStatus; text: string | null; contested_at: string | null; user: string | null }
  link: string | null
  /** contestação escrita pela IA lendo o caso inteiro (17/11/2026): argumento, o que anexar e pontos fracos */
  ai?: { generated_at: string; argument: string | null; attach: string[]; weak_points: string[] } | null
  ai_error?: string | null
}

export interface ContestsResponse {
  claims: ContestClaim[]
  summary: { total: number; pending?: number; contested?: number; by_group: Record<string, number>; due_7d: number; by_status: Partial<Record<ContestStatus, number>> }
}

/** Card Devoluções: devoluções liberadas pelo ML em quatro guias, com os custos itemizados. */
export type ReturnsTab = 'expiradas' | 'sem_custo' | 'com_custos' | 'em_andamento' | 'sem_nota'

/** Nota fiscal de devolução: com nota ("022615-1"), SEM NOTA (com link para emitir no Full), aguardando a chegada, não se aplica. */
export interface ReturnInvoice {
  state: 'com_nota' | 'sem_nota' | 'emitida' | 'aguardando' | 'nao_se_aplica' | 'sem_dados'
  /** "Ok, nota de retorno emitida": quando foi marcada e se a rodada seguinte não achou a nota */
  declared_at?: string | null
  not_found_after_declared?: boolean
  label: string
  source?: 'ml' | 'olist'
  issued_at?: string | null
  emit_link?: string | null
  checked_at?: string | null
  /** clique em "emitir nota": o Lunna confere a nota 1, 3, 5 e 10 minutos depois */
  watching?: boolean
  watch_at?: string | null
  /** número da nota, sem a série ("026382") */
  number?: string
  /** Agência/Flex: emitir a nota de devolução pelo Olist (só fora do Full) */
  olist?: { available: boolean; emission: OlistReturnEmission | null } | null
}

/** Nota de devolução emitida pelo Lunna no Olist (22/12/2026). */
export interface OlistReturnEmission {
  id: string
  status: 'processando' | 'emitida' | 'erro'
  restock: boolean
  number: string | null
  serie: string | null
  access_key: string | null
  sefaz_status: string | null
  link: string | null
  cfop: string | null
  sale_number: string | null
  sale_serie: string | null
  /** mantido = o produto volta para venda; estornado = avariado; sem_lancamento = não havia entrada para estornar */
  stock_status: 'mantido' | 'estornado' | 'sem_lancamento' | 'erro' | null
  amount: number | null
  error: string | null
  at: string
}

export interface OlistReturnPreviewClaim {
  claim_id: number
  order_id: number | null
  buyer: string | null
  reason: string | null
  suggestion: { restock: boolean; why: string }
  emission: OlistReturnEmission | null
  sale_invoice?: { id: number; number: string; serie: string; key: string | null; status: string; cancelled: boolean; date: string | null }
  items?: { codigo: string; descricao: string; quantidade: number; valor_unitario: number }[]
  total?: number
  cfop?: string | null
  problems: string[]
  ready: boolean
}

export interface OlistReturnPreview {
  nature: { id: number | null; name: string; source: string }
  claims: OlistReturnPreviewClaim[]
}

export interface OlistReturnResult {
  claim_id: number
  ok: boolean
  message: string
  emission?: OlistReturnEmission
}

export interface ReturnCostItem {
  key: 'frete_envio' | 'frete_devolucao' | 'tarifa_venda' | 'reembolso_parcial' | 'outro'
  label: string
  amount: number
  detail: string | null
}

export interface ReturnStatementLine {
  date: string | null
  label: string | null
  kind: 'CHARGE' | 'BONUS' | string
  category: 'envio' | 'devolucao' | 'venda' | 'outro'
  amount: number
  period: string
}

export interface ReturnRow {
  claim_id: number
  order_id: number | null
  opened_at: string
  claim_status: string
  closed_at: string | null
  status: { key: string; label: string; tone: string; raw: string | null }
  reason: string | null
  reason_code: string | null
  buyer: string | null
  item: { item_id: string; title: string | null; sku: string | null; quantity: number; thumbnail: string | null } | null
  order_total: number | null
  logistic: string | null
  refund: { key: string | null; label: string | null; amount: number | null; paid: number | null }
  tracking: string | null
  money: string | null
  affects_reputation: boolean | null
  coverage: boolean | null
  costs: { items: ReturnCostItem[]; total: number; notes: string[]; statement: ReturnStatementLine[] }
  tab: ReturnsTab
  return_invoice?: ReturnInvoice
  link: string | null
}

export interface ReturnsResponse {
  tabs: Record<ReturnsTab, ReturnRow[]>
  summary: {
    counts: Record<ReturnsTab, number>
    total_cost: number
    by_kind: Partial<Record<ReturnCostItem['key'], number>>
    by_reason: { reason: string | null; count: number; cost: number }[]
    refunded_total: number
    no_billing: number
  }
  billing: { synced_at: string | null; periods: string[] }
  period: { preset: string; month: string | null; from: string | null; to: string | null }
}
