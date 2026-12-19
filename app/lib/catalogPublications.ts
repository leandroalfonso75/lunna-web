/**
 * "Anunciar / Publicar" (30/11/2026): publicação de um produto do Lunna num canal de venda (hoje o Mercado Livre).
 * Tipos, regras de tela (contador de título, EAN, títulos repetidos) e cliente da API (/api/catalog_publications).
 */
import { validGtin } from './catalogProducts'

type Api = <T>(url: string, opts?: Record<string, unknown>) => Promise<T>

export type ListingType = 'classico' | 'premium'
export interface Listing { key: string; title: string; price: number | null; type: ListingType; eans: Record<string, string> }
export interface CategoryAttr { id: string; name: string; value_type?: string; required: boolean; variation: boolean; hidden?: boolean; unit?: string | null; hint?: string | null; multivalued?: boolean; relevance?: number | null; units?: string[]; values: { id: string; name: string }[] }
export interface Category { id: string; name: string; path?: string; domain_id?: string | null; max_title_length?: number | null; listing_allowed?: boolean; attributes?: CategoryAttr[] }
export interface Measures { width: number | null; height: number | null; length: number | null; weight: number | null }
export interface PublicationData {
  account_id: string | null
  category?: Category | null
  listings: Listing[]
  description: string
  technical_sheet: { name: string; value: string }[]
  ml_attributes: Record<string, MlAttrValue>
  /** campos de variação do ML (cor principal, tom...) por variação */
  ml_variation_attributes?: Record<string, Record<string, MlAttrValue>>
  /** resumo do último preenchimento da ficha pela IA (gravado pelo servidor) */
  spec_fill?: { category_id?: string; total?: number; filled?: number; empty?: number; missing_required?: string[]; cost_usd?: number; error?: string; at?: string }
  variation_attributes: Record<string, string>
  package: Measures & { extra: boolean; final: Partial<Measures> }
  shipping: { free: boolean; flex: boolean; pickup: boolean }
  warranty: { type: 'vendedor' | 'fabrica' | 'sem' | null; time: number | null; unit: 'dias' | 'meses' | 'anos' }
  regulatory: { anvisa: string; anvisa_na: boolean; conama: string; conama_na: boolean }
  /** Mesmas regras da seção Promoções: margem mín./máx. OU valor mín./máx. (vazio = padrão da empresa); "Não automatizar". */
  promotion: { mode: 'margin' | 'price'; min_margin_pct: number | null; max_margin_pct: number | null; min_price: number | null; max_price: number | null; no_automation: boolean }
  /** O usuário já disse quantos anúncios vai publicar (só então o card Anúncios abre). */
  quantity_set: boolean
  /** Fotos de cada variação nesta publicação: ordem (a primeira é a capa) e as tiradas. */
  photos: Record<string, { order: number[]; off: number[] }>
  /** SKU próprio desta publicação, por variação (outra conta pode usar outro SKU; vazio = o do produto) */
  skus?: Record<string, string>
  /** variações sem estoque vão com 1 unidade e o Lunna zera no ML logo depois de publicar (15/12/2026) */
  stock_one_then_zero?: boolean
  /** estoque a publicar por variação, informado na conferência (16/12/2026) */
  publish_stock?: Record<string, number>
  /** "Replicar para outra conta" (14/12/2026): de onde veio este rascunho */
  replicated_from?: { item_id: string; account_id: string; nickname: string; at: string }
  /** produto de catálogo do anúncio de origem */
  catalog_product_id?: string
}
export interface PhotoInfo { id: number; name: string | null; origin: string | null; scene: string | null; scene_label: string | null; variation_key: string | null; review_status: string | null; approved: boolean; clean: boolean
  /** link assinado da foto (15/12/2026): carrega direto no <img>, sem pedido com login por foto */
  url?: string }
export interface PhotoOrderReport { slot: string; name: string | null; matched: number; shared?: number; unmatched: number; method: 'ia' | 'papel' | 'arquivo'; note: string | null }
export interface PhotoGroup { key: string; name: string | null; kept: PhotoInfo[]; off: PhotoInfo[] }
/** valor de um campo do ML: quem preencheu (usuario | ficha | ia) e de onde veio (ficha, descricao, variacao...) */
export interface MlAttrValue { value_id?: string; value_name?: string; source?: 'usuario' | 'ficha' | 'ia'; origin?: string }
export interface CheckItem { section: string; message: string }
export interface ItemResult { id?: string; permalink?: string; status?: string; title?: string; warning?: string; recovered?: boolean }
export interface ListingResult { /** aviso do anúncio inteiro (ex.: conta sem Flex) */ note?: string; status?: 'publicando' | 'publicado' | 'erro'; error?: string | null; items?: Record<string, ItemResult> }
export interface Publication {
  id: number; channel: string; status: 'rascunho' | 'publicando' | 'publicado' | 'parcial' | 'erro'
  data: PublicationData; results: Record<string, ListingResult | string>
  published_at: string | null; updated_at: string
  checks: { ok: boolean; pending: CheckItem[]; warnings: CheckItem[] }
}
export interface Slot { key: string; name: string | null; sku: string | null; gtin: string | null; stock: number | null; cost: number | null; photos: number; cover_id: number | null
  /** de onde vem o estoque (14/12/2026): 'erp' = Olist manda; 'lunna' = pode ser informado no Anunciar */
  stock_source?: 'erp' | 'lunna' }
export interface ChannelAccount { id: string; nickname: string; status: string; can_write: boolean }
export interface Channel { key: string; name: string; connected: boolean; accounts: ChannelAccount[] }
export interface PublicationContext {
  product: { id: number; name: string | null; kind: string; sku: string | null; source: string; erp_id: number | null; brand: string | null; model: string | null; variation_axes: string[]; condition: string; cost: number | null }
  slots: Slot[]; channels: Channel[]; flex_available: boolean | null; listing_types: Record<ListingType, string>; max_listings: number
  /** Títulos sugeridos na criação ainda não publicados neste canal (preenchem os anúncios na ordem). */
  title_pool?: string[]
  company: { min_margin_pct: number | null; max_margin_pct: number | null }
  photos: PhotoGroup[]; max_pictures: number
}
/** Publicar em várias contas (14/12/2026): um rascunho por conta, no mesmo grupo */
export interface GroupEntry { id: number; account_id: string | null; nickname: string | null; status: string }
export interface PublicationPayload { publication: Publication | null; context: PublicationContext; group?: GroupEntry[] }
export interface PublishAllReport { id: number; account: string | null; status: string; started: boolean; reason: string | null }
export interface SheetRow { line: number; listing: string; title: string; price: string; type: string; variation: string; sku: string; ean: string; errors: string[] }
export interface SheetPreview { rows: SheetRow[]; listings: Listing[]; errors: number; global: string[]; skus?: Record<string, string> }
export interface ValidationResult {
  model: 'user_products' | 'variations'; ok: boolean
  listings: { key: string; number: number; ok: boolean; errors: string[]; warnings: string[]; margin: { price: number; mode?: string; margin_pct?: number | null; min_margin_pct?: number | null; max_margin_pct?: number | null; ok: boolean; message: string | null } | null }[]
}

export const TITLE_MAX = 60
export const ML_YELLOW = '#FFE600'
export const SIMPLE_SLOT = '_'
export const LISTING_TYPE_LABELS: Record<ListingType, string> = { classico: 'Clássico', premium: 'Premium' }
export const SECTION_LABELS: Record<string, string> = {
  conta: 'Conta', categoria: 'Categoria', anuncios: 'Anúncios', descricao: 'Descrição', ficha: 'Ficha técnica', embalagem: 'Embalagem e envio',
  garantia: 'Garantia', regulatorio: 'Regulatório', promocao: 'Promoção', fotos: 'Fotos', estoque: 'Estoque'
}

/** Limite do título: o da categoria do ML (nunca acima de 60). */
export function titleMax(category?: Category | null): number {
  const n = Number(category?.max_title_length)
  return n > 0 ? Math.min(n, TITLE_MAX) : TITLE_MAX
}

/** Título normalizado para achar repetidos (sem acento, pontuação nem maiúsculas). */
export function normTitle(t: string): string {
  return (t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Problemas de cada linha da tabela (para marcar a célula na hora, antes da conferência do servidor). */
export function rowIssues(listings: Listing[], slots: Slot[], max: number): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  const seen: Record<string, number> = {}
  listings.forEach((l, i) => {
    const issues: string[] = []
    const t = (l.title ?? '').trim()
    if (!t) issues.push('título vazio')
    else if (t.length > max) issues.push(`título com ${t.length} caracteres`)
    const n = normTitle(t)
    if (n && seen[n] !== undefined) issues.push(`título igual ao do anúncio ${seen[n]! + 1}`)
    if (n && seen[n] === undefined) seen[n] = i
    if (!(Number(l.price) > 0)) issues.push('sem preço')
    const used = new Set<string>()
    for (const s of slots) {
      const e = (l.eans?.[s.key] ?? '').trim()
      if (!e) continue
      if (!validGtin(e)) issues.push(`EAN ${e} inválido`)
      if (used.has(e)) issues.push(`EAN ${e} repetido`)
      used.add(e)
    }
    out[l.key] = issues
  })
  return out
}

export function newListing(slots: Slot[], base?: Partial<Listing>): Listing {
  void slots
  return { key: Math.random().toString(16).slice(2, 10), title: '', price: base?.price ?? null, type: base?.type ?? 'classico', eans: { ...(base?.eans ?? {}) } }
}

/**
 * Ajusta a quantidade de anúncios: mantém os que existem, acrescenta linhas novas (com o preço do primeiro) ou corta do
 * fim. Títulos (11/12/2026): os anúncios sem título recebem, na ordem, os títulos sugeridos na criação do produto que
 * ainda não foram usados (nem publicados neste canal, nem já em outro anúncio do rascunho). Faltando sugestões, os
 * excedentes ficam em branco para "Sugerir títulos"; as que sobram ficam guardadas para anúncios futuros.
 */
export function resizeListings(listings: Listing[], qty: number, slots: Slot[], pool: string[] = []): Listing[] {
  const n = Math.max(1, Math.floor(qty))
  const first = listings[0]
  const out = n <= listings.length ? listings.slice(0, n) : [...listings, ...Array.from({ length: n - listings.length }, () => newListing(slots, { price: first?.price ?? null, type: first?.type ?? 'classico' }))]
  const norm = (t: string) => t.trim().replace(/\s+/g, ' ').toLowerCase()
  const taken = new Set(out.map((l) => norm(l.title ?? '')).filter(Boolean))
  const free = pool.filter((t) => t.trim() && !taken.has(norm(t)))
  return out.map((l) => (l.title?.trim() || !free.length ? l : { ...l, title: free.shift() ?? '' }))
}

/** Quantos anúncios ficaram sem título (para pedir "Sugerir títulos"). */
export function emptyTitles(listings: Listing[]): number {
  return listings.filter((l) => !l.title?.trim()).length
}

// "Quantos anúncios?" respondido nesta visita (aba): recarregar a página no meio da edição não pergunta de novo; entrar
// pelo canal (ou de novo, numa aba nova) pergunta sempre.
const QTY_KEY = 'lunna_anunciar_qtd'
function answers(): number[] {
  try { return JSON.parse(globalThis.sessionStorage?.getItem(QTY_KEY) ?? '[]') as number[] } catch { return [] }
}
export function quantityAnswered(pubId: number): boolean { return answers().includes(pubId) }
export function markQuantityAnswered(pubId: number) { globalThis.sessionStorage?.setItem(QTY_KEY, JSON.stringify([...new Set([...answers(), pubId])])) }
export function forgetQuantityAnswers() { globalThis.sessionStorage?.removeItem(QTY_KEY) }

/**
 * Fotos por variação (15/12/2026): a API manda os dados de cada foto uma vez só (`photo_info`) e, em cada variação, só os
 * ids (`kept_ids`/`off_ids`); aqui a tela recebe os grupos já montados (kept/off com os dados de cada foto).
 */
interface RawPhotoGroup { key: string; name: string | null; kept_ids?: number[]; off_ids?: number[]; kept?: PhotoInfo[]; off?: PhotoInfo[] }
export function hydratePhotos<T>(res: T): T {
  const ctx = (res as { context?: { photos?: RawPhotoGroup[]; photo_info?: Record<string, PhotoInfo> } } | null)?.context
  if (!ctx?.photos || !ctx.photo_info) return res
  const info = ctx.photo_info
  const pick = (ids?: number[]) => (ids ?? []).map((id) => info[String(id)]).filter((p): p is PhotoInfo => !!p)
  ctx.photos = ctx.photos.map((g) => (g.kept_ids ? { key: g.key, name: g.name, kept: pick(g.kept_ids), off: pick(g.off_ids) } : g))
  return res
}

export function publicationClient(rawApi: Api) {
  const api = (async (...args: Parameters<Api>) => hydratePhotos(await (rawApi as (...a: unknown[]) => Promise<unknown>)(...args))) as unknown as Api
  return {
    forProduct: (productId: number | string, channel = 'mercado_livre') =>
      api<PublicationPayload>(`/api/catalog_products/${productId}/publication`, { query: { channel } }),
    /** Só os canais e o produto (escolha do canal), sem criar o rascunho. */
    peek: (productId: number | string) => api<PublicationPayload>(`/api/catalog_products/${productId}/publication`, { query: { peek: 1 } }),
    newDraft: (productId: number | string, channel = 'mercado_livre') =>
      api<PublicationPayload>(`/api/catalog_products/${productId}/publication`, { method: 'POST', body: { channel } }),
    get: (id: number) => api<PublicationPayload>(`/api/catalog_publications/${id}`),
    addAccount: (id: number, accountId: string) => api<PublicationPayload>(`/api/catalog_publications/${id}/accounts`, { method: 'POST', body: { account_id: accountId } }),
    removeAccount: (id: number) => api<PublicationPayload>(`/api/catalog_publications/${id}/accounts`, { method: 'DELETE' }),
    publishAll: (id: number) => api<{ report: PublishAllReport[] }>(`/api/catalog_publications/${id}/publish_all`, { method: 'POST', body: { confirm: true } }),
    save: (id: number, data: Partial<PublicationData>) => api<PublicationPayload>(`/api/catalog_publications/${id}`, { method: 'PATCH', body: { data } }),
    categories: (id: number, q: string) => api<{ categories: { id: string; name: string; domain_name?: string; path?: string | null; source?: 'produto' | 'mercado_livre' | 'vizinha' }[] }>(`/api/catalog_publications/${id}/categories`, { query: { q } }),
    setCategory: (id: number, categoryId: string) => api<PublicationPayload>(`/api/catalog_publications/${id}/category`, { method: 'POST', body: { category_id: categoryId } }),
    suggestTitles: (id: number, onlyEmpty: boolean) =>
      api<{ titles: Record<string, string>; rejected: { title: string; reason: string }[]; warnings?: string[]; cost_usd: number }>(`/api/catalog_publications/${id}/titles`, { method: 'POST', body: { only_empty: onlyEmpty } }),
    sheet: (id: number, quantity: number) => api<Blob>(`/api/catalog_publications/${id}/sheet`, { query: { quantity }, responseType: 'blob' }),
    uploadSheet: (id: number, data: string) => api<SheetPreview>(`/api/catalog_publications/${id}/sheet`, { method: 'POST', body: { data } }),
    /** "Aplicar esta ordem em todas as variações": a IA casa as fotos equivalentes (não grava; a tela revisa). */
    photoOrder: (id: number, source: string, order: number[], off: number[]) =>
      api<{ photos: Record<string, { order: number[]; off: number[] }>; report: PhotoOrderReport[]; cost_usd: number }>(`/api/catalog_publications/${id}/photo_order`, { method: 'POST', body: { source, order, off } }),
    /** Ficha técnica do ML preenchida pela IA (force refaz; sem force, usa o que já foi feito para a categoria). */
    specFill: (id: number, force: boolean) => api<PublicationPayload>(`/api/catalog_publications/${id}/spec_fill`, { method: 'POST', body: { force } }),
    validate: (id: number) => api<ValidationResult>(`/api/catalog_publications/${id}/validate`, { method: 'POST' }),
    /** Estoque informado no Anunciar: grava no produto do Lunna (estoque inicial / da variação). */
    setStock: (id: number, stocks: Record<string, number>) => api<PublicationPayload>(`/api/catalog_publications/${id}/stock`, { method: 'POST', body: { stocks } }),
    publish: (id: number) => api<PublicationPayload>(`/api/catalog_publications/${id}/publish`, { method: 'POST', body: { confirm: true } })
  }
}
