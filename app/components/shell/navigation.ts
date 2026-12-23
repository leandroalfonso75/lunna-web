import {
  ArchiveBoxIcon, BanknotesIcon, CalculatorIcon, ChartBarIcon, ChatBubbleLeftRightIcon, Cog6ToothIcon, CubeIcon, EnvelopeIcon, HomeIcon,
  CreditCardIcon, ListBulletIcon, MegaphoneIcon, QuestionMarkCircleIcon, ShieldCheckIcon, ShoppingBagIcon, SignalIcon, SparklesIcon,
  PhotoIcon, TagIcon
} from '@heroicons/vue/24/outline'
import type { Component } from 'vue'

/**
 * Menu do novo layout (27/11/2026): agrupado pelo que a pessoa vai fazer (vender, cuidar do catálogo, atender, gerir),
 * para caber inteiro numa tela de notebook (1366×768) sem rolar.
 */
export interface NavItem { to: string; label: string; icon: Component; keywords?: string }
export interface NavGroup { label: string; items: NavItem[] }

/**
 * Menu por escopo (15/12/2026, pedido do dono):
 * - GERAL: o que vale para a empresa toda, independente da conta (Visão geral, Produtos, Estoque, Financeiro, Calculadora
 *   de Preços);
 * - POR CONTA DE CANAL DE VENDA (Mercado Livre hoje; Shopee e outros depois): cada seção mostra só a conta escolhida.
 * O Radar Mercado Livre fica fora do menu em produção (só no ambiente de desenvolvimento).
 */
export const GENERAL_ITEMS: NavItem[] = [
  { to: '/', label: 'Visão geral', icon: HomeIcon, keywords: 'painel inicio dashboard resumo' },
  { to: '/produtos', label: 'Produtos', icon: CubeIcon, keywords: 'erp olist sku' },
  { to: '/estoque', label: 'Estoque', icon: ArchiveBoxIcon, keywords: 'full reposição' },
  { to: '/financeiro', label: 'Financeiro', icon: BanknotesIcon, keywords: 'dre repasses despesas' },
  { to: '/calculadora', label: 'Calculadora de Preços', icon: CalculatorIcon, keywords: 'preço margem tarifa frete simular' }
]

/** Seções de cada conta, em grupos curtos para a leitura rápida. */
export const ACCOUNT_SECTIONS: NavGroup[] = [
  {
    label: 'Vendas e marketing',
    items: [
      { to: '/vendas', label: 'Vendas', icon: ShoppingBagIcon, keywords: 'pedidos lucro' },
      { to: '/anuncios', label: 'Anúncios', icon: ListBulletIcon, keywords: 'mlb catalogo' },
      { to: '/promocoes', label: 'Promoções', icon: TagIcon, keywords: 'desconto oferta' },
      { to: '/ads', label: 'Ads', icon: MegaphoneIcon, keywords: 'publicidade campanhas acos roas' },
      { to: '/curva-abc', label: 'Curva ABC', icon: ChartBarIcon, keywords: 'fotos ia modelo' }
    ]
  },
  {
    label: 'Atendimento',
    items: [
      { to: '/perguntas', label: 'Perguntas', icon: QuestionMarkCircleIcon, keywords: 'responder compradores' },
      { to: '/mensagens', label: 'Mensagens', icon: EnvelopeIcon, keywords: 'pós-venda' },
      { to: '/reclamacoes', label: 'Reclamações', icon: ChatBubbleLeftRightIcon, keywords: 'mediação devolução' }
    ]
  }
]
export const ACCOUNT_ITEMS: NavItem[] = ACCOUNT_SECTIONS.flatMap((g) => g.items)

export const RADAR_ITEM: NavItem = { to: '/radar-ml', label: 'Radar Mercado Livre', icon: SignalIcon, keywords: 'concorrência coleta' }

/** Radar só no ambiente de desenvolvimento (ou com NUXT_PUBLIC_SHOW_RADAR=true). */
export function radarVisible(flag?: unknown): boolean {
  return import.meta.dev === true || flag === true || flag === 'true'
}

/** Página de uma conta de canal de venda (as demais são gerais). */
export function isAccountPath(path: string): boolean {
  return ACCOUNT_ITEMS.some((i) => isActivePath(path, i.to))
}

/** Canais de venda: cor e sigla do selo da conta no menu (preparado para outros canais). */
export const CHANNELS: Record<string, { label: string; short: string; bg: string; ink: string }> = {
  mercado_livre: { label: 'Mercado Livre', short: 'ML', bg: '#FFE600', ink: '#2D3277' },
  shopee: { label: 'Shopee', short: 'SP', bg: '#EE4D2D', ink: '#FFFFFF' }
}

/** Todos os grupos (busca rápida e testes): Geral, as seções por conta e o Radar. */
export const NAV_GROUPS: NavGroup[] = [
  { label: 'Geral', items: GENERAL_ITEMS },
  ...ACCOUNT_SECTIONS,
  { label: 'Outros', items: [RADAR_ITEM] }
]

export const SETTINGS_ITEM: NavItem = { to: '/configuracoes', label: 'Configurações', icon: Cog6ToothIcon, keywords: 'empresa usuários contas impostos' }
export const SUBSCRIPTION_ITEM: NavItem = { to: '/assinatura', label: 'Assinatura', icon: CreditCardIcon, keywords: 'plano pagamento teste' }
/** Créditos para imagens com IA (22/12/2026): saldo, compra de pacotes e extrato; todos veem, só administradores compram. */
export const CREDITS_ITEM: NavItem = { to: '/creditos', label: 'Créditos para imagens com IA', icon: PhotoIcon, keywords: 'créditos imagens fotos ia comprar pix pacote saldo' }
export const PLATFORM_ITEM: NavItem = { to: '/admin', label: 'Painel do Lunna', icon: ShieldCheckIcon, keywords: 'clientes assinaturas planos preços' }

/** Itens da área "Conta": Configurações; Assinatura (administrador da conta); Painel do Lunna (administrador do Lunna). */
export function accountItems(user: { role?: string; platform_admin?: boolean } | null | undefined): NavItem[] {
  return [
    SETTINGS_ITEM,
    ...(user?.role === 'admin' ? [SUBSCRIPTION_ITEM] : []),
    CREDITS_ITEM,
    ...(user?.platform_admin ? [PLATFORM_ITEM] : [])
  ]
}

/** Atalhos de ação na busca rápida (Ctrl+K), além das páginas. */
export const QUICK_ACTIONS: NavItem[] = [
  { to: '/produtos/ia/novo', label: 'Criar Produto com IA', icon: SparklesIcon, keywords: 'novo cadastro kit variações' },
  { to: '/perguntas', label: 'Responder perguntas', icon: QuestionMarkCircleIcon, keywords: 'atender' },
  { to: '/vendas?period=today', label: 'Vendas de hoje', icon: ShoppingBagIcon, keywords: 'hoje pedidos' },
  { to: '/estoque?envio=1', label: 'Montar envio Full', icon: ArchiveBoxIcon, keywords: 'fulfillment reposição plano envio' }
]

export function isActivePath(path: string, to: string): boolean {
  const base = to.split('?')[0] ?? to
  if (base === '/') return path === '/'
  return path === base || path.startsWith(`${base}/`)
}

/** Busca sem acento e sem diferenciar maiúsculas. */
export function matches(item: NavItem, query: string): boolean {
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const q = norm(query.trim())
  if (!q) return true
  return norm(`${item.label} ${item.keywords ?? ''}`).includes(q)
}
