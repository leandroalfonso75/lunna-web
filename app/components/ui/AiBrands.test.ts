import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { useSessionStore } from '../../stores/session'
import AiBrands from './AiBrands.vue'

/** Logotipo ao lado de todo botão que usa IA (19/12/2026): texto = Claude; imagem = Claude e Gemini. */
describe('AiBrands', () => {
  beforeEach(() => setActivePinia(createPinia()))
  const names = (use: 'text' | 'image') => mount(AiBrands, { props: { use } }).findAll('img').map((i) => i.attributes('alt'))

  it('segue os modelos em uso e não mostra nada sem a informação ou com marca sem logotipo', () => {
    expect(names('text')).toEqual([])
    useSessionStore().company = { ai_brands: { text: ['claude'], image: ['claude', 'gemini'] } } as never
    expect(names('text')).toEqual(['Claude'])
    expect(names('image')).toEqual(['Claude', 'Gemini'])
    expect(mount(AiBrands, { props: { use: 'image' } }).get('span').attributes('title')).toBe('Usa Claude e Gemini')
    useSessionStore().company = { ai_brands: { text: ['outra'], image: [] } } as never
    expect(names('text')).toEqual([])
  })

  it('toda tela que pede algo à IA mostra o logotipo', () => {
    const calls = /\/suggest`|contest\/ai|\/replace`|\/add_photo`|suggestImageNotes\(|specFill\(|\.refreshTitles\(|regenerateImage\(|generatePlan\(|generateImages\(/
    const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : f.name.endsWith('.vue') ? [join(dir, f.name)] : []))
    const missing = files(join(process.cwd(), 'app')).filter((f) => { const s = readFileSync(f, 'utf8'); return calls.test(s) && !s.includes('<AiBrands') })
    // em Reclamações a página chama a IA e o botão fica no ClaimContestCard
    expect(missing.map((f) => f.split(/[\\/]/).pop())).toEqual(['reclamacoes.vue'])
  })
})
