import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import EmpresaTab from './EmpresaTab.vue'
import type { SettingsClient } from '../../lib/settingsClient'
import { useSessionStore } from '../../stores/session'

// origem do custo e do estoque por conta (14/12/2026) salva direto em /api/ml_accounts/:id
const api = vi.fn(async () => ({ ml_account: { cost_source: 'lunna' } }))
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
import type { Company } from '../../types/api'

const COMPANY: Company = {
  id: 'c1',
  name: 'Empresa Ana',
  tax_pct: 10,
  min_margin_pct: 5,
  abc_cut_a: 80,
  abc_cut_b: 95,
  group_up_pct: 20,
  group_down_pct: -20,
  ai_model: null,
  ai_configured: false,
  ai_key_hint: null
}

const COMPANY_COM_IA: Company = {
  ...COMPANY,
  ai_model: 'anthropic/claude-sonnet-4.5',
  ai_configured: true,
  ai_key_hint: '…a1b2'
}

function mountEmpresaTab(company: Company = COMPANY) {
  const settingsApi = {
    getCompany: vi.fn().mockResolvedValue({ company }),
    updateCompany: vi.fn().mockResolvedValue({ company })
  }

  const wrapper = mount(EmpresaTab, {
    props: { settingsApi: settingsApi as unknown as SettingsClient }
  })

  return { wrapper, settingsApi }
}

describe('EmpresaTab', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('o botão Salvar começa desabilitado (sem alterações) e habilita ao editar um campo', async () => {
    const { wrapper } = mountEmpresaTab()
    await flushPromises()

    const salvar = wrapper.get('[data-test="salvar-empresa"]')
    expect(salvar.attributes('disabled')).toBeDefined()

    await wrapper.get('#abc-cut-a').setValue('70')

    expect(wrapper.get('[data-test="salvar-empresa"]').attributes('disabled')).toBeUndefined()
  })

  it('depois de salvar com sucesso, o botão volta a ficar desabilitado (form bate com o que foi salvo)', async () => {
    const { wrapper, settingsApi } = mountEmpresaTab()
    await flushPromises()

    await wrapper.get('#abc-cut-a').setValue('70')
    expect(wrapper.get('[data-test="salvar-empresa"]').attributes('disabled')).toBeUndefined()

    await wrapper.get('form').trigger('submit.prevent')
    await flushPromises()

    expect(settingsApi.updateCompany).toHaveBeenCalled()
    expect(wrapper.get('[data-test="salvar-empresa"]').attributes('disabled')).toBeDefined()
  })

  it('não mostra mais a seção da IA (chave e modelos ficam no Painel do Lunna desde 10/12/2026)', async () => {
    const { wrapper, settingsApi } = mountEmpresaTab(COMPANY_COM_IA)
    await flushPromises()

    expect(wrapper.text()).not.toContain('OpenRouter')
    expect(wrapper.find('#ai-api-key').exists()).toBe(false)
    await wrapper.get('#abc-cut-a').setValue('70')
    await wrapper.get('form').trigger('submit.prevent')
    await flushPromises()
    const payload = settingsApi.updateCompany.mock.calls[0]?.[0]
    expect(payload).not.toHaveProperty('openrouter_api_key')
    expect(payload).not.toHaveProperty('ai_model')
  })

  it('ao salvar com sucesso, atualiza a store de sessão com a company retornada', async () => {
    const { wrapper, settingsApi } = mountEmpresaTab()
    await flushPromises()
    settingsApi.updateCompany.mockResolvedValueOnce({ company: COMPANY_COM_IA })

    await wrapper.get('#abc-cut-a').setValue('70')
    await wrapper.get('form').trigger('submit.prevent')
    await flushPromises()

    expect(useSessionStore().company?.ai_configured).toBe(true)
  })

  it('custo e estoque por conta: escolher "Controlados no Lunna" salva na conta', async () => {
    const session = useSessionStore()
    session.user = { id: 'u1', name: 'Ana', email: 'a@x.com', role: 'admin' }
    session.setAccounts([{ id: 'acc1', seller_id: 1, nickname: 'LOJA_A', status: 'active', cost_source: 'erp' } as never])
    const { wrapper: w } = mountEmpresaTab()
    await flushPromises()
    await w.get('[data-test="custo-origem-conta-acc1"] [data-test="custo-origem-lunna"]').trigger('change')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/ml_accounts/acc1', { method: 'PATCH', body: { cost_source: 'lunna' } })
    expect(session.mlAccounts[0]!.cost_source).toBe('lunna')
  })

  it('impostos e margens por conta (15/12/2026): cada conta salva os seus em /api/ml_accounts/:id/settings', async () => {
    const session = useSessionStore()
    session.user = { id: 'u1', name: 'Ana', email: 'a@x.com', role: 'admin' }
    session.company = COMPANY
    session.setAccounts([
      { id: 'acc1', seller_id: 1, nickname: 'LOJA_A', status: 'active', settings: { tax_pct: 6, fixed_expenses_pct: 3 } } as never,
      { id: 'acc2', seller_id: 2, nickname: 'LOJA_B', status: 'active', settings: { tax_pct: 12, fixed_expenses_pct: 3 } } as never
    ])
    api.mockResolvedValueOnce({ ml_account: { id: 'acc2', settings: { tax_pct: 15, min_margin_pct: 5, max_margin_pct: null } } } as never)
    const { wrapper: w } = mountEmpresaTab()
    await flushPromises()
    const box = w.get('[data-test="empresa-impostos-margens"]')
    expect((box.get('[data-test="conta-imposto"]').element as HTMLInputElement).value).toBe('6')
    await box.get('[data-test="config-conta-LOJA_B"]').trigger('click')
    expect((box.get('[data-test="conta-imposto"]').element as HTMLInputElement).value).toBe('12')
    await box.get('[data-test="conta-imposto"]').setValue('15')
    await box.trigger('submit.prevent')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/ml_accounts/acc2/settings', { method: 'PATCH', body: { tax_pct: 15, fixed_expenses_pct: 3, min_margin_pct: 5, max_margin_pct: null } })
    expect(session.mlAccounts[1]!.settings?.tax_pct).toBe(15)
    expect(session.mlAccounts[0]!.settings?.tax_pct).toBe(6)

    // despesas operacionais: "Aplicar em todas as contas" salva nas duas
    api.mockClear()
    api.mockResolvedValue({ ml_account: { id: 'acc1', settings: { fixed_expenses_pct: 4 } } } as never)
    await box.get('[data-test="conta-despesas"]').setValue('4')
    await box.get('[data-test="conta-despesas-todas"]').setValue(true)
    await box.trigger('submit.prevent')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/ml_accounts/acc1/settings', { method: 'PATCH', body: { fixed_expenses_pct: 4 } })
  })
})
