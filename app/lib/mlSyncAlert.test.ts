import { describe, expect, it } from 'vitest'
import { mlSyncAlert, sinceLabel } from './mlSyncAlert'
import type { MlAccount } from '../types/api'

/** Aviso "Mercado Livre sem atualizar desde HH:MM" (28/11/2026). */
const now = new Date('2026-11-28T14:30:00')
const acc = (over: Partial<MlAccount> = {}) => ({ id: 'a', seller_id: 1, nickname: 'LOJA', status: 'active', last_error: null, connected_at: '', last_sync: null, last_ok_sync_at: '2026-11-28T14:20:00', ...over }) as MlAccount

describe('aviso de sincronização do Mercado Livre', () => {
  it('sincronizando em dia: sem aviso', () => {
    expect(mlSyncAlert(acc(), now)).toBeNull()
  })

  it('mais de 30 min sem uma rodada que deu certo: atrasada, com o motivo', () => {
    const a = mlSyncAlert(acc({ last_ok_sync_at: '2026-11-28T13:50:00', last_error: 'Falha passageira ao renovar' }), now)
    expect(a).toMatchObject({ kind: 'stale', detail: 'Falha passageira ao renovar' })
    expect(sinceLabel(a!.since, now)).toBe('13:50')
  })

  it('conta marcada: tentando sozinho, ou pedindo para autorizar de novo', () => {
    expect(mlSyncAlert(acc({ status: 'reauth_required', auth_retrying: true }), now)?.kind).toBe('retrying')
    expect(mlSyncAlert(acc({ status: 'reauth_required', auth_retrying: false }), now)?.kind).toBe('reauth')
  })

  it('outro dia mostra a data', () => {
    expect(sinceLabel('2026-11-27T20:51:00', now)).toBe('27/11 20:51')
  })
})
