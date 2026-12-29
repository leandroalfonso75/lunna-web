/** Contratos de `GET /api/sales` e `GET /api/sales/:id` (seção Vendas). */

export type Tone = 'ok' | 'warn' | 'bad' | 'neutral'

export interface SaleItemLine {
  item_id: string
  title: string | null
  sku: string | null
  quantity: number
  unit_price: number | null
  sale_fee: number | null
  listing_type: string | null
  thumbnail: string | null
}

export interface SaleShipping {
  id?: number
  status: string | null
  label: string
  tone: Tone
  loaded: boolean
  substatus?: string | null
  logistic_type?: string | null
  logistic_label?: string | null
  method_name?: string | null
  tracking_number?: string | null
  seller_cost?: number | null
  /** Parte desta venda no frete do envio (igual a seller_cost quando o envio não é compartilhado). */
  seller_cost_share?: number | null
  /** Outras vendas do mesmo envio (carrinho). */
  shared_with?: number[]
  buyer_cost?: number | null
  list_cost?: number | null
  destination?: string | null
  estimated_delivery?: string | null
  dates?: Record<string, string | null>
  history?: { date: string; status: string; substatus: string }[]
}

/** Aba da venda pela situação de agora no ML (28/12/2026); null = fora das abas (ex.: aguardando pagamento). */
export type SaleStageKey = 'open' | 'approved' | 'invoiced' | 'preparing' | 'shipped' | 'delivered' | 'cancelled'

export interface SaleStage {
  key: SaleStageKey | null
  label: string | null
  /** Documento para a venda seguir viagem: NF-e (conta CNPJ) ou DC-e (conta CPF). */
  document: 'nfe' | 'dce'
  /** Aprovada e passada a data limite de postagem. */
  late: boolean
  post_deadline: string | null
  /** Dia em que o ML libera o envio (AAAA-MM-DD); antes dele a venda fica Em aberto. */
  release_date: string | null
  /** Apta a emitir a DC-e agora (conta CPF, aba Aprovado, logística com DC-e, sem emissão em andamento). */
  dce_ready: boolean
  /** Por que a venda da conta CPF não pode ter a DC-e emitida agora (null = apta ou conta CNPJ). */
  dce_block?: string | null
  /** Prazo do ML para a DC-e (3 dias da venda; sem ela o ML cancela), nas abas Em aberto e Aprovado da conta CPF. */
  dce_deadline?: string | null
  /** DC-e emitida pelo Lunna para o envio da venda. */
  dce?: DceEmission | null
  /** Etiqueta de envio: ready = gerar (Faturado/Declarado); reprint = já gerada (reimpressão); null = sem etiqueta a gerar. */
  label_state?: 'ready' | 'reprint' | null
  /** Documento emitido e o ML ainda não liberou a etiqueta: em Faturado/Declarado, sem etiqueta até liberar. */
  waiting_ml?: boolean
  /** Por que espera (ex.: "Falta a DC-e para o ML liberar a etiqueta"). */
  waiting_reason?: string | null
  /** O que já foi emitido e o que falta: dce (só conta com DC-e) e nota no ERP. */
  docs?: { dce: 'emitida' | 'processando' | 'pendente' | null; nfe: 'emitida' | 'pendente' }
  /** Página da venda (do carrinho) no ML. */
  ml_url: string
}

export interface SaleEconomics {
  revenue: number
  cost: number | null
  fee: number
  shipping_cost: number
  shipping_known: boolean
  /** Parte do vendedor no cupom (coupon_fee), descontada no pagamento do Mercado Pago; entra no lucro. */
  coupon_cost: number
  /** Desconto total do cupom dado ao comprador. */
  coupon_discount: number
  fixed_expenses: number
  tax: number
  net_profit: number | null
  net_profit_pct: number | null
  /** Gasto de Ads rateado para a venda (gasto do anúncio no período ÷ unidades vendidas dele no período). */
  ads_cost: number
  /** apurado = dia da venda fechado na leitura de Ads; pendente = ainda pode mudar; sem_ads = anúncio fora de Ads. */
  ads_state: 'apurado' | 'pendente' | 'sem_ads'
  ads_lines: { item_id: string; period_cost: number; period_units: number; cost: number }[]
  net_profit_after_ads: number | null
  net_profit_after_ads_pct: number | null
  contribution_margin?: number | null
  contribution_margin_pct?: number | null
  /** Rebate da tarifa da venda (null = ainda não lido) e a tarifa cheia, antes do rebate. */
  fee_rebate?: number | null
  fee_gross?: number | null
}

export interface SaleRow {
  order_id: number
  pack_id: number | null
  /** Pedidos do mesmo carrinho do ML (2+ pedidos no mesmo pack_id): contam como uma venda; null fora disso. */
  cart: { pack_id: number; size: number; position: number; order_ids: number[] } | null
  date_created: string
  date_closed: string | null
  status: { key: string; label: string; tone: Tone }
  buyer_nickname: string | null
  /** Coluna "Cliente": nome, CPF/CNPJ (mascarado para quem não é administrador) e cidade/UF */
  buyer?: { name: string | null; doc_type: string | null; doc: string | null; city: string | null; loaded?: boolean } | null
  items: SaleItemLine[]
  units: number
  total_amount: number | null
  paid_amount: number | null
  shipping: SaleShipping
  stage: SaleStage
  /** Cancelamento, reclamação ou devolução da venda (null quando não houve). */
  issue: SaleIssue | null
  /** Nota fiscal emitida no ERP a partir da venda (17/12/2026); null/ausente quando nunca foi pedida. */
  erp_invoice?: ErpInvoiceSummary | null
  economics: SaleEconomics | null
}

export interface SaleClaim {
  id: number
  type: string
  /** Reclamação, Cancelamento pelo comprador, Devolução… */
  label: string
  /** Motivo escrito pelo comprador no ML (ex.: "Me arrependi da compra"). */
  reason: string | null
  opened_by: string | null
  status: string
  open: boolean
  stage: string | null
  date: string | null
  resolution: { label: string; benefited: string | null; coverage: boolean; closed_by: string | null; date: string | null } | null
  return: { status: string; label: string; money: string | null; total: boolean; tracking_number: string | null; date: string | null } | null
}

export interface SaleIssue {
  /** Texto curto para a lista: o que aconteceu e o motivo. */
  label: string
  tone: Tone
  cancellation: { code: string | null; label: string; requested_by: string | null; date: string | null } | null
  claims: SaleClaim[]
}

export interface SalePayment {
  id: number
  status: string
  method: string
  type: string
  installments: number
  total_paid: number
  transaction_amount: number
  refunded: number
  shipping_cost: number
  taxes: number
  coupon: number | null
  date_approved: string | null
}

export interface SaleItemDetail {
  item_id: string
  title: string
  sku: string | null
  category_id: string | null
  condition: string | null
  warranty: string | null
  variation_id: number | null
  variation: string[]
  quantity: number
  unit_price: number
  full_unit_price: number | null
  sale_fee: number
  listing_type: string | null
}

export interface SaleDetail extends SaleRow {
  payments: SalePayment[]
  items_detail: SaleItemDetail[]
  tags: string[] | null
  coupon_amount: number | null
  date_last_updated: string | null
}

export interface SalesSummary {
  orders: number
  units: number
  cancelled: number
  revenue: number
  ticket: number | null
  fee: number
  shipping_cost: number
  coupon_cost: number
  coupon_discount: number
  coupon_orders: number
  tax: number
  fixed_expenses: number
  cost: number
  net_profit: number
  net_profit_pct: number | null
  /** Custo de Ads do período: o rateado nas vendas + Ads sem venda (igual ao total da seção Ads). */
  ads_cost: number
  ads_cost_sales: number
  /** Gasto de anúncios que não venderam no período (null com filtro ou busca na tela). */
  ads_unsold: number | null
  net_profit_after_ads: number
  net_profit_after_ads_pct: number | null
  /** Margem de contribuição: receita − custos variáveis (custo, tarifa, frete, cupom, imposto, Ads); sem as despesas operacionais. */
  contribution_margin?: number
  contribution_margin_pct?: number | null
  /** Rebate da tarifa do ML (desconto na comissão) das vendas não canceladas; a tarifa usada no lucro já vem líquida. */
  fee_rebate?: number
  fee_rebate_orders?: number
  /** Vendas cujo rebate ainda não foi lido do faturamento do ML. */
  orders_without_rebate?: number
  orders_ads_pending: number
  orders_without_cost: number
}

export interface SalesDay {
  date: string
  orders: number
  units: number
  revenue: number
  net_profit: number
}

export interface SalesMonth {
  /** "2026-10" */
  value: string
  /** "10/2026" */
  label: string
  current: boolean
  /** mês mais antigo, cortado no limite de 92 dias */
  partial: boolean
}

export interface SalesResponse {
  period: { from: string; to: string; preset: string; month?: string | null }
  /** meses para o filtro: o atual primeiro e os anteriores em ordem decrescente */
  months?: SalesMonth[]
  summary: SalesSummary
  daily: SalesDay[]
  counts: {
    /** Vendas do período por aba ("all" = Todos). */
    stage: Record<SaleStageKey | 'all', number>
    status: Record<string, number>
    shipping: Record<string, number>
    logistic: Record<string, number>
  }
  sales: SaleRow[]
  total: number
  page: number
  per_page: number
  sort: string
  dir: 'asc' | 'desc'
  sync: { pending_shipments: number; last_order_sync_at: string | null }
}

export interface SalesFilters {
  period: string
  from: string
  to: string
  status: '' | 'paid' | 'cancelled'
  /** Aba (28/12/2026): '' = Todos. */
  stage: '' | SaleStageKey
  shipping: '' | 'preparing' | 'transit' | 'delivered' | 'problem' | 'none'
  logistic: '' | 'full' | 'flex' | 'coleta' | 'agencia' | 'other'
  q: string
  sort: string
  dir: 'asc' | 'desc'
  page: number
  perPage: number
}

/** DC-e emitida pelo Lunna para um envio (carrinho): processando até o ML confirmar. */
export interface DceEmission {
  id: string
  status: 'processando' | 'emitida' | 'erro'
  order_ids: number[]
  ml_status: string | null
  dce_key: string | null
  error: string | null
  /** Arquivos da DC-e e do CT-e (o ML gera o CT-e junto). */
  files: { document: 'DCE' | 'CTE' | string; key: string; format: 'pdf' | 'xml' }[]
  at: string
}

/** "Emitir DC-e" (POST /api/sales/content_declarations): uma emissão por envio; alguma venda não apta recusa tudo. */
export interface ContentDeclarationResult {
  ok: boolean
  carts: { order_ids: number[]; emission: DceEmission | null }[]
  blocked: { order_id: number; reason: string }[]
}

/** "Gerar etiquetas" (POST /api/sales/shipping_labels/preview): uma etiqueta por envio; alguma venda sem etiqueta recusa tudo. */
export type LabelFormat = 'pdf' | 'zpl'
export interface ShippingLabelsPreview {
  ok: boolean
  carts: { shipping_id: number; pack_id: number | null; order_ids: number[]; reprint: boolean }[]
  blocked: { order_id: number; reason: string }[]
  /** Último formato escolhido nesta conta. */
  format: LabelFormat | null
  /** Conta com DC-e: oferece "somente etiqueta" (sem a DACE) ou "etiqueta e DC-e". */
  dce_option?: boolean
  /** Última escolha da conta ("label" na primeira vez). */
  content?: LabelContent
}
/** "label": somente a etiqueta de envio; "label_dce": etiqueta e DC-e (o arquivo como vem do ML). */
export type LabelContent = 'label' | 'label_dce'
/** O que saiu no arquivo (cabeçalho X-Lunna-Labels): DACE tirada, não tinha DACE, não deu para separar, ou completo. */
export type LabelsOutcome = 'label_only' | 'no_dce' | 'full_fallback' | 'full'

/** Nota fiscal no ERP a partir da venda (POST /api/sales/erp_invoices). */
export interface ErpInvoiceSummary {
  id: string
  status: 'processando' | 'emitida' | 'erro'
  number: number | null
  serie: number | null
  access_key: string | null
  sefaz_status: string | null
  link: string | null
  erp_order_number: string | null
  amount: number | null
  value_mode: ErpInvoiceMode
  error: string | null
  at: string
}

export type ErpInvoiceMode = 'venda' | 'custo' | 'outro'

export interface ErpInvoicePreviewSale {
  /** Venda principal da nota (a de menor número do carrinho). */
  order_id: number
  /** Todas as vendas da nota: o carrinho vai junto numa nota só (28/12/2026). */
  order_ids?: number[]
  pack_id: number | null
  date: string
  buyer: { name: string | null; doc: string | null; doc_type: string | null; address: { street: string | null; number: string | null; complement: string | null; district: string | null; city: string | null; uf: string | null; cep: string | null } }
  /** key = venda + anúncio (o carrinho pode ter o mesmo anúncio em duas vendas). */
  items: { key?: string; order_id?: number; item_id: string; sku: string | null; title: string; quantity: number; sale_unit: number; cost_unit: number | null; unit: number | null }[]
  total: number
  problems: string[]
  ready: boolean
  invoice: ErpInvoiceSummary | null
}

export interface ErpInvoicePreview {
  natures: { id: number; name: string }[]
  nature_id: number | null
  nature_error: string | null
  mode: ErpInvoiceMode
  sales: ErpInvoicePreviewSale[]
}

export interface ErpInvoiceResult { order_id: number; order_ids?: number[]; ok: boolean; message: string; invoice: ErpInvoiceSummary | null }
