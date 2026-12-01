import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

/** Reclamações › A atender (01/12/2026): antes de abrir uma ação, o cartão relê no ML as ações liberadas agora. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))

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
})
