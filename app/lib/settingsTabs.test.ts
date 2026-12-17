import { describe, expect, it } from 'vitest'
import { resolveSettingsTab, SETTINGS_TABS, settingsTabPath, visibleSettingsTabs } from './settingsTabs'

describe('visibleSettingsTabs', () => {
  it('admin vê as três abas', () => {
    expect(visibleSettingsTabs('admin').map((t) => t.value)).toEqual(['empresa', 'anuncios', 'ads', 'promocoes', 'usuarios', 'contas', 'erp'])
  })

  it('member vê só "contas"', () => {
    expect(visibleSettingsTabs('member').map((t) => t.value)).toEqual(['contas'])
  })

  it('sem papel, nenhuma aba', () => {
    expect(visibleSettingsTabs(null)).toEqual([])
    expect(visibleSettingsTabs(undefined)).toEqual([])
  })
})

describe('resolveSettingsTab', () => {
  it('usa a aba pedida quando o papel pode vê-la', () => {
    expect(resolveSettingsTab('usuarios', 'admin')).toBe('usuarios')
  })

  it('cai na primeira aba visível quando nenhuma foi pedida', () => {
    expect(resolveSettingsTab(undefined, 'admin')).toBe('empresa')
    expect(resolveSettingsTab(undefined, 'member')).toBe('contas')
  })

  it('member pedindo uma aba de admin (empresa/usuarios) cai em "contas" — somente leitura', () => {
    expect(resolveSettingsTab('empresa', 'member')).toBe('contas')
    expect(resolveSettingsTab('usuarios', 'member')).toBe('contas')
  })

  it('sem papel, null', () => {
    expect(resolveSettingsTab('contas', null)).toBeNull()
  })
})

describe('settingsTabPath', () => {
  it('monta a URL da aba', () => {
    expect(settingsTabPath('contas')).toBe('/configuracoes?aba=contas')
  })
})

describe('rótulo curto das abas (barra rolável no celular)', () => {
  it('"contas" (Canais de venda) tem o rótulo curto "Canais" para caber abaixo de sm', () => {
    expect(SETTINGS_TABS.find((t) => t.value === 'contas')?.shortLabel).toBe('Canais')
  })

  it('as demais abas não precisam de rótulo curto (o nome já é enxuto)', () => {
    expect(SETTINGS_TABS.find((t) => t.value === 'empresa')?.shortLabel).toBeUndefined()
    expect(SETTINGS_TABS.find((t) => t.value === 'usuarios')?.shortLabel).toBeUndefined()
  })
})
