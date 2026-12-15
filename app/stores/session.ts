import { defineStore } from 'pinia'
import type { Company, MlAccount, Subscription, User } from '../types/api'

/**
 * Escolhe a conta a selecionar: mantém a atual se ainda existir, senão a
 * preferida (lida do cookie `lunna_account` por `plugins/account-cookie.ts`),
 * senão a primeira. A store não toca em cookie: `useCookie` numa action
 * chamada depois de um `await` no SSR perde o contexto do Nuxt (NUXT_E1001).
 */
function pickSelectedAccountId(accounts: MlAccount[], current: string | null, preferred: string | null): string | null {
  if (current && accounts.some((a) => a.id === current)) return current
  if (preferred && accounts.some((a) => a.id === preferred)) return preferred
  return accounts[0]?.id ?? null
}

export const useSessionStore = defineStore('session', {
  state: () => ({
    user: null as User | null,
    company: null as Company | null,
    mlAccounts: [] as MlAccount[],
    selectedAccountId: null as string | null,
    preferredAccountId: null as string | null,
    /** Seções gerais (Visão geral, Estoque, Financeiro; 15/12/2026): 'all' = todas as contas somadas, ou uma conta. */
    generalScope: 'all' as string,
    subscription: null as Subscription | null
  }),

  getters: {
    isAuthenticated: (state) => !!state.user,
    isAdmin: (state) => state.user?.role === 'admin',
    isPlatformAdmin: (state) => state.user?.platform_admin === true,
    /** Pode usar o Lunna? (sem assinatura carregada ainda, não barra; a API barra de todo jeito). */
    hasAccess: (state) => state.subscription?.access !== false,
    selectedAccount: (state): MlAccount | null =>
      state.mlAccounts.find((a) => a.id === state.selectedAccountId) ?? null,
    /** Configuração da conta escolhida (Configurações por conta, 15/12/2026); sem ela, a da empresa. */
    accountSettings: (state): Partial<Company> => {
      const acc = state.mlAccounts.find((a) => a.id === state.selectedAccountId)
      return { ...(state.company ?? {}), ...(acc?.settings ?? {}) }
    },
    /** `account_id` das seções gerais: 'all' (só com 2+ contas) ou a conta escolhida no filtro. */
    generalAccountId: (state): string | null => {
      if (!state.mlAccounts.length) return state.selectedAccountId
      if (state.mlAccounts.length === 1) return state.mlAccounts[0]!.id
      if (state.generalScope !== 'all' && state.mlAccounts.some((a) => a.id === state.generalScope)) return state.generalScope
      return 'all'
    }
  },

  actions: {
    setSession(user: User, company: Company, mlAccounts: MlAccount[]) {
      this.user = user
      this.company = company
      this.setAccounts(mlAccounts)
    },

    setSubscription(subscription: Subscription | null | undefined) {
      this.subscription = subscription ?? null
    },

    /** Atualiza só a empresa — usado depois de `PATCH /api/company` (aba Empresa). */
    setCompany(company: Company) {
      this.company = company
    },

    /** Atualiza a lista de contas mantendo a seleção quando possível. */
    setAccounts(mlAccounts: MlAccount[]) {
      this.mlAccounts = mlAccounts
      this.selectedAccountId = pickSelectedAccountId(mlAccounts, this.selectedAccountId, this.preferredAccountId)
    },

    selectAccount(id: string) {
      this.selectedAccountId = id
    },

    setGeneralScope(scope: string) {
      this.generalScope = scope
    },

    clear() {
      this.user = null
      this.company = null
      this.mlAccounts = []
      this.selectedAccountId = null
      this.subscription = null
    }
  }
})
