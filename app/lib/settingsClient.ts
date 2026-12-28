import type { Company, CompanyUpdatePayload, MlAccount, SyncRun, User, UserRole } from '../types/api'
import type { PermissionOption, Permissions } from './permissions'

type ApiFn = (path: string, options?: Record<string, unknown>) => Promise<any>

export interface UserCreatePayload {
  name: string
  email: string
  password: string
  role: UserRole
  permissions?: Permissions
}

export interface UserUpdatePayload {
  name?: string
  role?: UserRole
  password?: string
  permissions?: Permissions
}

/** Situação da conexão de um ERP (hoje só o Olist traz dados; ver GET /api/erp). */
export interface ErpConnection {
  configured: boolean
  connected: boolean
  status?: string
  error?: string | null
  connected_at?: string
  connected_by?: string | null
  products_count?: number
  costs?: { status: 'ok' | 'forbidden' | 'error' | null; checked_at: string | null }
  /** Token da API v2 do Olist (notas de devolução): nunca volta para a tela, só os 4 últimos caracteres. */
  api_v2?: { saved: boolean; hint: string | null; status: 'ok' | 'error' | null; account: string | null; checked_at: string | null }
  last_sync?: {
    status: 'running' | 'success' | 'failed'
    products_count: number | null
    error: string | null
    started_at: string
    finished_at: string | null
  } | null
}

export interface ErpProvider {
  key: string
  name: string
  /** false = integração ainda não pronta ("em breve"). */
  available: boolean
  description: string
  connection: ErpConnection | null
}

export interface ConnectMlAccountResponse {
  code: string
  ml_account: MlAccount
}

/**
 * Fábrica pura das chamadas de Configurações (empresa, usuários, contas do
 * Mercado Livre, sincronização). Livre de composables do Nuxt para dar para
 * testar direto contra `$api` (ver settingsClient.test.ts) —
 * `composables/useSettings.ts` só conecta isto ao `$api` real.
 */
export function createSettingsClient(api: ApiFn) {
  return {
    getCompany(): Promise<{ company: Company }> {
      return api('/api/company')
    },

    updateCompany(payload: CompanyUpdatePayload): Promise<{ company: Company }> {
      return api('/api/company', { method: 'PATCH', body: payload })
    },

    /** `sections`/`flags`: o que a tela de permissões mostra (vem da API, na ordem do menu). */
    /** Exclui a conta e TODOS os dados (só o usuário principal; senha e nome exato da empresa). */
    deleteCompany(body: { password: string; confirm_name: string }): Promise<void> {
      return api('/api/company', { method: 'DELETE', body })
    },

    listUsers(): Promise<{ users: User[]; sections: PermissionOption[]; flags: PermissionOption[] }> {
      return api('/api/users')
    },

    createUser(payload: UserCreatePayload): Promise<{ user: User }> {
      return api('/api/users', { method: 'POST', body: payload })
    },

    updateUser(id: string, payload: UserUpdatePayload): Promise<{ user: User }> {
      return api(`/api/users/${id}`, { method: 'PATCH', body: payload })
    },

    deleteUser(id: string): Promise<void> {
      return api(`/api/users/${id}`, { method: 'DELETE' })
    },

    listMlAccounts(): Promise<{ ml_accounts: MlAccount[] }> {
      return api('/api/ml_accounts')
    },

    authorizeMlAccount(): Promise<{ url: string }> {
      return api('/api/ml_accounts/authorize', { method: 'POST' })
    },

    /**
     * Troca o `code`/`state` que `GET /auth/ml/callback` devolveu na URL
     * (DECISOES.md §5) pela conta conectada. Erro vem com `{errors, code}`
     * (403/409/422) — `code` mapeado em `lib/mlCallback.ts`.
     */
    connectMlAccount(code: string, state: string): Promise<ConnectMlAccountResponse> {
      return api('/api/ml_accounts/connect', { method: 'POST', body: { code, state } })
    },

    /** Configurações da conta (admin): perfil fiscal (pf, pj_nao_contribuinte, pj_contribuinte; vazio = automático). */
    updateMlAccount(id: string, body: { fiscal_profile?: string }): Promise<{ ml_account: MlAccount }> {
      return api(`/api/ml_accounts/${id}`, { method: 'PATCH', body })
    },

    deleteMlAccount(id: string): Promise<void> {
      return api(`/api/ml_accounts/${id}`, { method: 'DELETE' })
    },

    syncNow(accountId: string): Promise<{ run_id: string }> {
      return api(`/api/sync?account_id=${accountId}`, { method: 'POST' })
    },

    /** ERPs que a empresa pode conectar (Configurações › ERP) e a situação de cada um. */
    listErpProviders(): Promise<{ providers: ErpProvider[] }> {
      return api('/api/erp')
    },

    /** Só administradores: URL do Olist para autorizar (ou reautorizar); o retorno volta em `?aba=erp&olist=`. */
    authorizeOlist(): Promise<{ url: string }> {
      return api('/api/olist/authorize', { method: 'POST' })
    },

    syncOlist(): Promise<{ already_running: boolean }> {
      return api('/api/olist/sync', { method: 'POST' })
    },

    /** Só administradores: apaga a conexão (os produtos já lidos ficam no Lunna). */
    disconnectOlist(): Promise<void> {
      return api('/api/olist', { method: 'DELETE' })
    },

    /** Só administradores: token da API v2 do Olist, testado antes de gravar (notas de devolução). */
    saveOlistApiV2Token(token: string): Promise<{ olist: ErpConnection }> {
      return api('/api/olist/api_v2_token', { method: 'PUT', body: { token } })
    },

    testOlistApiV2Token(): Promise<{ olist: ErpConnection }> {
      return api('/api/olist/api_v2_token/test', { method: 'POST' })
    },

    removeOlistApiV2Token(): Promise<void> {
      return api('/api/olist/api_v2_token', { method: 'DELETE' })
    },

    listSyncRuns(accountId: string, limit = 20): Promise<{ runs: SyncRun[] }> {
      return api(`/api/sync/runs?account_id=${accountId}&limit=${limit}`)
    }
  }
}

export type SettingsClient = ReturnType<typeof createSettingsClient>
