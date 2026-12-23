/**
 * Página inicial pública (23/12/2026): textos de oferta e o link do WhatsApp. Planos e preços seguem o plano de
 * lançamento aprovado pelo dono; os pacotes de imagens são os configurados no Painel do Lunna em 22/12/2026
 * (Créditos para imagens com IA). Mudou no Painel, mude aqui.
 */
export const DEMO_MESSAGE = 'Olá! Quero agendar uma demonstração do Lunna.'
export const FOUNDER_MESSAGE = 'Olá! Quero ser cliente fundador do Lunna.'
export const WAITLIST_MESSAGE = 'Quero entrar na lista de espera do Lunna'

/** Link do WhatsApp com a mensagem pronta. Sem número configurado, o WhatsApp abre para escolher o contato. */
export function whatsappLink(number: string | undefined | null, text: string): string {
  const digits = String(number ?? '').replace(/\D/g, '')
  const base = digits ? `https://wa.me/${digits}` : 'https://wa.me/'
  return `${base}?text=${encodeURIComponent(text)}`
}

export interface LandingPlan {
  key: string; name: string; sales: string; monthly: number; annual: number; founder: number; texts: number; note?: string
}

export const PLANS: LandingPlan[] = [
  { key: 'inicio', name: 'Início', sales: 'até 500 vendas por mês', monthly: 147, annual: 1470, founder: 1176, texts: 150 },
  { key: 'crescimento', name: 'Crescimento', sales: 'até 2.500 vendas por mês', monthly: 297, annual: 2970, founder: 2376, texts: 500, note: 'Para quem investe em Ads' },
  { key: 'escala', name: 'Escala', sales: 'até 10.000 vendas por mês', monthly: 497, annual: 4970, founder: 3976, texts: 1000 }
]

export const PLAN_INCLUDES = [
  '1 conta do Mercado Livre',
  'Todas as funções',
  'IA de texto incluída, sem contratar nada à parte',
  'Suporte por WhatsApp e e-mail em dias úteis'
]

/** Pacotes de créditos para imagens com IA (Painel do Lunna, 22/12/2026). */
export const IMAGE_PACKS = [
  { credits: 10, price: 17 },
  { credits: 30, price: 48 },
  { credits: 50, price: 75 },
  { credits: 100, price: 145 }
]
/** Imagens não vêm no plano nem no teste (contrato, 1.6): só os pacotes. Validade dos créditos (Painel do Lunna). */
export const IMAGE_VALIDITY_MONTHS = 12

export const FOUNDER_DEADLINE = '31/01/2027'

export function money(v: number, cents = false): string {
  return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 })
}
