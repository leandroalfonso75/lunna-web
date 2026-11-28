import type { MlAccount } from '../types/api'

/**
 * Aviso no topo quando a sincronização com o Mercado Livre parar (28/11/2026: em 27/11 ela ficou 20 horas parada sem
 * ninguém perceber). Mostra a partir de STALE_MINUTES sem uma rodada que deu certo, ou com a conta marcada.
 */
export const STALE_MINUTES = 30

export interface MlSyncAlert {
  since: string | null
  /** retrying = o Lunna ainda tenta renovar sozinho; reauth = precisa autorizar de novo; stale = atrasada. */
  kind: 'retrying' | 'reauth' | 'stale'
  detail: string
}

export function mlSyncAlert(account: MlAccount | null | undefined, now: Date = new Date()): MlSyncAlert | null {
  if (!account) return null
  const since = account.last_ok_sync_at ?? null
  const ageMin = since ? (now.getTime() - new Date(since).getTime()) / 60000 : Infinity
  if (account.status === 'reauth_required') {
    return account.auth_retrying
      ? { since, kind: 'retrying', detail: 'O acesso à conta falhou; o Lunna está tentando renovar sozinho a cada 15 minutos.' }
      : { since, kind: 'reauth', detail: 'O Mercado Livre recusou o acesso: é preciso autorizar a conta de novo.' }
  }
  if (ageMin < STALE_MINUTES) return null
  return { since, kind: 'stale', detail: account.last_error || 'A sincronização está atrasada; o Lunna segue tentando a cada 5 minutos.' }
}

/** "27/11 20:51" (ou só "20:51" se for hoje). */
export function sinceLabel(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'a conexão'
  const d = new Date(iso)
  const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  return d.toDateString() === now.toDateString() ? time : `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${time}`
}
