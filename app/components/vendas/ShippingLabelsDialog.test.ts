import { afterEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import ShippingLabelsDialog from './ShippingLabelsDialog.vue'
import type { ShippingLabelsPreview } from '../../types/sales'

vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }))

const ok: ShippingLabelsPreview = {
  ok: true, blocked: [], format: 'zpl',
  carts: [{ shipping_id: 900, pack_id: 77, order_ids: [1, 2], reprint: false }, { shipping_id: 901, pack_id: null, order_ids: [3], reprint: true }]
}

describe('ShippingLabelsDialog', () => {
  afterEach(() => vi.restoreAllMocks())

  it('confere, mostra a reimpressão, usa o formato guardado da conta e baixa o arquivo único', async () => {
    const client = { shippingLabelsPreview: vi.fn(() => Promise.resolve(ok)), shippingLabels: vi.fn(() => Promise.resolve({ blob: new Blob(['PK']), labels: 'full' })) }
    const w = mount(ShippingLabelsDialog, { props: { client: client as never, accountId: 'acc', orderIds: [1, 2, 3] } })
    await flushPromises()

    expect(w.findAll('[data-test="etiquetas-envio"]').map((e) => e.text())).toEqual(['Carrinho #77 · 2 vendas', 'Venda #3reimpressão'])
    expect(w.get('[data-test="etiquetas-reimpressao"]').text()).toContain('será uma reimpressão')
    expect((w.get('[data-test="etiquetas-zpl"]').element as HTMLInputElement).checked).toBe(true)

    await w.get('[data-test="etiquetas-pdf"]').setValue(true)
    await w.get('[data-test="etiquetas-gerar"]').trigger('click')
    await flushPromises()

    expect(client.shippingLabels).toHaveBeenCalledWith('acc', [1, 2, 3], 'pdf', undefined)
    expect(w.find('[data-test="etiquetas-conteudo"]').exists()).toBe(false) // conta sem DC-e: sem a escolha
    expect(w.get('[data-test="etiquetas-ok"]').text()).toContain('2 etiquetas geradas')
    await w.get('[aria-label="Fechar"]').trigger('click')
    expect(w.emitted('close')![0]).toEqual([true])
  })

  it('conta com DC-e: Somente etiqueta marcada na primeira vez, a escolha vai para a API e o resultado aparece', async () => {
    const client = {
      shippingLabelsPreview: vi.fn(() => Promise.resolve({ ...ok, dce_option: true, content: 'label' })),
      shippingLabels: vi.fn(() => Promise.resolve({ blob: new Blob(['PK']), labels: 'label_only' }))
    }
    const w = mount(ShippingLabelsDialog, { props: { client: client as never, accountId: 'acc', orderIds: [1, 2, 3] } })
    await flushPromises()
    expect((w.get('[data-test="etiquetas-so-etiqueta"]').element as HTMLInputElement).checked).toBe(true)
    expect(w.get('[data-test="etiquetas-conteudo"]').text()).toContain('Gerar etiqueta e DC-e')
    await w.get('[data-test="etiquetas-gerar"]').trigger('click')
    await flushPromises()
    expect(client.shippingLabels).toHaveBeenCalledWith('acc', [1, 2, 3], 'zpl', 'label')
    expect(w.get('[data-test="etiquetas-sem-dce"]').text()).toContain('sem a DC-e')
  })

  it('conta com DC-e: usa a última escolha e avisa quando o arquivo veio completo', async () => {
    const client = {
      shippingLabelsPreview: vi.fn(() => Promise.resolve({ ...ok, dce_option: true, content: 'label_dce' })),
      shippingLabels: vi.fn(() => Promise.resolve({ blob: new Blob(['PK']), labels: 'full_fallback' }))
    }
    const w = mount(ShippingLabelsDialog, { props: { client: client as never, accountId: 'acc', orderIds: [1, 2, 3] } })
    await flushPromises()
    expect((w.get('[data-test="etiquetas-com-dce"]').element as HTMLInputElement).checked).toBe(true)
    await w.get('[data-test="etiquetas-so-etiqueta"]').setValue(true)
    await w.get('[data-test="etiquetas-gerar"]').trigger('click')
    await flushPromises()
    expect(client.shippingLabels).toHaveBeenCalledWith('acc', [1, 2, 3], 'zpl', 'label')
    expect(w.get('[data-test="etiquetas-completo"]').text()).toContain('baixado completo')
  })

  it('venda sem etiqueta a gerar: mostra o motivo e não gera; erro na geração diz qual venda e por quê', async () => {
    const blocked = { ok: false, blocked: [{ order_id: 4, reason: 'já enviada' }], carts: [], format: null }
    const client = { shippingLabelsPreview: vi.fn(() => Promise.resolve(blocked)), shippingLabels: vi.fn() }
    const w = mount(ShippingLabelsDialog, { props: { client: client as never, accountId: 'acc', orderIds: [4] } })
    await flushPromises()
    expect(w.get('[data-test="etiquetas-motivo"]').text()).toBe('Venda #4: já enviada')
    expect(w.find('[data-test="etiquetas-gerar"]').exists()).toBe(false)

    const changed = { ok: false, blocked: [{ order_id: 1, reason: 'já enviada' }], carts: [], format: null }
    const client2 = {
      shippingLabelsPreview: vi.fn(() => Promise.resolve(ok)),
      shippingLabels: vi.fn(() => Promise.reject(Object.assign(new Error('422'), { data: new Blob([JSON.stringify(changed)]) })))
    }
    const w2 = mount(ShippingLabelsDialog, { props: { client: client2 as never, accountId: 'acc', orderIds: [1, 2, 3] } })
    await flushPromises()
    await w2.get('[data-test="etiquetas-gerar"]').trigger('click')
    await vi.waitFor(() => expect(w2.find('[data-test="etiquetas-erro"]').exists()).toBe(true))
    expect(w2.get('[data-test="etiquetas-erro"]').text()).toBe('Venda #1: já enviada')
  })
})
