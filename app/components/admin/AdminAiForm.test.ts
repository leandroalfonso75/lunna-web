import { describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import AdminAiForm from './AdminAiForm.vue'

vi.mock('../../composables/useToast', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }))

const base = {
  ai: { configured: true, key_hint: '…a4e8', text_model: 'anthropic/claude-sonnet-5', vision_model: null, image_model: 'google/gemini-3-pro-image',
        updated_by: null, updated_at: null, alert: null },
  usage: { atual: { companies: [{ company_id: 'c1', company: 'Loja A', calls: 3, cost_usd: 0.0421 }], total_cost_usd: 0.0421, calls: 3 },
           anterior: { companies: [], total_cost_usd: 0, calls: 0 } }
}

/** Painel do Lunna › Inteligência artificial: chave só com os 4 últimos, modelos, alerta e consumo por empresa. */
describe('AdminAiForm', () => {
  it('mostra a chave mascarada, os modelos e o consumo; salva só os modelos quando a chave fica em branco', async () => {
    const admin = { ai: vi.fn().mockResolvedValue(base), updateAi: vi.fn().mockResolvedValue(base) }
    const w = mount(AdminAiForm, { props: { admin: admin as never } })
    await flushPromises()
    expect(w.get('[data-test="ia-status"]').text()).toContain('…a4e8')
    expect(w.get('[data-test="consumo-ia"]').text()).toContain('Loja A')
    await w.get('[data-test="form-ia"]').trigger('submit.prevent')
    await flushPromises()
    expect(admin.updateAi).toHaveBeenCalledWith({ ai_text_model: 'anthropic/claude-sonnet-5', ai_vision_model: null, ai_image_model: 'google/gemini-3-pro-image' })
  })

  it('mostra o alerta quando um modelo saiu da OpenRouter', async () => {
    const withAlert = { ...base, ai: { ...base.ai, alert: { model: 'google/gemini-2.5-flash', message: 'O modelo saiu', at: '2026-12-10T20:00:00Z' } } }
    const admin = { ai: vi.fn().mockResolvedValue(withAlert), updateAi: vi.fn() }
    const w = mount(AdminAiForm, { props: { admin: admin as never } })
    await flushPromises()
    expect(w.get('[data-test="alerta-ia"]').text()).toContain('O modelo saiu')
  })
})
