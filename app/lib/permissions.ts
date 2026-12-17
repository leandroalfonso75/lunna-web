import type { User } from '../types/api'

/**
 * Permissões por seção (a regra vive na API: `Permissions` em lunna-api). Aqui só o que a tela precisa: que página é de
 * que seção, para esconder do menu e barrar a navegação de quem não pode ver.
 */
export type PermissionLevel = 'none' | 'view' | 'edit'
export type Permissions = Record<string, PermissionLevel | boolean>

export interface PermissionOption { key: string; label: string }

export const LEVEL_OPTIONS: { value: PermissionLevel; label: string }[] = [
  { value: 'none', label: 'Sem acesso' },
  { value: 'view', label: 'Só ver' },
  { value: 'edit', label: 'Ver e alterar' }
]

/** Primeiro trecho do caminho → seção (páginas que não estão aqui são abertas: login, configurações...). */
const PATH_SECTIONS: Record<string, string> = {
  '': 'visao_geral',
  produtos: 'produtos',
  estoque: 'estoque',
  anuncios: 'anuncios',
  vendas: 'vendas',
  reclamacoes: 'reclamacoes',
  perguntas: 'perguntas',
  mensagens: 'mensagens',
  ads: 'ads',
  promocoes: 'promocoes',
  'curva-abc': 'curva_abc',
  financeiro: 'financeiro',
  calculadora: 'calculadora',
  shopee: 'anuncios',
  'radar-ml': 'radar'
}

/** Ordem do menu antigo, para achar a primeira página que a pessoa pode abrir. */
const MENU_ORDER = ['/', '/produtos', '/estoque', '/anuncios', '/vendas', '/reclamacoes', '/perguntas', '/mensagens', '/ads',
  '/promocoes', '/curva-abc', '/financeiro', '/calculadora', '/radar-ml']

export function sectionForPath(path: string): string | null {
  const first = (path.split('?')[0] ?? '').split('/')[1] ?? ''
  return first in PATH_SECTIONS ? PATH_SECTIONS[first]! : null
}

export function canView(user: User | null | undefined, section: string | null): boolean {
  if (!section) return true
  if (!user) return false
  if (user.role === 'admin') return true
  const level = user.permissions?.[section]
  return level === 'view' || level === 'edit'
}

export function canEdit(user: User | null | undefined, section: string): boolean {
  if (!user) return false
  return user.role === 'admin' || user.permissions?.[section] === 'edit'
}

export function canOpenPath(user: User | null | undefined, path: string): boolean {
  return canView(user, sectionForPath(path))
}

/** Para onde mandar quem abriu uma página sem acesso: a primeira do menu que pode ver, ou Configurações. */
export function firstAllowedPath(user: User | null | undefined): string {
  return MENU_ORDER.find((path) => canOpenPath(user, path)) ?? '/configuracoes'
}

/** Regra de senha (igual à da API): 8+ caracteres com minúscula, maiúscula, número e caractere especial. */
export const PASSWORD_HINT = 'Mínimo de 8 caracteres, com letra maiúscula, letra minúscula, número e caractere especial (ex.: @, #, !).'

export function passwordProblems(password: string): string[] {
  const problems: string[] = []
  if (password.length < 8) problems.push('8 caracteres')
  if (!/[A-Z]/.test(password)) problems.push('letra maiúscula')
  if (!/[a-z]/.test(password)) problems.push('letra minúscula')
  if (!/\d/.test(password)) problems.push('número')
  if (!/[^A-Za-z0-9]/.test(password)) problems.push('caractere especial')
  return problems
}

export function isStrongPassword(password: string): boolean {
  return passwordProblems(password).length === 0
}
