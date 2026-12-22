import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../stores/session'
import { attachProblem } from '../../lib/messageAttachments'

/** Mensagens (21/12/2026): sugerir resposta com IA, anexos e o link da venda com a cidade do comprador. */
const api = vi.fn()
const toast = { success: vi.fn(), error: vi.fn() }
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.mock('../../composables/useToast', () => ({ useToast: () => toast }))
vi.mock('../../lib/imageUpload', () => ({ readAsDataUrl: async () => 'data:application/pdf;base64,eA==' }))

const ConversationCard = (await import('./ConversationCard.vue')).default
const conversation = {
  pack_id: 10, buyer_id: 99, status: 'active', status_label: 'Ativa', block_reason: null, can_send: true, awaiting: true, claim_ids: [], unread: 1,
  last_message_at: '2026-12-21T12:00:00Z', max_length: 350, buyer: { nickname: 'ANA1', name: 'Ana', city: 'Palhoça/SC' },
  order: { order_id: 2000020132689240, date: '2026-12-10T12:00:00Z', status: 'paid', total: 236.01, items: [{ item_id: 'MLB1', title: 'Secador', quantity: 1 }] },
  messages: [{ id: 'a', mine: false, text: 'Chegou sem o difusor', date: '2026-12-20T10:00:00Z', read: null, from: 'comprador', moderation: null, attachments: [] }]
}
const mountCard = () => mount(ConversationCard, { props: { conversation: conversation as never, templates: [] }, global: { stubs: { QuestionTemplatesMenu: true } } })

beforeEach(() => {
  setActivePinia(createPinia())
  const s = useSessionStore()
  s.user = { id: 'u', name: 'A', email: 'a@x', role: 'admin' } as never
  s.selectedAccountId = 'acc'
  s.company = { ai_brands: { text: ['claude'], image: ['claude', 'gemini'] } } as never
  api.mockReset(); toast.error.mockReset()
})

describe('ConversationCard', () => {
  it('nº da venda abre a venda no Lunna em outra guia e mostra a cidade do comprador', () => {
    const w = mountCard()
    const a = w.get('[data-test="conversa-venda"]')
    expect(a.attributes()).toMatchObject({ href: '/vendas?venda=2000020132689240', target: '_blank' })
    expect(w.get('[data-test="conversa-cidade"]').text()).toBe('Palhoça/SC')
  })

  it('sugerir resposta põe o texto no campo, com o logotipo do Claude; nada é enviado', async () => {
    api.mockResolvedValue({ answer: 'Oi, Ana! Envio hoje.', sources: [], confidence: 'alta', too_long: false })
    const w = mountCard()
    expect(w.get('[data-test="conversa-sugerir"]').element.nextElementSibling?.querySelector('img')?.getAttribute('alt')).toBe('Claude')
    await w.get('[data-test="conversa-sugerir"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/messages/10/suggest', { method: 'POST', query: { account_id: 'acc' } })
    expect((w.get('[data-test="conversa-resposta"]').element as HTMLTextAreaElement).value).toBe('Oi, Ana! Envio hoje.')
    expect(api.mock.calls.some(([u]) => String(u).endsWith('/send'))).toBe(false)
  })

  it('anexa, mostra a regra do ML e envia os anexos junto com a mensagem', async () => {
    const w = mountCard()
    expect(w.get('[data-test="conversa-anexos-regra"]').text()).toContain('JPG, PNG ou PDF, até 5 MB cada, até 5 por mensagem')
    api.mockResolvedValueOnce({ id: 'ATT-1', name: 'nota.pdf', size: 2048 })
    const input = w.get('[data-test="conversa-anexar"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'nota.pdf', { type: 'application/pdf' }), new File(['x'], 'a.exe', { type: 'application/x-msdownload' })] })
    await input.trigger('change')
    await flushPromises()
    expect(w.findAll('[data-test="conversa-anexo"]')).toHaveLength(1)
    expect(toast.error).toHaveBeenCalledWith('a.exe: tipo não aceito. Use JPG, PNG ou PDF.')

    api.mockResolvedValueOnce({ message: 'ok', conversation })
    await w.get('[data-test="conversa-resposta"]').setValue('Segue a nota.')
    await w.get('[data-test="conversa-enviar"]').trigger('click')
    await w.get('[data-test="conversa-confirmar"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenLastCalledWith('/api/messages/10/send', { method: 'POST', query: { account_id: 'acc' }, body: { text: 'Segue a nota.', confirm: true, attachments: [{ id: 'ATT-1', name: 'nota.pdf' }] } })
  })

  it('regra dos anexos', () => {
    expect(attachProblem({ name: 'a.pdf', type: 'application/pdf', size: 6 * 1024 * 1024 }, 0)).toBe('a.pdf: maior que 5 MB.')
    expect(attachProblem({ name: 'a.png', type: 'image/png', size: 10 }, 5)).toBe('No máximo 5 anexos por mensagem.')
    expect(attachProblem({ name: 'foto.JPG', type: '', size: 10 }, 0)).toBeNull()
  })
})
