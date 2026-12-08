import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import UsuariosTab from './UsuariosTab.vue'
import type { SettingsClient } from '../../lib/settingsClient'
import { useSessionStore } from '../../stores/session'
import type { User } from '../../types/api'

const SELF: User = { id: 'u1', name: 'Ana Admin', email: 'ana@empresa.com', role: 'admin' }
const OUTRO: User = { id: 'u2', name: 'Bob Membro', email: 'bob@empresa.com', role: 'member', permissions: { vendas: 'edit', ads: 'view', financeiro: 'none', vendas_cpf: false } }
const SECTIONS = [{ key: 'vendas', label: 'Vendas' }, { key: 'ads', label: 'Ads' }, { key: 'financeiro', label: 'Financeiro' }]
const FLAGS = [{ key: 'vendas_cpf', label: 'Ver CPF/CNPJ completo do comprador em Vendas' }]

function mountUsuariosTab(users: User[] = [SELF, OUTRO]) {
  const settingsApi = {
    listUsers: vi.fn().mockResolvedValue({ users, sections: SECTIONS, flags: FLAGS }),
    createUser: vi.fn().mockImplementation(async (payload) => ({ user: { id: 'u3', ...payload } })),
    updateUser: vi.fn().mockImplementation(async (id, payload) => ({ user: { ...OUTRO, ...payload } }))
  }

  const wrapper = mount(UsuariosTab, {
    props: { settingsApi: settingsApi as unknown as SettingsClient }
  })

  return { wrapper, settingsApi }
}

describe('UsuariosTab', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useSessionStore().user = SELF
  })

  it('não mostra "Remover" para o próprio usuário, mas mostra para os outros', async () => {
    const { wrapper } = mountUsuariosTab()
    await flushPromises()

    expect(wrapper.find('[data-test="remover-usuario-u1"]').exists()).toBe(false)
    expect(wrapper.find('[data-test="remover-usuario-u2"]').exists()).toBe(true)
  })

  it('marca "Você" só na linha do usuário logado', async () => {
    const { wrapper } = mountUsuariosTab()
    await flushPromises()

    expect(wrapper.get('[data-test="linha-usuario-u1"]').text()).toContain('Você')
    expect(wrapper.get('[data-test="linha-usuario-u2"]').text()).not.toContain('Você')
  })

  it('resume as permissões do membro e salva as alteradas', async () => {
    const { wrapper, settingsApi } = mountUsuariosTab()
    await flushPromises()

    expect(wrapper.get('[data-test="resumo-permissoes-u2"]').text()).toBe('Vê 2 seções · altera 1')
    expect(wrapper.find('[data-test="permissoes-usuario-u1"]').exists()).toBe(false) // administrador tem tudo

    await wrapper.get('[data-test="permissoes-usuario-u2"]').trigger('click')
    await wrapper.get('[data-test="editor-permissoes-u2"] [data-test="perm-financeiro"]').setValue('view')
    await wrapper.get('[data-test="editor-permissoes-u2"] [data-test="perm-vendas_cpf"]').setValue(true)
    await wrapper.get('[data-test="salvar-permissoes"]').trigger('click')
    await flushPromises()

    expect(settingsApi.updateUser).toHaveBeenCalledWith('u2', {
      permissions: { vendas: 'edit', ads: 'view', financeiro: 'view', vendas_cpf: true }
    })
  })

  it('não cria usuário com senha fraca e diz o que falta', async () => {
    // o diálogo (headlessui) usa ResizeObserver, que o jsdom não tem
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    const { wrapper, settingsApi } = mountUsuariosTab()
    await flushPromises()

    await wrapper.get('[data-test="adicionar-usuario"]').trigger('click')
    await flushPromises()
    const dialog = document.body
    ;(dialog.querySelector('[data-test="novo-nome"]') as HTMLInputElement).value = 'Op'
    const form = dialog.querySelector('form') as HTMLFormElement
    const senha = dialog.querySelector('[data-test="nova-senha"]') as HTMLInputElement
    senha.value = 'senha123'
    senha.dispatchEvent(new Event('input'))
    form.dispatchEvent(new Event('submit'))
    await flushPromises()

    expect(settingsApi.createUser).not.toHaveBeenCalled()
    expect(dialog.textContent).toContain('Falta: letra maiúscula, caractere especial.')
  })
})
