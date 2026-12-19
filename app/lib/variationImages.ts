import type { Asset, CatalogProduct } from './catalogProducts'

/** Imagens próprias por variação (18/12/2026): as primeiras N posições são de cada variação; o resto é em comum. */
export interface PlanSlot { scene: string; own: boolean }
/** enabled: a caixa "Criar imagens diferentes por variação"; o padrão é imagens iguais em todas. */
export interface ImagesPlan { enabled?: boolean; slots?: PlanSlot[]; targets?: string[]; notes?: Record<string, string> }

export const MAX_SLOTS = 10

// Fotos de referência com variações (18/12/2026): 6 por variação, até 80 no total; sem variações, 12
export const REFS_PER_VARIATION = 6
export const MAX_REFS_TOTAL = 80
export const MAX_REFS = 12
type RefProduct = Pick<CatalogProduct, 'kind' | 'variations' | 'reference_variations' | 'reference_limit' | 'images_info'>
export interface ReferenceBlock { key: string; n: number; label: string; named: boolean; sku: string | null; attrs: Record<string, string> }
const slotCount = (p: RefProduct) => (p.kind === 'variations' ? Math.max(p.reference_variations ?? 0, p.variations.length) : 0)
/** Um bloco por variação; a que ainda não foi cadastrada usa "ref:N" (o servidor liga à N-ésima quando ela existir). */
export const referenceBlocks = (p: RefProduct): ReferenceBlock[] => Array.from({ length: slotCount(p) }, (_, i) => {
  const v = p.variations[i]
  const name = v ? Object.values(v.attrs).filter(Boolean).join(' / ') || v.sku || '' : ''
  return { key: v?.key ?? `ref:${i + 1}`, n: i + 1, label: name || `Variação ${i + 1}`, named: !!name && !!v?.key, sku: v?.sku ?? null, attrs: v?.attrs ?? {} }
})
/** A caixa "Criar imagens diferentes por variação" está marcada: só então há fotos por variação (19/12/2026). */
export const perVariationImages = (p: RefProduct) => p.kind === 'variations' && !!p.images_info?.plan?.enabled
export function referenceLimit(p: RefProduct): number {
  if (!perVariationImages(p)) return MAX_REFS
  const n = slotCount(p)
  return n ? Math.min(MAX_REFS_TOTAL, Math.max(MAX_REFS, n * REFS_PER_VARIATION)) : MAX_REFS
}
/** O que falta de foto para seguir com imagens diferentes por variação (19/12/2026): uma em cada variação. null = ok. */
export function missingPhotosText(p: RefProduct & Pick<CatalogProduct, 'assets'>): string | null {
  if (!perVariationImages(p)) return null
  const blocks = referenceBlocks(p)
  if (!blocks.length) return 'Informe quantas variações o anúncio tem e anexe ao menos uma foto de cada uma.'
  const names = blocks.filter((b) => !p.assets.some((a) => a.kind === 'referencia' && a.variation_key === b.key)).map((b) => b.label)
  if (!names.length) return null
  return `Para continuar, anexe ao menos uma foto de cada variação. ${names.length === 1 ? 'Falta' : 'Faltam'}: ${names.slice(0, 8).join(', ')}${names.length > 8 ? ` e mais ${names.length - 8}` : ''}.`
}
export const ART = 'arte'
/** "modelo~2" é a 2ª imagem do tipo "modelo" */
export const baseScene = (s: string) => s.split('~')[0]!

const OWN_COLOR = ['capa_ia', 'modelo', 'amostra', 'mao', 'uso', 'detalhe', 'branco_ia', 'ambiente', 'modelo', 'uso']
const OWN_OTHER = ['capa_ia', 'uso', 'detalhe', 'mao', 'ambiente', 'branco_ia', 'branco_ia_2', 'uso', 'detalhe', 'ambiente']
const COMMON = [ART, ART, ART, 'ambiente', 'detalhe', 'branco_ia_2', 'uso', 'conteudo', 'branco_ia']

/** Muda a quantidade de próprias mantendo as escolhas já feitas; as em comum completam até 10. */
export function withOwnCount(slots: PlanSlot[], n: number, color: boolean): PlanSlot[] {
  const count = Math.min(MAX_SLOTS, Math.max(1, n))
  const suggestions = color ? OWN_COLOR : OWN_OTHER
  const fill = (list: PlanSlot[], options: string[], size: number, own: boolean) => {
    for (const scene of options) {
      const used = list.filter((s) => s.scene === scene).length
      if (list.length < size && used < options.filter((o) => o === scene).length) list.push({ scene, own })
    }
    return list
  }
  const own = fill(slots.filter((s) => s.own).slice(0, count), suggestions, count, true)
  const room = MAX_SLOTS - count
  const common = fill(slots.filter((s) => !s.own).slice(0, room), COMMON.filter((c) => !own.some((s) => s.scene === c)), room, false)
  while (common.length < room) common.push({ scene: ART, own: false })
  return [...own, ...common]
}

interface Named { key?: string; sku?: string | null; attrs: Record<string, string> }
const words = (s: string) => ` ${s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `

/** Variação de um arquivo pelo nome: "LS-BR01.jpg" ou "BR01 frente.png" → a que tem esse SKU ou valor (a mais específica). */
export function matchVariation(fileName: string, variations: Named[]): string | null {
  const file = words(fileName.replace(/\.[a-z0-9]+$/i, ''))
  const hits = variations.flatMap((v) => [v.sku ?? '', Object.values(v.attrs).join(' '), ...Object.values(v.attrs)]
    .map(words).filter((t) => t.trim() && file.includes(t)).map((t) => ({ key: v.key, size: t.length })))
    .filter((h) => h.key).sort((a, b) => b.size - a.size)
  const best = hits[0]
  if (!best || hits.some((h) => h.size === best.size && h.key !== best.key)) return null
  return best.key!
}

/** Fotos prontas de um alvo (null = em comum), na ordem da galeria; as excluídas não contam. */
export const readyPhotos = (assets: Asset[], key: string | null) =>
  assets.filter((a) => a.kind === 'foto' && a.review_status !== 'reprovada' && (a.variation_key ?? null) === key).sort((a, b) => a.position - b.position || a.id - b.id)
