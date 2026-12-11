import { describe, expect, it } from 'vitest'
import { emptyTitles, resizeListings } from './catalogPublications'

describe('resizeListings com os títulos sugeridos (11/12/2026)', () => {
  const slots = [{ key: '_', name: null, sku: 'S', gtin: null, stock: 1, cost: 1, photos: 1, cover_id: 1 }] as never
  const base = [{ key: 'a', title: 'Titulo A', price: 10, type: 'classico' as const, eans: {} }]
  const pool = ['Titulo A', 'Titulo B', 'Titulo C', 'Titulo D']

  it('4 anúncios: usa os 4 sugeridos, um em cada, sem repetir o que já está no primeiro', () => {
    const out = resizeListings(base, 4, slots, pool)
    expect(out.map((l) => l.title)).toEqual(['Titulo A', 'Titulo B', 'Titulo C', 'Titulo D'])
  })

  it('6 anúncios: os 2 excedentes ficam vazios (para "Sugerir títulos")', () => {
    const out = resizeListings(base, 6, slots, pool)
    expect(out.slice(4).map((l) => l.title)).toEqual(['', ''])
    expect(emptyTitles(out)).toBe(2)
  })

  it('2 anúncios: preenche só os necessários', () => {
    expect(resizeListings(base, 2, slots, pool).map((l) => l.title)).toEqual(['Titulo A', 'Titulo B'])
  })
})
