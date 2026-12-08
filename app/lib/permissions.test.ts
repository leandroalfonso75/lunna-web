import { describe, expect, it } from 'vitest'
import { canEdit, canOpenPath, canView, firstAllowedPath, isStrongPassword, passwordProblems, sectionForPath } from './permissions'
import type { User } from '../types/api'

const member = (permissions: User['permissions']): User => ({ id: 'u', name: 'M', email: 'm@x.com', role: 'member', permissions })
const admin: User = { id: 'a', name: 'A', email: 'a@x.com', role: 'admin' }

describe('permissions', () => {
  it('liga cada página à sua seção; páginas sem seção ficam abertas', () => {
    expect(sectionForPath('/')).toBe('visao_geral')
    expect(sectionForPath('/curva-abc')).toBe('curva_abc')
    expect(sectionForPath('/produtos/ia/novo')).toBe('produtos')
    expect(sectionForPath('/vendas?period=today')).toBe('vendas')
    expect(sectionForPath('/configuracoes')).toBeNull()
  })

  it('administrador vê e altera tudo', () => {
    expect(canView(admin, 'financeiro')).toBe(true)
    expect(canEdit(admin, 'financeiro')).toBe(true)
  })

  it('membro: sem acesso, só ver e ver e alterar', () => {
    const user = member({ vendas: 'view', ads: 'edit', financeiro: 'none' })
    expect(canOpenPath(user, '/vendas')).toBe(true)
    expect(canEdit(user, 'vendas')).toBe(false)
    expect(canEdit(user, 'ads')).toBe(true)
    expect(canOpenPath(user, '/financeiro')).toBe(false)
    expect(canOpenPath(user, '/configuracoes')).toBe(true)
  })

  it('manda para a primeira página permitida, ou Configurações', () => {
    expect(firstAllowedPath(member({ visao_geral: 'none', produtos: 'none', vendas: 'view' }))).toBe('/vendas')
    expect(firstAllowedPath(member({}))).toBe('/configuracoes')
  })

  it('senha forte: diz o que falta', () => {
    expect(passwordProblems('abc')).toEqual(['8 caracteres', 'letra maiúscula', 'número', 'caractere especial'])
    expect(isStrongPassword('Senha@123')).toBe(true)
    expect(isStrongPassword('Senha1234')).toBe(false)
  })
})
