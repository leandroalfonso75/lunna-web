import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

/** Reclamações › A atender (01/12/2026): antes de abrir uma ação, o cartão relê no ML as ações liberadas agora. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
const toast = { success: vi.fn(), error: vi.fn() }
vi.mock('../../composables/useToast', () => ({ useToast: () => toast }))
vi.mock('../../lib/imageUpload', () => ({ readAsDataUrl: async () => 'data:application/pdf;base64,eA==' }))
vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:foto') }))

const Card = (await import('./ClaimAttentionCard.vue')).default

const claim = {
  claim_id: 5623898366, status: 'opened', to_attend: true, deadline: null, reply_targets: ['complainant'],
  resolve_actions: ['allow_return', 'refund', 'open_dispute'], messages: [], item_title: 'Secador', seller_actions: []
} as never

beforeEach(() => {
  setActivePinia(createPinia())
  api.mockReset()
})

describe('ClaimAttentionCard', () => {
  it('ação que o ML não libera mais: avisa, não abre a confirmação e pede para recarregar', async () => {
    api.mockImplementation(async (url: string) => (url.endsWith('/actions') ? { resolve_actions: ['refund', 'open_dispute'] } : { amount: 0, free: true }))
    const w = mount(Card, { props: { claim, canReply: true, sending: false }, global: { stubs: { LogisticBadge: true } } })
    await w.get('[data-test="atender-responder"]').trigger('click')
    await w.get('[data-test="opcao-allow_return"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/claims/5623898366/actions', expect.anything())
    expect(w.get('[data-test="acao-desatualizada"]').text()).toContain('não libera mais "Oferecer devolução"')
    expect(w.find('[data-test="atender-acao"]').exists()).toBe(false)
    expect(w.emitted('stale')).toHaveLength(1)
  })

  it('ação ainda liberada: segue para a confirmação', async () => {
    api.mockImplementation(async (url: string) => (url.endsWith('/actions') ? { resolve_actions: ['refund'] } : {}))
    const w = mount(Card, { props: { claim, canReply: true, sending: false }, global: { stubs: { LogisticBadge: true } } })
    await w.get('[data-test="atender-responder"]').trigger('click')
    await w.get('[data-test="opcao-refund"]').trigger('click')
    await flushPromises()
    expect(w.find('[data-test="atender-acao"]').exists()).toBe(true)
    expect(w.emitted('stale')).toBeUndefined()
  })

  it('primeiro "Responder", depois "Já respondi no Mercado Livre"; fotos da última mensagem aparecem no cartão', async () => {
    api.mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }))
    const withPhoto = { ...(claim as object), last_message: { sender_label: 'Comprador', date: '2026-12-22T20:57:03Z', text: 'Veio quebrado', attachments: [{ filename: 'a1.jpg', original_filename: 'foto.jpg', type: 'image/jpeg' }] } } as never
    const w = mount(Card, { props: { claim: withPhoto, canReply: true, sending: false }, global: { stubs: { LogisticBadge: true } } })
    const buttons = w.findAll('footer button').map((b) => b.attributes('data-test'))
    expect(buttons.indexOf('atender-responder')).toBeLessThan(buttons.indexOf('ja-respondi-no-ml'))
    expect(w.findAll('[data-test="anexo-foto"]')).toHaveLength(1)
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/claims/5623898366/attachments/a1.jpg', expect.objectContaining({ responseType: 'blob' }))
  })

  it('anexo na resposta: sobe ao escolher, recusa tipo errado e vai junto da resposta', async () => {
    api.mockResolvedValue({ id: 'hash1.pdf', name: 'nota.pdf', size: 1 })
    const w = mount(Card, { props: { claim, canReply: true, sending: false }, global: { stubs: { LogisticBadge: true } } })
    await w.get('[data-test="atender-responder"]').trigger('click')
    await w.get('[data-test="opcao-mensagem"]').trigger('click')
    const input = w.get('[data-test="resposta-anexar"]')
    Object.defineProperty(input.element, 'files', { value: [new File(['x'], 'nota.pdf', { type: 'application/pdf' }), new File(['x'], 'a.exe', { type: 'application/x-msdownload' })] })
    await input.trigger('change')
    await flushPromises()
    expect(api).toHaveBeenCalledTimes(1)
    expect(api).toHaveBeenCalledWith('/api/claims/5623898366/attachments', expect.objectContaining({ method: 'POST' }))
    expect(w.findAll('[data-test="resposta-anexo"]')).toHaveLength(1)
    expect(toast.error).toHaveBeenCalledWith('a.exe: tipo não aceito. Use JPG, PNG ou PDF.')
    await w.get('textarea').setValue('Segue a nota.')
    await w.get('form').trigger('submit')
    await w.get('form').trigger('submit')
    expect(w.emitted('reply')?.[0]).toEqual([5623898366, 'complainant', 'Segue a nota.', [{ id: 'hash1.pdf', name: 'nota.pdf', size: 1 }]])
  })
})
