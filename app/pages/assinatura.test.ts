import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AssinaturaPage from './assinatura.vue'
import { useSessionStore } from '../stores/session'

const SUB = { access: true, blocked: false, blocked_reason: null, status: 'trialing', label: 'Em teste', cycle: 'monthly', price: 199.9,
  trial_ends_at: '2026-12-22T12:00:00Z', trial_days_left: 14, current_period_ends_at: null }

function mountPage(role: 'admin' | 'member', response: Record<string, unknown> = { subscription: SUB, plan: { available: true, name: 'Lunna' } }) {
  const session = useSessionStore()
  session.user = { id: 'u1', name: 'Ana', email: 'a@x.com', role }
  session.company = { id: 'c1', name: 'Loja', owner_user_id: 'u1', deletable: true } as never
  const api = vi.fn().mockResolvedValue(response)
  vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
  vi.stubGlobal('useAuth', () => ({ logout: vi.fn() }))
  vi.stubGlobal('useSettings', () => ({ deleteCompany: vi.fn() }))
  return mount(AssinaturaPage, { global: { plugins: [] } })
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

  it('em teste e sem cartão: pede para cadastrar, dizendo quando será a primeira cobrança', async () => {
    const wrapper = mountPage('admin', { subscription: SUB, plan: { available: true }, billing_configured: true, payments: [] })
    await flushPromises()

    expect(wrapper.get('[data-test="pagamento"]').text()).toContain('A primeira cobrança de R$')
    expect(wrapper.get('[data-test="pagamento"]').text()).toContain('22/12/2026')
    await wrapper.get('[data-test="cadastrar-cartao"]').trigger('click')
    expect(wrapper.find('[data-test="form-cartao"]').exists()).toBe(true)
  })

  it('com cartão: mostra bandeira, final, próxima cobrança e o histórico', async () => {
    const sub = { ...SUB, status: 'active', label: 'Ativa', trial_days_left: null, current_period_ends_at: '2027-01-15T23:59:59-03:00', card: { brand: 'VISA', last4: '2220' }, payment_method_registered: true }
    const payments = [{ id: 'p1', due_date: '2026-12-15', value: 199.9, status: 'CONFIRMED', invoice_url: null, receipt_url: 'https://x/recibo' }]
    const wrapper = mountPage('admin', { subscription: sub, plan: { available: true }, billing_configured: true, payments })
    await flushPromises()

    expect(wrapper.get('[data-test="cartao-cadastrado"]').text()).toContain('VISA final 2220')
    expect(wrapper.get('[data-test="cartao-cadastrado"]').text()).toContain('15/01/2027')
    expect(wrapper.get('[data-test="historico-cobrancas"]').text()).toContain('Paga')
  })

  it('cancelar assinatura: avisa o que acontece e, confirmado, mostra até quando usa', async () => {
    const sub = { ...SUB, cancelable: true, payment_method_registered: true, card: { brand: 'VISA', last4: '2220' } }
    const wrapper = mountPage('admin', { subscription: sub, plan: { available: true }, billing_configured: true, payments: [] })
    await flushPromises()

    await wrapper.get('[data-test="abrir-cancelar"]').trigger('click')
    expect(wrapper.get('[data-test="consequencias-cancelar"]').text()).toContain('22/12/2026')
    expect(wrapper.get('[data-test="consequencias-cancelar"]').text()).toContain('não são apagados')
  })

  it('cancelada ainda com acesso: avisa a data e oferece reativar', async () => {
    const sub = { ...SUB, status: 'canceled', label: 'Cancelada', trial_days_left: null, access_until: '2026-12-22T12:00:00Z', cancelable: false, payment_method_registered: false }
    const wrapper = mountPage('admin', { subscription: sub, plan: { available: true }, billing_configured: true, payments: [] })
    await flushPromises()

    expect(wrapper.get('[data-test="cancelada-com-acesso"]').text()).toContain('22/12/2026')
    expect(wrapper.get('[data-test="cadastrar-cartao"]').text()).toBe('Reativar com cartão')
    expect(wrapper.find('[data-test="cancelar-assinatura"]').exists()).toBe(false)
  })
})
