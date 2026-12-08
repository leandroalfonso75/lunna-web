import type { Plan, Subscription, SubscriptionStatus } from '../types/api'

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
  subscription: Subscription & { notes: string | null }
  users?: { id: string; name: string; email: string; role: string; owner: boolean; created_at: string }[]
}

export interface AdminCompanyUpdate {
  name?: string
  document?: string
  phone?: string
  blocked?: boolean
  blocked_reason?: string
  subscription?: { status?: SubscriptionStatus; cycle?: 'monthly' | 'annual'; trial_ends_at?: string; notes?: string }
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
    plan(): Promise<{ plan: Plan }> {
      return api('/api/admin/plan')
    },
    updatePlan(body: { monthly_price?: number | null; annual_price?: number | null; trial_days?: number; name?: string }): Promise<{ plan: Plan }> {
      return api('/api/admin/plan', { method: 'PATCH', body })
    }
  }
}

export type AdminClient = ReturnType<typeof createAdminClient>
