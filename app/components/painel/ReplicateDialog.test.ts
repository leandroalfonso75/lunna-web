import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../stores/session'

/** Replicar para outra conta (14/12/2026): monta os rascunhos na conta escolhida e abre o Anunciar quando é um só. */
const api = vi.fn()
const nav = vi.fn()
vi.stubGlobal('useNuxtApp', () => ({ $api: api }))
vi.stubGlobal('navigateTo', nav)
const ReplicateDialog = (await import('./ReplicateDialog.vue')).default

beforeEach(() => {
  setActivePinia(createPinia())
  api.mockReset()
  nav.mockReset()
  const s = useSessionStore()
  s.user = { id: 'u1', name: 'Ana', email: 'a@x.com', role: 'admin' }
  s.setAccounts([{ id: 'A', seller_id: 1, nickname: 'CONTA_A', status: 'active' }, { id: 'B', seller_id: 2, nickname: 'CONTA_B', status: 'active' }] as never)
  s.selectedAccountId = 'A'
})

describe('ReplicateDialog', () => {
  it('oferece só as outras contas, avisa sobre anúncios iguais e abre o rascunho do anúncio replicado', async () => {
    api.mockResolvedValue({ product_id: 42, publication_id: 7, photos_imported: 5, warnings: [] })
    const w = mount(ReplicateDialog, { props: { itemIds: ['MLB111'] }, global: { stubs: { NuxtLink: true } } })
    expect(w.findAll('[data-test="replicar-conta"] label').map((o) => o.text())).toEqual(['CONTA_B'])
    expect(w.get('[data-test="replicar-aviso"]').text()).toContain('anúncios iguais')
    await w.get('[data-test="replicar-confirmar"]').trigger('click')
    await flushPromises()
    expect(api).toHaveBeenCalledWith('/api/items/MLB111/replicate', { method: 'POST', query: { account_id: 'A' }, body: { target_account_id: 'B' } })
    expect(nav).toHaveBeenCalledWith('/produtos/anunciar/42?canal=mercado_livre')
  })

  it('com vários anúncios, lista os rascunhos e os erros', async () => {
    api.mockResolvedValueOnce({ product_id: 1, photos_imported: 2, warnings: ['sem SKU'] }).mockRejectedValueOnce({ data: { errors: ['Anúncio não encontrado'] } })
    const w = mount(ReplicateDialog, { props: { itemIds: ['MLB1', 'MLB2'] }, global: { stubs: { NuxtLink: { template: '<a><slot /></a>' } } } })
    await w.get('[data-test="replicar-confirmar"]').trigger('click')
    await flushPromises()
    const txt = w.get('[data-test="replicar-resultado"]').text()
    expect(txt).toContain('MLB1: abrir o rascunho em CONTA_B')
    expect(txt).toContain('sem SKU')
    expect(txt).toContain('MLB2: Anúncio não encontrado')
    expect(nav).not.toHaveBeenCalled()
  })
})
