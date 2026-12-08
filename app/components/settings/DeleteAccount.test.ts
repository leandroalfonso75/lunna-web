import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DeleteAccount from './DeleteAccount.vue'
import type { SettingsClient } from '../../lib/settingsClient'
import { useSessionStore } from '../../stores/session'
import type { Company, User } from '../../types/api'

const OWNER: User = { id: 'u1', name: 'Ana', email: 'ana@loja.com', role: 'admin' }
const COMPANY = { id: 'c1', name: 'Loja da Ana', owner_user_id: 'u1', deletable: true } as unknown as Company

function setup(user: User = OWNER, company: Company = COMPANY) {
  const session = useSessionStore()
  session.user = user
  session.company = company
  const token = { value: 'tok' as string | null }
  const navigate = vi.fn()
  vi.stubGlobal('useNuxtApp', () => ({ $token: token }))
  vi.stubGlobal('navigateTo', navigate)
  const settingsApi = { deleteCompany: vi.fn().mockResolvedValue(undefined) }
  const wrapper = mount(DeleteAccount, { props: { settingsApi: settingsApi as unknown as SettingsClient } })
  return { wrapper, settingsApi, token, navigate, session }
}

describe('Excluir conta', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('só o usuário principal vê o botão', () => {
    const { wrapper } = setup({ ...OWNER, id: 'u2' })
    expect(wrapper.find('[data-test="abrir-excluir-conta"]').exists()).toBe(false)
    expect(wrapper.get('[data-test="so-usuario-principal"]').text()).toContain('usuário principal')
  })

  it('avisa das consequências e só exclui com "entendo", o nome exato e a senha', async () => {
    const { wrapper, settingsApi, token, navigate } = setup()

    await wrapper.get('[data-test="abrir-excluir-conta"]').trigger('click')
    expect(wrapper.get('[data-test="consequencias"]').text()).toContain('apagados para sempre')
    const confirmar = () => wrapper.get('[data-test="confirmar-exclusao"]')
    expect(confirmar().attributes('disabled')).toBeDefined()

    await wrapper.get('[data-test="entendo"]').setValue(true)
    await wrapper.get('[data-test="confirmar-nome"]').setValue('loja da ana')
    await wrapper.get('[data-test="senha-exclusao"]').setValue('Senha@123')
    expect(confirmar().attributes('disabled')).toBeDefined() // nome com letra diferente

    await wrapper.get('[data-test="confirmar-nome"]').setValue('Loja da Ana')
    expect(confirmar().attributes('disabled')).toBeUndefined()

    await wrapper.get('form').trigger('submit.prevent')
    await flushPromises()

    expect(settingsApi.deleteCompany).toHaveBeenCalledWith({ password: 'Senha@123', confirm_name: 'Loja da Ana' })
    expect(token.value).toBeNull()
    expect(navigate).toHaveBeenCalledWith('/login?motivo=conta_excluida')
  })

  it('conta da administração do Lunna não pode ser excluída', () => {
    const { wrapper } = setup(OWNER, { ...COMPANY, deletable: false })
    expect(wrapper.find('[data-test="abrir-excluir-conta"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('administração do Lunna')
  })
})
