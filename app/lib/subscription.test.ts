import { describe, expect, it } from 'vitest'
import { formatDocument, formatPhone, subscriptionNotice, subscriptionRedirect } from './subscription'
import type { Subscription } from '../types/api'

const sub = (s: Partial<Subscription>): Subscription => ({
  access: true, blocked: false, blocked_reason: null, status: 'trialing', label: 'Em teste', cycle: 'monthly', price: 199.9,
  trial_ends_at: null, trial_days_left: 5, current_period_ends_at: null, ...s
})

describe('subscription', () => {
  it('sem acesso, só a tela de assinatura abre', () => {
    expect(subscriptionRedirect('/vendas', { hasAccess: false, isPlatformAdmin: false })).toBe('/assinatura')
    expect(subscriptionRedirect('/assinatura', { hasAccess: false, isPlatformAdmin: false })).toBeNull()
    expect(subscriptionRedirect('/vendas', { hasAccess: true, isPlatformAdmin: false })).toBeNull()
  })

  it('painel do Lunna só para administradores do Lunna (mesmo com a assinatura inativa)', () => {
    expect(subscriptionRedirect('/admin', { hasAccess: true, isPlatformAdmin: false })).toBe('/')
    expect(subscriptionRedirect('/admin/plano', { hasAccess: false, isPlatformAdmin: true })).toBeNull()
  })

  it('avisa teste acabando e pagamento em atraso', () => {
    expect(subscriptionNotice(sub({}))).toBe('Teste grátis: faltam 5 dias.')
    expect(subscriptionNotice(sub({ trial_days_left: 1 }))).toBe('Seu teste grátis termina hoje.')
    expect(subscriptionNotice(sub({ status: 'past_due', trial_days_left: null }))).toContain('Atualize o pagamento')
    expect(subscriptionNotice(sub({ status: 'courtesy', trial_days_left: null }))).toBeNull()
  })

  it('máscaras de CPF, CNPJ e telefone', () => {
    expect(formatDocument('52998224725')).toBe('529.982.247-25')
    expect(formatDocument('11222333000181')).toBe('11.222.333/0001-81')
    expect(formatPhone('11987654321')).toBe('(11) 98765-4321')
    expect(formatPhone('1133334444')).toBe('(11) 3333-4444')
  })
})
