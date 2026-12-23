import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import AdminPage from './index.vue'

vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))

const COMPANY = {
  id: 'c1', name: 'Loja Cliente', document: '52998224725', document_kind: 'cpf', phone: '11987654321', created_at: '2026-12-01T12:00:00Z',
  owner: { id: 'u1', name: 'Dona', email: 'dona@cliente.com' }, users_count: 2, ml_accounts_count: 1, blocked_at: null,
  subscription: { access: true, blocked: false, blocked_reason: null, status: 'trialing', label: 'Em teste', cycle: 'annual', price: 1999,
    trial_ends_at: '2026-12-15T12:00:00Z', trial_days_left: 7, current_period_ends_at: null, notes: null }
}

function mountPage(query: Record<string, string> = {}) {
  const api = vi.fn(async (path: string, opts?: { method?: string; body?: unknown }) => {
    if (path === '/api/admin/companies') return { companies: [COMPANY], summary: { total: 1, blocked: 0, by_status: { trialing: 1 } } }
    if (path === '/api/admin/companies/c1' && !opts?.method) return { company: { ...COMPANY, users: [{ id: 'u1', name: 'Dona', email: 'dona@cliente.com', role: 'admin', owner: true, created_at: '' }] } }
    if (path === '/api/admin/companies/c1' && opts?.method === 'DELETE') return undefined
    if (path === '/api/admin/companies/c1') return { company: { ...COMPANY, blocked_at: '2026-12-08T00:00:00Z' } }
    if (path === '/api/admin/plan') return { plan: { available: false, name: 'Lunna', monthly_price: null, annual_price: null, trial_days: 14 } }
    if (path === '/api/admin/plans') return { plans: [{ id: 1, key: 'inicio', name: 'Início', active: true, trial_days: 15, monthly_price: 147, annual_price: 1470, founder_annual_price: 1176, implementation_fee: 497, sales_limit: 500, text_limit: 150, trial_text_limit: 150, subscriptions: 2 }] }
    return {}
  })
  vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
  vi.stubGlobal('useRoute', () => ({ query }))
  const wrapper = mount(AdminPage, { global: { stubs: { NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] } } } })
  return { wrapper, api }
}

describe('Painel do Lunna', () => {
  it('lista clientes com CPF, usuário principal e assinatura', async () => {
    const { wrapper } = mountPage()
    await flushPromises()

    const row = wrapper.get('[data-test="cliente-c1"]').text()
    expect(row).toContain('CPF 529.982.247-25')
    expect(row).toContain('Dona · dona@cliente.com')
    expect(row).toContain('Em teste')
  })

  it('abre o cliente e bloqueia a conta', async () => {
    const { wrapper, api } = mountPage()
    await flushPromises()

    await wrapper.get('[data-test="cliente-c1"] button').trigger('click')
    await flushPromises()
    expect(wrapper.get('[data-test="detalhe-c1"]').text()).toContain('Usuário principal')

    await wrapper.get('[data-test="bloquear"]').setValue(true)
    await wrapper.get('[data-test="salvar-cliente"]').trigger('submit')
    await flushPromises()

    const call = api.mock.calls.find(([path, opts]) => path === '/api/admin/companies/c1' && (opts as { method?: string })?.method === 'PATCH')
    expect((call?.[1] as { body: { blocked: boolean } }).body.blocked).toBe(true)
  })

  it('aba Plano mostra os planos com limites, fundador e implantação (23/12/2026)', async () => {
    const { wrapper } = mountPage({ aba: 'plano' })
    await flushPromises()

    const card = wrapper.get('[data-test="plano-inicio"]')
    expect(card.text()).toContain('Gerações de texto por mês')
    expect(card.text()).toContain('Fundador anual')
    expect(card.text()).toContain('2 assinaturas')
  })

  it('exclui a conta do cliente só com o nome exato e a senha', async () => {
    const { wrapper, api } = mountPage()
    await flushPromises()
    await wrapper.get('[data-test="cliente-c1"] button').trigger('click')
    await flushPromises()

    await wrapper.get('[data-test="admin-abrir-excluir"]').trigger('click')
    expect(wrapper.get('[data-test="admin-consequencias"]').text()).toContain('apagados para sempre')
    await wrapper.get('[data-test="admin-confirmar-nome"]').setValue('Loja')
    await wrapper.get('[data-test="admin-senha"]').setValue('Senha@123')
    expect(wrapper.get('[data-test="admin-confirmar-exclusao"]').attributes('disabled')).toBeDefined()

    await wrapper.get('[data-test="admin-confirmar-nome"]').setValue('Loja Cliente')
    await wrapper.get('[data-test="admin-excluir-conta"] form').trigger('submit.prevent')
    await flushPromises()

    const call = api.mock.calls.find(([, opts]) => (opts as { method?: string })?.method === 'DELETE')
    expect(call?.[0]).toBe('/api/admin/companies/c1')
    expect((call?.[1] as { body: unknown }).body).toEqual({ password: 'Senha@123', confirm_name: 'Loja Cliente' })
  })
})
