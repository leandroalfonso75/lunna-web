import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AssinaturaPage from './assinatura.vue'
import { useSessionStore } from '../stores/session'

const SUB = { access: true, blocked: false, blocked_reason: null, status: 'trialing', label: 'Em teste', cycle: 'monthly', price: 199.9,
  trial_ends_at: '2026-12-22T12:00:00Z', trial_days_left: 14, current_period_ends_at: null }

function mountPage(role: 'admin' | 'member') {
  const session = useSessionStore()
  session.user = { id: 'u1', name: 'Ana', email: 'a@x.com', role }
  session.company = { id: 'c1', name: 'Loja', owner_user_id: 'u1', deletable: true } as never
  vi.stubGlobal('useNuxtApp', () => ({ $api: vi.fn().mockResolvedValue({ subscription: SUB, plan: { available: true, name: 'Lunna' } }) }))
  vi.stubGlobal('useAuth', () => ({ logout: vi.fn() }))
  vi.stubGlobal('useSettings', () => ({ deleteCompany: vi.fn() }))
  return mount(AssinaturaPage)
}

describe('Assinatura', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('mostra a situação e, para o administrador, a área Excluir conta', async () => {
    const wrapper = mountPage('admin')
    await flushPromises()

    expect(wrapper.get('[data-test="resumo-assinatura"]').text()).toContain('Em teste')
    expect(wrapper.find('[data-test="excluir-conta"]').exists()).toBe(true)
    expect(wrapper.find('[data-test="abrir-excluir-conta"]').exists()).toBe(true)
  })

  it('membro não vê Excluir conta', async () => {
    const wrapper = mountPage('member')
    await flushPromises()

    expect(wrapper.find('[data-test="excluir-conta"]').exists()).toBe(false)
  })
})
