import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import CadastroPage from './cadastro.vue'

/**
 * `cadastro.vue` usa `definePageMeta`/`useAuth` (globais auto-importados do
 * Nuxt) — fora do runtime real, stubamos como global antes de montar.
 */
const OPEN_PLAN = { available: true, name: 'Lunna', monthly_price: 199.9, annual_price: 1999, annual_savings: 399.8, trial_days: 14 }

function mountCadastro(signupMock: ReturnType<typeof vi.fn>, plan: Record<string, unknown> = OPEN_PLAN) {
  vi.stubGlobal('definePageMeta', vi.fn())
  vi.stubGlobal('useAuth', () => ({ signup: signupMock }))
  vi.stubGlobal('useNuxtApp', () => ({ $api: vi.fn().mockResolvedValue({ plan }) }))

  return mount(CadastroPage, {
    global: {
      stubs: {
        NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] }
      }
    }
  })
}

describe('cadastro', () => {
  let signupMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    signupMock = vi.fn().mockResolvedValue(undefined)
  })

  it('envia empresa, CPF/CNPJ, telefone, nome, e-mail, senha e o ciclo escolhido', async () => {
    const wrapper = mountCadastro(signupMock)
    await flushPromises()

    expect(wrapper.get('[data-test="ciclo-annual"]').text()).toMatch(/Economize R\$\s399,80/)
    await wrapper.get('[data-test="ciclo-monthly"] input').setValue(true)
    await wrapper.get('#document').setValue('52998224725')
    await wrapper.get('#phone').setValue('11987654321')
    await wrapper.get('#company-name').setValue('Empresa Ana')
    await wrapper.get('#name').setValue('Ana')
    await wrapper.get('#email').setValue('ana@empresa.com')
    await wrapper.get('#password').setValue('Segredo@123')
    await wrapper.get('#password-confirmation').setValue('Segredo@123')
    await wrapper.get('[data-test="signup-aceite"] input').setValue(true)

    await wrapper.get('form').trigger('submit.prevent')

    expect(signupMock).toHaveBeenCalledWith({
      companyName: 'Empresa Ana',
      name: 'Ana',
      email: 'ana@empresa.com',
      password: 'Segredo@123',
      passwordConfirmation: 'Segredo@123',
      document: '529.982.247-25',
      phone: '(11) 98765-4321',
      cycle: 'monthly',
      acceptTerms: true
    })
    expect(wrapper.get('[data-test="signup-submit"]').text()).toContain('Começar 14 dias grátis')
  })

  it('cadastro fechado enquanto o plano não tem preço', async () => {
    const wrapper = mountCadastro(signupMock, { available: false })
    await flushPromises()

    expect(wrapper.get('[data-test="cadastro-fechado"]').text()).toContain('ainda não está aberto')
    expect(wrapper.get('[data-test="signup-submit"]').attributes('disabled')).toBeDefined()
  })

  it('o campo de senha exige mínimo de 8 caracteres', () => {
    const wrapper = mountCadastro(signupMock)
    expect(wrapper.get('#password').attributes('minlength')).toBe('8')
  })

  it('mostra a mensagem de erro da API quando o cadastro falha', async () => {
    signupMock.mockRejectedValue({ data: { errors: ['E-mail já cadastrado.'] } })
    const wrapper = mountCadastro(signupMock)
    await flushPromises()

    await wrapper.get('#company-name').setValue('Empresa Ana')
    await wrapper.get('#name').setValue('Ana')
    await wrapper.get('#email').setValue('ana@empresa.com')
    await wrapper.get('#password').setValue('Segredo@123')
    await wrapper.get('#password-confirmation').setValue('Segredo@123')
    await wrapper.get('[data-test="signup-aceite"] input').setValue(true)
    await wrapper.get('form').trigger('submit.prevent')
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[role="alert"]').text()).toBe('E-mail já cadastrado.')
  })

  it('tem um link para /login', () => {
    const wrapper = mountCadastro(signupMock)
    expect(wrapper.find('a[href="/login"]').exists()).toBe(true)
  })

  it('o botão de mostrar/ocultar alterna o tipo do campo de senha e o aria-pressed', async () => {
    const wrapper = mountCadastro(signupMock)
    const toggle = wrapper.get('[data-test="alternar-senha"]')

    expect(wrapper.get('#password').attributes('type')).toBe('password')
    expect(toggle.attributes('aria-pressed')).toBe('false')

    await toggle.trigger('click')

    expect(wrapper.get('#password').attributes('type')).toBe('text')
    expect(toggle.attributes('aria-pressed')).toBe('true')
    expect(toggle.attributes('aria-label')).toBe('Ocultar senha')
  })

  it('desabilita o botão de criar conta enquanto o cadastro está em andamento', async () => {
    let resolveSignup: () => void = () => {}
    signupMock.mockReturnValue(
      new Promise<void>((resolve) => {
        resolveSignup = resolve
      })
    )
    const wrapper = mountCadastro(signupMock)
    await flushPromises()

    await wrapper.get('#company-name').setValue('Empresa Ana')
    await wrapper.get('#name').setValue('Ana')
    await wrapper.get('#email').setValue('ana@empresa.com')
    await wrapper.get('#password').setValue('Segredo@123')
    await wrapper.get('#password-confirmation').setValue('Segredo@123')
    await wrapper.get('[data-test="signup-aceite"] input').setValue(true)
    await wrapper.get('form').trigger('submit.prevent')

    const button = wrapper.get('[data-test="signup-submit"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.text()).toContain('Criando...')

    resolveSignup()
    await wrapper.vm.$nextTick()
    await wrapper.vm.$nextTick()

    expect(wrapper.get('[data-test="signup-submit"]').attributes('disabled')).toBeUndefined()
  })

  it('não cria a conta com as senhas diferentes', async () => {
    const wrapper = mountCadastro(signupMock)
    await flushPromises()

    await wrapper.get('#password').setValue('Segredo@123')
    await wrapper.get('#password-confirmation').setValue('Segredo@124')
    expect(wrapper.get('[data-test="senhas-diferentes"]').text()).toBe('As senhas não são iguais.')

    await wrapper.get('form').trigger('submit.prevent')
    expect(signupMock).not.toHaveBeenCalled()
    expect(wrapper.get('[role="alert"]').text()).toContain('As senhas não são iguais')
  })

  it('proíbe colar nos dois campos de senha', async () => {
    const wrapper = mountCadastro(signupMock)
    await flushPromises()

    for (const id of ['#password', '#password-confirmation']) {
      const event = new Event('paste', { cancelable: true })
      wrapper.get(id).element.dispatchEvent(event)
      expect(event.defaultPrevented).toBe(true)
    }
    await wrapper.vm.$nextTick()
    expect(wrapper.get('[data-test="colar-bloqueado"]').text()).toContain('colar não é permitido')
  })

  it('sem o aceite do contrato e da privacidade, o botão fica bloqueado (23/12/2026)', async () => {
    const wrapper = mountCadastro(signupMock)
    await flushPromises()
    expect(wrapper.get('[data-test="signup-aceite"]').text()).toContain('Contrato de assinatura')
    expect(wrapper.get('[data-test="signup-submit"]').attributes('disabled')).toBeDefined()
    await wrapper.get('[data-test="signup-aceite"] input').setValue(true)
    expect(wrapper.get('[data-test="signup-submit"]').attributes('disabled')).toBeUndefined()
  })
})
