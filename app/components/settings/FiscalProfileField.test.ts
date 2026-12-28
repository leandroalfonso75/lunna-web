import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import FiscalProfileField from './FiscalProfileField.vue'
import type { MlAccount } from '../../types/api'

const account = (o: Partial<MlAccount>) => ({ id: 'a1', nickname: 'X', seller_id: 1, ...o }) as MlAccount

describe('FiscalProfileField', () => {
  it('conta CNPJ: o administrador troca para PJ não contribuinte (passa a usar DC-e)', async () => {
    const updated = account({ doc_type: 'CNPJ', effective_fiscal_profile: 'pj_nao_contribuinte', fiscal_profile: 'pj_nao_contribuinte', content_declaration: true })
    const api = { updateMlAccount: vi.fn(() => Promise.resolve({ ml_account: updated })) }
    const w = mount(FiscalProfileField, { props: { settingsApi: api as never, isAdmin: true,
      account: account({ doc_type: 'CNPJ', effective_fiscal_profile: 'pj_contribuinte', content_declaration: false, state_tax_id_present: true }) } })

    expect(w.text()).toContain('a DC-e não aparece em Vendas')
    expect(w.text()).toContain('tem Inscrição Estadual')
    await w.get('[data-test="perfil-fiscal-select"]').setValue('pj_nao_contribuinte')
    await flushPromises()
    expect(api.updateMlAccount).toHaveBeenCalledWith('a1', { fiscal_profile: 'pj_nao_contribuinte' })
    expect(w.emitted('updated')![0]).toEqual([updated])
  })

  it('conta CPF: Pessoa Física fixa, com DC-e', () => {
    const w = mount(FiscalProfileField, { props: { settingsApi: {} as never, isAdmin: true,
      account: account({ doc_type: 'CPF', effective_fiscal_profile: 'pf', content_declaration: true }) } })
    expect(w.find('[data-test="perfil-fiscal-select"]').exists()).toBe(false)
    expect(w.text()).toContain('Pessoa Física (conta CPF)')
    expect(w.text()).toContain('usa DC-e')
  })
})
