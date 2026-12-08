import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import CardForm from './CardForm.vue'

function fill(wrapper: ReturnType<typeof mount>, values: Record<string, string>) {
  return Promise.all(Object.entries(values).map(([test, value]) => wrapper.get(`[data-test="${test}"]`).setValue(value)))
}

describe('CardForm', () => {
  it('formata e envia os dados do cartão e do titular', async () => {
    const wrapper = mount(CardForm, { props: { defaultDocument: '52998224725', defaultPhone: '11987654321', submitting: false, submitLabel: 'Cadastrar cartão' } })
    expect((wrapper.get('[data-test="titular-documento"]').element as HTMLInputElement).value).toBe('529.982.247-25')

    await fill(wrapper, {
      'cartao-nome': 'ANA S', 'cartao-numero': '4539656048392220', 'cartao-validade': '1230', 'cartao-cvv': '123',
      'titular-cep': '01310100', 'titular-numero': '100'
    })
    expect((wrapper.get('[data-test="cartao-numero"]').element as HTMLInputElement).value).toBe('4539 6560 4839 2220')
    await wrapper.get('form').trigger('submit.prevent')

    expect(wrapper.emitted('submit')?.[0]?.[0]).toEqual({
      holder_name: 'ANA S', number: '4539656048392220', expiry_month: '12', expiry_year: '30', ccv: '123',
      holder_document: '529.982.247-25', postal_code: '01310-100', address_number: '100', phone: '(11) 98765-4321'
    })
  })

  it('não envia com validade ou CEP errados', async () => {
    const wrapper = mount(CardForm, { props: { submitting: false, submitLabel: 'Cadastrar' } })
    await fill(wrapper, { 'cartao-nome': 'A', 'cartao-numero': '4539656048392220', 'cartao-validade': '1330', 'cartao-cvv': '123', 'titular-cep': '0131' })
    await wrapper.get('form').trigger('submit.prevent')

    expect(wrapper.emitted('submit')).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('Validade')
  })
})
