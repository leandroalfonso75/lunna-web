/**
 * Shapes devolvidos pela API do Lunna (contrato em
 * `lunna-api/docs/DECISOES.md`, seção 7). Ao contrário de outros painéis do
 * ecossistema, aqui as respostas NÃO vêm envelopadas em `{data: ...}` — cada
 * endpoint devolve o objeto direto (`{user, company, ml_accounts}`, etc.).
 */

export type UserRole = 'admin' | 'member'

export interface User {
  id: string
  name: string
  email: string
  role: UserRole
  /** Por seção: 'none' | 'view' | 'edit'; e `vendas_cpf` (boolean). Administrador vem com tudo liberado. */
  permissions?: Record<string, 'none' | 'view' | 'edit' | boolean>
  /** Administrador do Lunna (painel /admin: clientes, assinaturas, preços). */
  platform_admin?: boolean
}

export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'canceled' | 'courtesy'

/** Assinatura da empresa (GET /api/me, /api/subscription). `access: false` = só a tela de assinatura abre. */
export interface Subscription {
  access: boolean
  blocked: boolean
  blocked_reason: string | null
  status: SubscriptionStatus | null
  label: string | null
  cycle: 'monthly' | 'annual' | null
  price: number | null
  trial_ends_at: string | null
  trial_days_left: number | null
  current_period_ends_at: string | null
  /** Cancelada: usa até esta data (fim do período pago ou do teste). */
  access_until?: string | null
  /** O administrador pode cancelar (em teste, ativa ou em atraso). */
  cancelable?: boolean
  /** Cartão cadastrado no Asaas (só bandeira e 4 últimos dígitos). */
  card?: { brand: string | null; last4: string } | null
  payment_method_registered?: boolean
  last_payment_status?: string | null
  last_payment_error?: string | null
  /** Planos com limites (23/12/2026). */
  plan?: { key: string | null; name: string; sales_limit: number | null; text_limit: number | null; trial_text_limit: number; ml_accounts_limit?: number | null } | null
  founder_until?: string | null
  sales?: { last_month: number | null; over_months: number; notice: boolean } | null
}

/** Gerações de texto por IA no mês, pelo limite do plano (23/12/2026). */
export interface AiTextUsage { used: number; limit: number | null; unlimited: boolean; pct?: number; warn: boolean; blocked: boolean; resets_on?: string }

/** Cobrança da assinatura lida do Asaas (GET /api/subscription). */
export interface SubscriptionPayment {
  id: string
  due_date: string
  value: number
  status: string
  invoice_url: string | null
  receipt_url: string | null
}

/** Plano do Lunna (GET /auth/plan). `available: false` = preços ainda não definidos, cadastro fechado. */
export interface Plan {
  available: boolean
  name?: string
  monthly_price?: number | null
  annual_price?: number | null
  annual_savings?: number
  trial_days?: number
}

export interface Company {
  id: string
  name: string
  document?: string | null
  phone?: string | null
  /** Usuário principal (quem criou a conta): só ele pode excluir a conta. */
  owner_user_id?: string | null
  /** Alguma conta de marketplace com custo e estoque no Lunna (14/12/2026) */
  lunna_stock?: boolean
  /** false = conta da administração do Lunna (não pode ser excluída pela tela). */
  deletable?: boolean
  /** ERP conectado à empresa (nome para os textos da tela); null = nenhum. */
  erp?: { key: string; name: string; status: string } | null
  tax_pct: number
  /** Despesas Operacionais padrão (% do preço de venda). */
  fixed_expenses_pct?: number
  min_margin_pct: number
  /** Margem máxima geral das promoções (opcional; null = sem teto). */
  max_margin_pct?: number | null
  /** Rotina automática da seção Promoções: ligada e em que modo (simulation = só registra; apply = aplica no ML). */
  promo_routine_enabled?: boolean
  promo_routine_mode?: 'simulation' | 'apply'
  /** Promoções: anúncios de catálogo entram na automação (com conferência de 1 em 1 hora). */
  promo_include_catalog?: boolean
  promo_schedule_hour?: number
  /** Base do custo de Ads por unidade em Anúncios e Promoções: 7, 15 ou 30 dias fechados. */
  ads_cost_days?: 7 | 15 | 30
  /** Limite máximo de investimento diário em Ads (R$) respeitado pelas sugestões de estrutura; null = não informado */
  ads_daily_budget_max?: number | null
  promo_schedule_days?: number[]
  promo_margin_basis?: 'after_ads' | 'before_ads'
  promo_price_target?: 'min' | 'max'
  promo_allow_lightning?: boolean
  /** Limites do produto valem para todas as variações e anúncios do SKU (padrão ligado). */
  promo_limits_follow_product?: boolean
  /** Renovar o desconto próprio quando ele vence. */
  promo_renew_own_discount?: boolean
  /** Teto de desconto sobre o preço cheio (%); null = sem teto. */
  promo_max_discount_pct?: number | null
  abc_cut_a: number
  abc_cut_b: number
  group_up_pct: number
  group_down_pct: number
  /** Plano de ação com IA via OpenRouter (DECISOES.md §10) — por empresa. */
  /** @deprecated IA única do Lunna (10/12/2026): a API não manda mais. */
  ai_model?: string | null
  /** modelo da OpenRouter para gerar imagens (Curva ABC › Gerar fotos) */
  ai_image_model?: string | null
  /** `true` quando a empresa tem chave **e** modelo configurados. */
  ai_configured: boolean
  /** Créditos para imagens com IA (22/12/2026): saldo e se a empresa não paga por imagens. */
  image_credits?: { balance: number; free: boolean }
  ai_text_usage?: AiTextUsage
  /** Marcas da IA em uso, pelos modelos do Painel do Lunna ("claude", "gemini"): logotipo ao lado dos botões. */
  ai_brands?: { text: string[]; image: string[] }
  /** `"…" + últimos 4 caracteres da chave`, ou `null` sem chave. A chave em si nunca vem da API. */
  /** @deprecated IA única do Lunna (10/12/2026): a API não manda mais. */
  ai_key_hint?: string | null
}

/**
 * `ai_configured`/`ai_key_hint` são derivados pela API — nunca enviados.
 * `openrouter_api_key`/`remove_openrouter_api_key` não existem no shape de
 * leitura (`Company`): a chave em si nunca é devolvida pela API.
 */
export type CompanyUpdatePayload = Partial<Omit<Company, 'id' | 'ai_configured' | 'ai_key_hint'>> & {
  openrouter_api_key?: string
  remove_openrouter_api_key?: boolean
}

export interface SyncRun {
  id: string
  started_at: string
  finished_at: string | null
  ok: boolean | null
  items: number | null
  orders: number | null
  detail: string | null
}

export type MlAccountStatus = 'active' | 'reauth_required'

export type AccountSettings = Pick<Company, 'tax_pct' | 'fixed_expenses_pct' | 'min_margin_pct' | 'max_margin_pct' | 'ads_cost_days' | 'ads_daily_budget_max' |
  'promo_routine_enabled' | 'promo_routine_mode' | 'promo_include_catalog' |
  'promo_schedule_hour' | 'promo_schedule_days' | 'promo_margin_basis' | 'promo_price_target' |
  'promo_allow_lightning' | 'promo_limits_follow_product' | 'promo_renew_own_discount' | 'promo_max_discount_pct'>

/** Perfil fiscal (28/12/2026): DC-e só para Pessoa Física e PJ não contribuinte. */
export type FiscalProfile = 'pf' | 'pj_nao_contribuinte' | 'pj_contribuinte'

export interface MlAccount {
  id: string
  seller_id: number
  /** CPF ou CNPJ do vendedor no ML (null até a primeira leitura) */
  doc_type?: 'CPF' | 'CNPJ' | null
  /** Escolhido em Configurações > Contas (null = automático) e o que vale */
  fiscal_profile?: FiscalProfile | null
  effective_fiscal_profile?: FiscalProfile
  /** O cadastro no ML tem Inscrição Estadual (orienta o perfil de conta CNPJ) */
  state_tax_id_present?: boolean | null
  /** A conta usa DC-e em Vendas */
  content_declaration?: boolean
  /** De onde vêm custo e estoque desta conta (14/12/2026): 'erp' (sincronizado do ERP) ou 'lunna' (lançamentos, PEPS) */
  cost_source?: 'erp' | 'lunna'
  nickname: string
  status: MlAccountStatus
  last_error: string | null
  connected_at: string
  /** ROAS Objetivo do Ads desta conta (Configurações › Ads) */
  ads_roas_target_enabled?: boolean
  ads_roas_target?: number | null
  /** Configurações por conta (15/12/2026): impostos, margens, Anúncios, Ads e Promoções (mesmos nomes da empresa) */
  settings?: AccountSettings
  last_sync: SyncRun | null
  /** Última sincronização que deu certo (aviso "Mercado Livre sem atualizar desde HH:MM", 28/11/2026). */
  last_ok_sync_at?: string | null
  /** Conta marcada, mas o Lunna ainda está tentando renovar o acesso sozinho. */
  auth_retrying?: boolean
}

/** `POST /auth/sign_in` / `POST /auth/sign_up` — corpo da resposta. */
export interface AuthResponse {
  token: string
  user: User
  company: Company
  ml_accounts: MlAccount[]
  subscription?: Subscription
}

/** `GET /api/me`. */
export interface MeResponse {
  user: User
  company: Company
  ml_accounts: MlAccount[]
  subscription?: Subscription
}

/** Toda falha da API do Lunna. */
export interface ApiErrorBody {
  errors: string[]
}
