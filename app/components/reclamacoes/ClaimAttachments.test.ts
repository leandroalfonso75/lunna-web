import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'

/** Reclamações (29/12/2026): fotos do comprador como miniaturas que abrem grandes; PDF abre numa nova guia. */
const api = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:foto') }))

const ClaimAttachments = (await import('./ClaimAttachments.vue')).default

beforeEach(() => {
  setActivePinia(createPinia())
  api.mockReset()
})

describe('ClaimAttachments', () => {
  it('foto: miniatura pelo Lunna e, ao clicar, a foto grande', async () => {
    api.mockResolvedValue(new Blob(['x'], { type: 'image/jpeg' }))
    const w = mount(ClaimAttachments, { props: { claimId: 9, attachments: [{ filename: 'f 1.jpg', original_filename: 'defeito.jpg', type: 'image/jpeg' }] } })
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/claims/9/attachments/f%201.jpg', expect.objectContaining({ responseType: 'blob' }))
    expect(w.get('[data-test="anexo-foto"] img').attributes('src')).toBe('blob:foto')
    await w.get('[data-test="anexo-foto"]').trigger('click')
    await flushPromises()
    expect(w.get('[data-test="anexo-grande"] img').attributes('alt')).toBe('defeito.jpg')
  })

  it('PDF: link que abre o arquivo numa nova guia (baixa só ao clicar)', async () => {
    api.mockResolvedValue(new Blob(['x'], { type: 'application/pdf' }))
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const w = mount(ClaimAttachments, { props: { claimId: 9, attachments: [{ filename: 'nota.pdf', original_filename: 'nota fiscal.pdf', type: 'application/pdf' }] } })
    await flushPromises()
    expect(api).not.toHaveBeenCalled()
    expect(w.get('[data-test="anexo-arquivo"]').text()).toContain('nota fiscal.pdf')
    await w.get('[data-test="anexo-arquivo"]').trigger('click')
    await flushPromises()
    expect(open).toHaveBeenCalledWith('blob:foto', '_blank', 'noopener')
  })
})
