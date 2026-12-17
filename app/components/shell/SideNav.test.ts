import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../stores/session'

/** Menu por escopo (15/12/2026): Geral + um bloco por conta; só a conta escolhida abre; Radar fora em produção. */
const api = vi.fn(async (_url: string, opts: { query: { account_id: string } }) => (opts.query.account_id === 'b' ? { claims: 1, questions: 2, messages: 0 } : { claims: 0, questions: 0, messages: 0 }))
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.stubGlobal('useRoute', () => ({ path: '/vendas' }))
vi.stubGlobal('useRuntimeConfig', () => ({ public: { showRadar: '' } }))
const SideNav = (await import('./SideNav.vue')).default
const NuxtLink = { props: ['to'], template: '<a :href="to"><slot /></a>' }

function setup() {
  const session = useSessionStore()
  session.user = { id: 'u', name: 'Ana', email: 'a@x', role: 'admin' }
  session.setAccounts([
    { id: 'a', seller_id: 1, nickname: 'LOJA_A', status: 'active' } as never,
    { id: 'b', seller_id: 2, nickname: 'LOJA_B', status: 'reauth_required' } as never
  ])
  return session
}

describe('SideNav', () => {
  beforeEach(() => { setActivePinia(createPinia()); localStorage.clear() })

  it('Geral com Visão geral, Produtos, Estoque, Financeiro e Calculadora; seções por conta só na conta escolhida; trocar de conta', async () => {
    const session = setup()
    const w = mount(SideNav, { global: { stubs: { NuxtLink } } })
    await flushPromises()

    const geral = w.get('[data-test="menu-geral"]').findAll('a').map((a) => a.attributes('href'))
    expect(geral).toEqual(['/', '/produtos', '/estoque', '/financeiro', '/calculadora']) // sem Radar em produção
    expect(w.findAll('[data-test="menu-conta"]')).toHaveLength(2)
    expect(w.get('[data-test="menu-conta-LOJA_A"]').find('[data-test="menu-conta-secoes"]').exists()).toBe(true)
    expect(w.get('[data-test="menu-conta-LOJA_B"]').find('[data-test="menu-conta-secoes"]').exists()).toBe(false)
    expect(w.get('[data-test="menu-conta-LOJA_B"]').text()).toContain('reconectar')
    expect(w.get('[data-test="menu-conta-LOJA_B"] [data-test="menu-conta-pendente"]').text()).toBe('3') // 1 reclamação + 2 perguntas

    await w.get('[data-test="menu-conta-LOJA_B"] [data-test="menu-conta"]').trigger('click')
    expect(session.selectedAccountId).toBe('b')
    expect(w.get('[data-test="menu-conta-LOJA_B"]').find('[data-test="menu-conta-secoes"]').exists()).toBe(true)
    const secoes = w.get('[data-test="menu-conta-LOJA_B"] [data-test="menu-conta-secoes"]').findAll('a').map((a) => a.attributes('href'))
    expect(secoes).toEqual(['/vendas', '/anuncios', '/promocoes', '/ads', '/curva-abc', '/perguntas', '/mensagens', '/reclamacoes'])

    // recolher a conta aberta e o Geral (lembrado no navegador)
    await w.get('[data-test="menu-conta-LOJA_B"] [data-test="menu-conta"]').trigger('click')
    expect(w.get('[data-test="menu-conta-LOJA_B"]').find('[data-test="menu-conta-secoes"]').exists()).toBe(false)
    await w.get('[data-test="menu-geral-titulo"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="menu-geral"]').findAll('a')).toHaveLength(0)
    expect(JSON.parse(localStorage.getItem('lunna_menu_grupos') ?? '{}')).toMatchObject({ geral: false, closed: ['b'] })
  })
})
