import { computed, ref } from 'vue'
import { useSessionStore } from '../stores/session'
import type { AccountSettings, MlAccount } from '../types/api'

/**
 * Configurações por conta de canal de venda (15/12/2026, pedido do dono): impostos e margens (Empresa) e as guias
 * Anúncios, Ads e Promoções. A conta em edição é a mesma em todas as guias (começa na conta escolhida no menu).
 * Salva em `PATCH /api/ml_accounts/:id/settings`; "copiar de outra conta" em `POST .../settings/copy`.
 */
const editingId = ref<string | null>(null)

export function useAccountSettings() {
  const { $api } = useNuxtApp()
  const session = useSessionStore()

  const accountId = computed<string | null>({
    get: () => (editingId.value && session.mlAccounts.some((a) => a.id === editingId.value) ? editingId.value : session.selectedAccountId),
    set: (v) => { editingId.value = v }
  })
  const account = computed<MlAccount | null>(() => session.mlAccounts.find((a) => a.id === accountId.value) ?? null)
  /** valores da conta (o que faltar vem da empresa) */
  const settings = computed<Partial<AccountSettings>>(() => ({ ...(session.company ?? {}), ...(account.value?.settings ?? {}) }))

  function store(updated: MlAccount) {
    session.setAccounts(session.mlAccounts.map((a) => (a.id === updated.id ? { ...a, ...updated } : a)))
  }

  async function save(patch: Partial<AccountSettings>) {
    if (!account.value) throw new Error('Escolha uma conta.')
    const res = await $api<{ ml_account: MlAccount }>(`/api/ml_accounts/${account.value.id}/settings`, { method: 'PATCH', body: patch })
    store(res.ml_account)
    return res.ml_account
  }

  /** salva numa conta qualquer (ex.: "aplicar em todas as contas") */
  async function saveFor(id: string, patch: Partial<AccountSettings>) {
    const res = await $api<{ ml_account: MlAccount }>(`/api/ml_accounts/${id}/settings`, { method: 'PATCH', body: patch })
    store(res.ml_account)
    return res.ml_account
  }

  async function copyFrom(fromId: string) {
    if (!account.value) throw new Error('Escolha uma conta.')
    const res = await $api<{ ml_account: MlAccount }>(`/api/ml_accounts/${account.value.id}/settings/copy`, { method: 'POST', body: { from_account_id: fromId } })
    store(res.ml_account)
    return res.ml_account
  }

  return { accountId, account, settings, save, saveFor, copyFrom }
}
