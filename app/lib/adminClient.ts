import type { AiTextUsage, Plan, Subscription, SubscriptionStatus } from '../types/api'

type ApiFn = (path: string, options?: Record<string, unknown>) => Promise<any>

export interface AdminCompany {
  id: string
  name: string
  document: string | null
  document_kind: 'cpf' | 'cnpj' | null
  phone: string | null
  created_at: string
  owner: { id: string; name: string; email: string } | null
  users_count: number
  ml_accounts_count: number
  blocked_at: string | null
  subscription: Subscription & { notes: string | null; plan_id?: number | null; implementation?: { status: string | null; url: string | null } | null }
  ai_text_usage?: AiTextUsage
  users?: { id: string; name: string; email: string; role: string; owner: boolean; created_at: string }[]
}

export interface AdminCompanyUpdate {
  name?: string
  document?: string
  phone?: string
  blocked?: boolean
  blocked_reason?: string
  subscription?: { status?: SubscriptionStatus; cycle?: 'monthly' | 'annual'; trial_ends_at?: string; notes?: string; plan_id?: number; founder?: boolean }
}

/** IA única do Lunna (Painel do Lunna › Inteligência artificial, 10/12/2026). A chave nunca volta da API: só os 4 últimos. */
export interface AdminAi {
  configured: boolean
  key_hint: string | null
  text_model: string
  vision_model: string | null
  image_model: string
  updated_by: string | null
  updated_at: string | null
  alert: { model: string | null; message: string; at: string } | null
}
export interface AdminAiUsageMonth {
  companies: { company_id: string; company: string; calls: number; cost_usd: number }[]
  total_cost_usd: number
  calls: number
}
export interface AdminAiResponse { ai: AdminAi; usage: { atual: AdminAiUsageMonth; anterior: AdminAiUsageMonth } }
export interface AdminAiUpdate {
  openrouter_api_key?: string
  remove_openrouter_api_key?: boolean
  ai_text_model?: string
  ai_vision_model?: string | null
  ai_image_model?: string
}

/** Painel do administrador do Lunna (/api/admin/*): clientes, assinaturas e preços do plano. */
export function createAdminClient(api: ApiFn) {
  return {
    companies(query: { q?: string; status?: string } = {}): Promise<{ companies: AdminCompany[]; summary: { total: number; blocked: number; by_status: Record<string, number> } }> {
      const clean: Record<string, string> = {}
      if (query.q) clean.q = query.q
      if (query.status) clean.status = query.status
      return api('/api/admin/companies', { query: clean })
    },
    company(id: string): Promise<{ company: AdminCompany }> {
      return api(`/api/admin/companies/${id}`)
    },
    updateCompany(id: string, body: AdminCompanyUpdate): Promise<{ company: AdminCompany }> {
      return api(`/api/admin/companies/${id}`, { method: 'PATCH', body })
    },
    /** Exclui a conta do cliente e todos os dados (senha do administrador do Lunna + nome exato da empresa). */
    deleteCompany(id: string, body: { password: string; confirm_name: string }): Promise<void> {
      return api(`/api/admin/companies/${id}`, { method: 'DELETE', body })
    },
    setOwnerPassword(id: string, password: string): Promise<void> {
      return api(`/api/admin/companies/${id}/owner_password`, { method: 'POST', body: { password } })
    },
    /** Os 3 planos (23/12/2026). */
    plans(): Promise<{ plans: AdminPlan[] }> {
      return api('/api/admin/plans')
    },
    updatePlanById(id: number, body: Partial<AdminPlan>): Promise<{ plans: AdminPlan[] }> {
      return api(`/api/admin/plans/${id}`, { method: 'PATCH', body })
    },
    /** Cobrança avulsa da implantação (mensal). */
    chargeImplementation(companyId: string): Promise<{ company: AdminCompany }> {
      return api(`/api/admin/companies/${companyId}/implementation`, { method: 'POST' })
    },
    plan(): Promise<{ plan: Plan }> {
      return api('/api/admin/plan')
    },
    ai(): Promise<AdminAiResponse> {
      return api('/api/admin/ai')
    },
    /** Confere os modelos na OpenRouter antes de salvar (a API devolve 422 com o motivo). */
    updateAi(body: AdminAiUpdate): Promise<AdminAiResponse> {
      return api('/api/admin/ai', { method: 'PATCH', body })
    },
    updatePlan(body: { monthly_price?: number | null; annual_price?: number | null; trial_days?: number; name?: string }): Promise<{ plan: Plan }> {
      return api('/api/admin/plan', { method: 'PATCH', body })
    }
  }
}

export type AdminClient = ReturnType<typeof createAdminClient>

/** Plano no Painel do Lunna (23/12/2026). */
export interface AdminPlan {
  id: number; key: string | null; name: string; active: boolean; trial_days: number
  monthly_price: number | null; annual_price: number | null; founder_annual_price: number | null; implementation_fee: number | null
  sales_limit: number | null; text_limit: number | null; trial_text_limit: number; ml_accounts_limit: number | null; subscriptions: number
}
