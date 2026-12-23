import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { mount } from '@vue/test-utils'
import Dialog from './ImagesConfirmDialog.vue'

/** Créditos para imagens com IA (22/12/2026): o cliente vê créditos (de N a 2N), não o custo da OpenRouter. */
const EST = { images: 4, cost_usd: 0.9, cost_max_usd: 1.2, usd_brl: 5.6, cost_brl: 5.04, cost_max_brl: 6.72, remaining_today: 50, daily_limit: 50, fits_today: 4, minutes: 3 }

describe('ImagesConfirmDialog com créditos', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('mostra de 4 a 8 créditos e o saldo; sem saldo, não deixa gerar', () => {
    const w = mount(Dialog, { props: { title: 'Gerar', estimate: { ...EST, credits: { min: 4, expected: 6, max: 8, balance: 0, free: false } } } })
    expect(w.get('[data-test="imagens-confirmar-creditos"]').text()).toContain('de 4 a 8')
    expect(w.get('[data-test="imagens-confirmar-creditos"]').text()).toContain('você tem 0')
    expect(w.text()).toContain('inclusive a reprovada na conferência automática e refeita')
    expect(w.get('[data-test="imagens-confirmar-sem-creditos"]').text()).toContain('Você não tem créditos')
    expect(w.get('[data-test="imagens-confirmar-sim"]').attributes('disabled')).toBeDefined()
  })

  it('empresa sem cobrança de créditos continua vendo o custo', () => {
    const w = mount(Dialog, { props: { title: 'Gerar', estimate: { ...EST, credits: { min: 4, expected: 6, max: 8, balance: 0, free: true } } } })
    expect(w.find('[data-test="imagens-confirmar-creditos"]').exists()).toBe(false)
    expect(w.get('[data-test="imagens-confirmar-custo"]').text()).toContain('5,04')
    expect(w.get('[data-test="imagens-confirmar-sim"]').attributes('disabled')).toBeUndefined()
  })
})
