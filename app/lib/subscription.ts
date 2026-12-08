import type { Plan, Subscription } from '../types/api'

/** Páginas que abrem mesmo com a assinatura inativa. */
const ALWAYS_OPEN = ['/assinatura', '/login', '/cadastro']

/** Para onde mandar (ou null para seguir), conforme a assinatura e o painel do Lunna. */
export function subscriptionRedirect(path: string, state: { hasAccess: boolean; isPlatformAdmin: boolean }): string | null {
  const base = path.split('?')[0] ?? path
  const isAdminArea = base === '/admin' || base.startsWith('/admin/')
  if (isAdminArea) return state.isPlatformAdmin ? null : '/'
  if (state.hasAccess || ALWAYS_OPEN.includes(base)) return null
  return '/assinatura'
}

export const brl = (value: number | null | undefined): string =>
  value == null ? '—' : value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/** "08/12/2026" no fuso de São Paulo. */
export function dateBR(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })
}

export function cycleLabel(cycle: string | null | undefined): string {
  return cycle === 'annual' ? 'Anual' : cycle === 'monthly' ? 'Mensal' : '—'
}

/** Aviso do topo: teste acabando ou pagamento em atraso (null = nada a avisar). */
export function subscriptionNotice(sub: Subscription | null | undefined): string | null {
  if (!sub || !sub.access) return null
  if (sub.status === 'trialing' && sub.trial_days_left != null) {
    const days = sub.trial_days_left
    return days <= 1 ? 'Seu teste grátis termina hoje.' : `Teste grátis: faltam ${days} dias.`
  }
  if (sub.status === 'past_due') return 'Não conseguimos cobrar sua assinatura. Atualize o pagamento para não perder o acesso.'
  if (sub.status === 'canceled' && sub.access_until) return `Assinatura cancelada: acesso até ${dateBR(sub.access_until)}.`
  return null
}

/** "R$ 1.999,00 por ano (economize R$ 398,80)" */
export function planPriceLabel(plan: Plan, cycle: 'monthly' | 'annual'): string {
  if (cycle === 'annual') return `${brl(plan.annual_price)} por ano`
  return `${brl(plan.monthly_price)} por mês`
}

/** Máscara de CPF/CNPJ enquanto digita. */
export function formatDocument(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 14)
  if (d.length <= 11) {
    return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2')
  }
  return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2')
}

/** Máscara de telefone: (11) 98765-4321 */
export function formatPhone(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 11)
  if (d.length <= 2) return d
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  const split = d.length === 11 ? 7 : 6
  return `(${d.slice(0, 2)}) ${d.slice(2, split)}-${d.slice(split)}`
}
