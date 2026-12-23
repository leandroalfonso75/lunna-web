import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CreditosPage from './creditos.vue'
import { useSessionStore } from '../stores/session'

/** Créditos para imagens com IA (22/12/2026): saldo, vencimentos, compra por Pix com "Já paguei" e extrato. */
const BASE = {
  balance: 12, free: false, expiring: [{ date: '2027-01-15', credits: 2 }], validity_months: 12, monthly: 20, annual: 240, has_document: true,
  packages: [{ credits: 10, price: 17 }, { credits: 30, price: 48 }, { credits: 50, price: 75 }, { credits: 100, price: 145 }],
  purchases: [], entries: [{ id: 1, kind: 'uso', credits: -1, description: 'Imagem com IA: Escova · uso', at: '2026-12-22T10:00:00Z' }]
}
const PIX = { id: 'p1', credits: 30, amount: 48, billing_type: 'PIX', status: 'pendente', created_at: '2026-12-22T10:00:00Z', paid_at: null, invoice_url: null, pix_payload: '000201pix', pix_image: 'iVBOR', pix_expires_at: null }

function mountPage(api: ReturnType<typeof vi.fn>, role: 'admin' | 'member' = 'admin') {
  const session = useSessionStore()
  session.user = { id: 'u1', name: 'Ana', email: 'a@x.com', role }
  session.company = { id: 'c1', name: 'Loja' } as never
  vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
  return mount(CreditosPage)
}

describe('Créditos para imagens com IA', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('mostra saldo, vencimento, pacotes com preço por imagem e o extrato', async () => {
    const w = mountPage(vi.fn().mockResolvedValue(BASE))
    await flushPromises()
    expect(w.get('[data-test="creditos-saldo"]').text()).toContain('12')
    expect(w.get('[data-test="creditos-saldo"]').text()).toContain('2 créditos vencem em 15/01/2027')
    expect(w.get('[data-test="pacote-100"]').text()).toMatch(/145,00[\s\S]*1,45 por imagem/)
    expect(w.get('[data-test="creditos-extrato"]').text()).toContain('Imagem gerada')
    expect(useSessionStore().company?.image_credits).toEqual({ balance: 12, free: false })
  })

  it('Pix: compra, mostra QR e código; "Já paguei" confirma e o saldo sobe', async () => {
    const api = vi.fn((url: string) => {
      if (url === '/api/credits/purchases') return Promise.resolve({ ...BASE, purchase: PIX })
      if (url.endsWith('/refresh')) return Promise.resolve({ ...BASE, balance: 42, purchase: { ...PIX, status: 'paga' } })
      return Promise.resolve(BASE)
    })
    const w = mountPage(api)
    await flushPromises()
    await w.get('[data-test="pacote-30"]').trigger('click')
    await w.get('[data-test="comprar"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/credits/purchases', { method: 'POST', body: { credits: 30, billing_type: 'PIX', document: undefined } })
    expect(w.get('[data-test="pix-codigo"]').text()).toBe('000201pix')
    expect(w.find('[data-test="pix-qr"]').exists()).toBe(true)

    await w.get('[data-test="ja-paguei"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="compra-andamento"]').text()).toContain('30 créditos entraram')
    expect(w.get('[data-test="creditos-saldo"]').text()).toContain('42')
    w.unmount()
  })

  it('quem não é administrador vê o saldo, mas não compra', async () => {
    const w = mountPage(vi.fn().mockResolvedValue(BASE), 'member')
    await flushPromises()
    expect(w.get('[data-test="pacote-10"]').attributes('disabled')).toBeDefined()
    expect(w.text()).toContain('Só administradores da conta compram créditos')
  })
})
