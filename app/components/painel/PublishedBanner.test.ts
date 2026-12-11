import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'

/** Aviso depois de publicar pelo Anunciar (11/12/2026): códigos com link e o caminho de volta quando algo falhou. */
const query: Record<string, string> = {}
const replace = vi.fn()
vi.stubGlobal('useRoute', () => ({ query }))
vi.stubGlobal('useRouter', () => ({ replace }))
const PublishedBanner = (await import('./PublishedBanner.vue')).default

describe('PublishedBanner', () => {
  it('mostra os anúncios publicados com link e, com falha, o botão para corrigir', () => {
    Object.assign(query, { publicados: 'MLB111,MLB222', falhas: '1', produto: '114' })
    const w = mount(PublishedBanner, { global: { stubs: { NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' } } } })
    expect(w.text()).toContain('2 anúncios publicados')
    expect(w.findAll('[data-test="aviso-publicado-link"]')[0]!.attributes('href')).toBe('https://produto.mercadolivre.com.br/MLB-111')
    expect(w.get('[data-test="voltar-anunciar"]').attributes('href')).toBe('/produtos/anunciar/114?canal=mercado_livre')
  })

  it('sem nada na URL não aparece', () => {
    for (const k of Object.keys(query)) delete query[k]
    const w = mount(PublishedBanner)
    expect(w.find('[data-test="aviso-publicados"]').exists()).toBe(false)
  })
})
