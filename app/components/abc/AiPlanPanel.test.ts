import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AiPlanPanel from './AiPlanPanel.vue'
import { useSessionStore } from '../../stores/session'
import type { Company, User } from '../../types/api'

/**
 * `useAiPlan` chama `useRuntimeConfig`/`useNuxtApp` (globais do Nuxt, fora
 * do runtime aqui) — mockado por inteiro para isolar o que este teste
 * cobre: o botão desabilitado/habilitado conforme `ai_configured`.
 */
const ai = vi.hoisted(() => ({
  state: { status: 'idle', text: '', error: '' },
  load: vi.fn()
}))

vi.mock('../../composables/useAiPlan', () => ({
  useAiPlan: () => ({
    stateFor: () => ai.state,
    load: ai.load,
    generate: vi.fn(),
    stop: vi.fn(),
    reset: vi.fn()
  })
}))

beforeEach(() => {
  ai.state = { status: 'idle', text: '', error: '' }
  ai.load.mockClear()
})

const ADMIN: User = { id: 'u1', name: 'Ana Admin', email: 'ana@empresa.com', role: 'admin' }
const MEMBER: User = { id: 'u2', name: 'Bob Membro', email: 'bob@empresa.com', role: 'member' }

function company(overrides: Partial<Company> = {}): Company {
  return {
    id: 'c1',
    name: 'Empresa',
    tax_pct: 10,
    min_margin_pct: 5,
    abc_cut_a: 80,
    abc_cut_b: 95,
    group_up_pct: 20,
    group_down_pct: -20,
    ai_model: null,
    ai_configured: false,
    ai_key_hint: null,
    ...overrides
  }
}

function mountPanel(user: User, comp: Company) {
  setActivePinia(createPinia())
  const session = useSessionStore()
  session.user = user
  session.company = comp

  return mount(AiPlanPanel, {
    props: { itemId: 'item1' },
    global: {
      stubs: { NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] } }
    }
  })
}

describe('AiPlanPanel', () => {
  it('desabilita o botão quando a empresa não configurou a OpenRouter', () => {
    const wrapper = mountPanel(ADMIN, company())
    expect(wrapper.get('button').attributes('disabled')).toBeDefined()
  })

  it('sem a IA do Lunna configurada, todos veem que ela está indisponível (sem link para configurar)', () => {
    for (const user of [ADMIN, MEMBER]) {
      const wrapper = mountPanel(user, company())
      expect(wrapper.get('[data-test="ai-nao-configurada"]').text()).toContain('A IA está indisponível no momento')
      expect(wrapper.find('a').exists()).toBe(false)
    }
  })

  it('com IA configurada, o botão fica habilitado e some o texto de ajuda', () => {
    const wrapper = mountPanel(ADMIN, company({ ai_configured: true }))
    expect(wrapper.get('button').attributes('disabled')).toBeUndefined()
    expect(wrapper.find('[data-test="ai-nao-configurada"]').exists()).toBe(false)
  })

  it('ao abrir, carrega o plano salvo do anúncio (polling retomado se ainda estiver gerando)', () => {
    mountPanel(ADMIN, company({ ai_configured: true, ai_model: 'x/y' }))
    expect(ai.load).toHaveBeenCalledWith('item1')
  })

  it('plano pronto mostra o texto e o aviso de revisão', () => {
    ai.state = { status: 'done', text: 'Diagnóstico: tudo certo.', error: '' }
    const wrapper = mountPanel(ADMIN, company({ ai_configured: true, ai_model: 'x/y' }))
    expect(wrapper.text()).toContain('Diagnóstico: tudo certo.')
    expect(wrapper.text()).toContain('Plano gerado a partir dos dados deste anúncio.')
    expect(wrapper.get('button').text()).toContain('Gerar de novo')
  })

  it('erro mostra a mensagem e não mostra o aviso de plano gerado', () => {
    ai.state = { status: 'error', text: '', error: 'Sem créditos na OpenRouter.' }
    const wrapper = mountPanel(ADMIN, company({ ai_configured: true, ai_model: 'x/y' }))
    expect(wrapper.get('[role="alert"]').text()).toBe('Sem créditos na OpenRouter.')
    expect(wrapper.text()).not.toContain('Plano gerado a partir dos dados')
  })
})
