import type { ImagesPlan } from './variationImages'
/**
 * "Criar Produto com IA" (26/11/2026): produtos cadastrados no Lunna, neutros de ERP. Tipos, regras de tela e cliente da
 * API (/api/catalog_products).
 */
export type CatalogKind = 'simple' | 'variations' | 'kit'
export type CatalogStatus = 'rascunho' | 'em_revisao' | 'pronto'

export interface Component { sku: string; quantity: number }
export interface Variation { key?: string; attrs: Record<string, string>; sku: string | null; gtin: string | null; price: number | null; stock: number | null; kit: boolean; components: Component[] }
export interface SheetRow { name: string; value: string }
export interface Asset {
  id: number; kind: 'referencia' | 'foto' | 'recorte' | 'fundo'; name: string | null; mime: string; variation_key: string | null; position: number; from_erp?: boolean
  /** Fotos com IA (29/11/2026): real | recorte | ia; pendente | aprovada | reprovada; cena da galeria; conferência automática */
  origin?: 'real' | 'recorte' | 'ia' | 'arte' | null; review_status?: 'pendente' | 'aprovada' | 'reprovada' | null
  scene?: string | null; scene_label?: string | null; check?: ImageCheck; source_asset_id?: number | null
}
export interface ImageCheck { aprovada?: boolean; motivo?: string; problemas?: string[]; tentativa?: number; delta_e?: number | null; textos_gerada?: string[]; textos_real?: string[]; arte?: ArtText }
/** Texto de uma arte (escrito pelo Lunna com dados da ficha; o usuário pode editar). */
export interface ArtItem { texto: string; detalhe?: string; icone?: string; chave?: string }
export interface ArtText { titulo: string; apoio?: string; itens?: ArtItem[]; linhas?: string[]; fontes?: string[]; tipo?: string; rotulo?: string; editado?: boolean }
export interface ImagesJob { state?: 'queued' | 'running' | 'done' | 'failed'; total?: number; done?: number; message?: string | null; warnings?: string[]; cost_usd?: number; started_at?: string; current?: string }
export interface ImagesInfo { job: ImagesJob; max_gallery?: number; daily_limit: number; remaining_today: number; color_product: boolean; kit?: boolean; arts?: { key: string; label: string }[]; scenes: { key: string; label: string; default: boolean; variation?: boolean }[]; plan?: ImagesPlan }
/** Total e custo aproximado, calculados pelo custo real das últimas gerações (18/12/2026) */
export interface ImagesEstimate { images: number; cost_usd: number; cost_max_usd: number; usd_brl: number | null; cost_brl: number | null; cost_max_brl: number | null; remaining_today: number; daily_limit: number; fits_today: number; minutes: number; credits?: ImageCreditsEstimate }
/** Créditos para imagens com IA (22/12/2026): 1 por imagem gerada, inclusive as refeitas pela conferência. */
export interface ImageCreditsEstimate { min: number; expected: number; max: number; balance: number; free: boolean }
export interface PlanEstimate { plan: ImagesPlan; own: number; common: number; variations: number; total: number; done: number; without_photo: string[]; estimate: ImagesEstimate }
export interface ComponentInfo { name: string; cost: number | null; price: number | null; gtin: string | null }
export interface SkuHit { sku: string; name: string; gtin: string | null; unit: string | null; price: number | null; cost: number | null; kit: boolean; source?: 'erp' | 'lunna' }

/** `GET /api/catalog_products/kit_parts`: conferência dos dois SKUs e as variações do pai, com os SKUs sugeridos. */
export interface KitPart { sku: string; name?: string; gtin?: string | null; cost?: number | null; price?: number | null; ok: boolean; error?: string }
export interface KitParts {
  simple: KitPart; parent: KitPart; axis: string
  children: { sku: string; name: string; gtin: string | null; cost: number | null; price: number | null; value: string }[]
}

export interface CatalogProduct {
  id: number; kind: CatalogKind; status: CatalogStatus
  name: string | null; sku: string | null; gtin: string | null; unit: string; price: string | number | null; cost_price: string | number | null
  weight_net: string | number | null; weight_gross: string | number | null
  package_width: number | null; package_height: number | null; package_length: number | null; package_source: 'usuario' | 'ia' | 'nao_encontrado' | 'erp' | null
  stock_control: boolean; initial_stock: string | number | null; min_stock: string | number | null; max_stock: string | number | null
  location: string | null; preparation_days: number | null
  ncm: string | null; cest: string | null; icms_origin: number | null; sped_item_type: string | null
  brand: string | null; line: string | null; model: string | null; category: string | null; condition: string; sale_format: string
  titles: string[]; description: string | null; technical_sheet: SheetRow[]; keywords: string | null; seo_title: string | null; seo_description: string | null; video_url: string | null
  warranty: string | null; supplier: string | null; regulatory: { anvisa?: string }; notes: string | null
  /** Orientações para as imagens geradas pela IA (18/12/2026). */
  images_guidance?: string | null
  /** Quantas variações o anúncio terá (só a quantidade): define quantas fotos de referência cabem (18/12/2026) */
  reference_variations?: number; reference_limit?: number
  references: { links?: string[]; text?: string }; no_reference_skus: boolean; use_component_references: boolean
  /** Kit = 1 produto com variações + 1 produto simples: cada variação do pai vira um kit (variação + simples). */
  kit_with_variations: boolean; kit_simple_sku: string | null; kit_simple_quantity: string | number; kit_parent_sku: string | null; kit_parent_quantity: string | number
  /** Kit: "Usar como referências as fotos dos produtos que formarão o(s) kit(s)" (desabilita anexar/colar fotos). */
  use_component_photos: boolean
  kit_components: Component[]; variation_axes: string[]; variations: Variation[]; common_components: Component[]
  ai_suggestions: { fiscal?: { ncm?: string; cest?: string; icms_origin?: number; sped_item_type?: string; why?: string }; kept?: Record<string, unknown> }
  /** Buscas reais usadas nos títulos e palavras-chave (18/12/2026). */
  keyword_research?: { terms?: SearchTerm[]; seeds?: string[]; at?: string }
  ai_review: string[]; ai_generated_at: string | null; ai_error: string | null
  erp_exports: Record<string, unknown>; created_at: string; updated_at: string
  assets: Asset[]; components_info: Record<string, ComponentInfo>
  images_info?: ImagesInfo | null
}

export interface ErpExportPreview {
  status: 'ready' | 'exists'
  existing: { id: number; sku: string; name: string } | null
  preview: { sends: string[]; ignored: string[]; warnings?: string[] }
}

export interface CatalogSummary { id: number; kind: CatalogKind; status: CatalogStatus; name: string | null; sku: string | null; price: number | null; variations_count: number; components_count: number; updated_at: string; ai_generated_at: string | null; review_count: number; exported: boolean
  /** Mesmas colunas da lista do ERP (11/12/2026): custo e estoque cadastrados no Lunna e a capa. */
  cost?: number | null; stock?: number | null; cover_asset_id?: number | null }

/** Busca real: posição na lista do Google e nas buscas em alta da categoria no Mercado Livre (não há volume). */
export interface SearchTerm { term: string; google: number | null; ml: number | null; level: 'alta' | 'media' | 'baixa'; used?: boolean }

export const KIND_LABELS: Record<CatalogKind, string> = { simple: 'Simples', variations: 'Com variações', kit: 'Kit' }
export const STATUS_LABELS: Record<CatalogStatus, string> = { rascunho: 'Rascunho', em_revisao: 'Em revisão', pronto: 'Pronto' }
export const TITLE_MAX = 60
/** Sugestão da IA nunca menor que isso (18/12/2026): o título é o campo que mais pesa na busca. */
export const TITLE_MIN = 55
/** Valor de variação citado no título, ou null: o anúncio é um só e vende todas (mesma regra de Catalog::TitleVariation na API). */
export function citedVariation(title: string | null | undefined, p: Pick<CatalogProduct, 'variations' | 'brand' | 'line'>): string | null {
  if (p.variations.length < 2 || !title) return null
  const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
  let text = ` ${norm(title)} `
  for (const b of [p.brand, p.line]) if (b && norm(b)) text = text.split(` ${norm(b)} `).join(' | ')
  for (const v of p.variations) {
    for (const value of Object.values(v.attrs)) {
      const full = norm(String(value))
      const parts = String(value).split(/\s+-\s+|\s*[/|,;]\s*/).map(norm).filter((x) => x.length >= 3)
      if ([full, ...parts].some((x) => x && text.includes(` ${x} `))) return String(value)
    }
  }
  return null
}

export const AXIS_SUGGESTIONS = ['Cor', 'Voltagem', 'Tamanho', 'Tom']
export const ICMS_ORIGINS = [
  '0 - Nacional', '1 - Estrangeira, importação direta', '2 - Estrangeira, adquirida no mercado interno',
  '3 - Nacional, conteúdo de importação entre 40% e 70%', '4 - Nacional, processos produtivos básicos',
  '5 - Nacional, conteúdo de importação até 40%', '6 - Estrangeira, importação direta sem similar (CAMEX)',
  '7 - Estrangeira, mercado interno sem similar (CAMEX)', '8 - Nacional, conteúdo de importação acima de 70%'
]
export const SPED_TYPES = ['Mercadoria para Revenda', 'Matéria-Prima', 'Embalagem', 'Produto em Processo', 'Produto Acabado', 'Subproduto', 'Produto Intermediário', 'Material de Uso e Consumo', 'Ativo Imobilizado', 'Serviços', 'Outros insumos', 'Outras']

/** Dígito verificador de EAN-8/12/13/14 (igual ao da API). */
export function validGtin(code: string | null | undefined): boolean {
  const c = (code ?? '').trim()
  if (!/^\d+$/.test(c) || ![8, 12, 13, 14].includes(c.length)) return false
  const body = c.slice(0, -1).split('').map(Number).reverse()
  const sum = body.reduce((acc, d, i) => acc + (i % 2 === 0 ? d * 3 : d), 0)
  return (10 - (sum % 10)) % 10 === Number(c.slice(-1))
}

/** Todas as combinações dos valores de cada eixo (ex.: Cor × Tamanho), mantendo SKU/EAN/estoque das linhas que já existiam. */
export function buildGrid(axes: string[], values: Record<string, string[]>, current: Variation[]): Variation[] {
  const lists = axes.map((a) => (values[a] ?? []).map((v) => v.trim()).filter(Boolean))
  if (!axes.length || lists.some((l) => !l.length)) return current
  let combos: Record<string, string>[] = [{}]
  axes.forEach((axis, i) => { combos = combos.flatMap((c) => (lists[i] ?? []).map((v) => ({ ...c, [axis]: v }))) })
  const same = (a: Record<string, string>, b: Record<string, string>) => axes.every((x) => (a[x] ?? '').toLowerCase() === (b[x] ?? '').toLowerCase())
  return combos.map((attrs) => current.find((v) => same(v.attrs, attrs)) ?? { attrs, sku: null, gtin: null, price: null, stock: null, kit: false, components: [] })
}

/** Custo somado de uma composição (kit), com os custos dos SKUs conhecidos; null se faltar custo de algum. */
export function compositionCost(components: Component[], info: Record<string, ComponentInfo | SkuHit>): number | null {
  if (!components.length) return null
  let total = 0
  for (const c of components) {
    const cost = (info[c.sku] as { cost?: number | null } | undefined)?.cost
    if (cost === null || cost === undefined) return null
    total += cost * c.quantity
  }
  return Math.round(total * 100) / 100
}

// ----- Planilha das variações (26/11/2026): CSV com ";" e BOM, que o Excel brasileiro abre em colunas.
const SHEET_FIXED = ['SKU', 'EAN', 'Preço', 'Estoque inicial']

function csvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? '' : String(v)
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Modelo da planilha: uma coluna por eixo (Cor, Voltagem…) já com as variações preenchidas, e SKU, EAN, preço, estoque. */
export function variationsSheet(axes: string[], variations: Variation[]): string {
  const money = (n: number | null) => (n === null || n === undefined ? '' : String(n).replace('.', ','))
  const lines = [[...axes, ...SHEET_FIXED].map(csvCell).join(';')]
  for (const v of variations) lines.push([...axes.map((a) => v.attrs[a] ?? ''), v.sku ?? '', v.gtin ?? '', money(v.price), v.stock ?? ''].map(csvCell).join(';'))
  return '\uFEFF' + lines.join('\r\n') + '\r\n'
}

/** Lê CSV (";" ou ","), com aspas. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '')
  const firstLine = src.split(/\r?\n/, 1)[0] ?? ''
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { cell += '"'; i++ } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === sep) { row.push(cell); cell = '' } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell); rows.push(row); row = []; cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row) }
  return rows.filter((r) => r.some((c) => c.trim() !== ''))
}

export interface SheetImport { variations: Variation[]; updated: number; added: number; problems: string[] }

/** Aplica a planilha preenchida: casa as linhas pelos valores dos eixos; combinação nova vira variação nova. */
export function importVariationsSheet(text: string, axes: string[], current: Variation[]): SheetImport {
  const rows = parseCsv(text)
  const problems: string[] = []
  if (!rows.length) return { variations: current, updated: 0, added: 0, problems: ['A planilha está vazia.'] }
  const norm = (s: string) => s.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const header = rows[0]!.map(norm)
  const col = (name: string) => header.indexOf(norm(name))
  const missing = [...axes, 'SKU', 'EAN'].filter((n) => col(n) < 0)
  if (missing.length) return { variations: current, updated: 0, added: 0, problems: [`Faltam as colunas: ${missing.join(', ')}. Use o modelo baixado.`] }
  const iPrice = col('Preço') >= 0 ? col('Preço') : col('Preco')
  const iStock = col('Estoque inicial')
  const num = (s: string | undefined) => { const t = (s ?? '').trim().replace(/\./g, '').replace(',', '.'); return t === '' || Number.isNaN(Number(t)) ? null : Number(t) }
  const plain = (s: string | undefined) => { const t = (s ?? '').trim(); return t === '' ? null : t }
  const result = current.map((v) => ({ ...v, attrs: { ...v.attrs } }))
  let updated = 0
  let added = 0
  rows.slice(1).forEach((r, k) => {
    const attrs = Object.fromEntries(axes.map((a) => [a, (r[col(a)] ?? '').trim()]))
    if (axes.some((a) => !attrs[a])) { problems.push(`Linha ${k + 2}: falta ${axes.filter((a) => !attrs[a]).join(', ')}.`); return }
    const gtin = plain(r[col('EAN')])
    if (gtin && !validGtin(gtin)) problems.push(`Linha ${k + 2}: EAN ${gtin} inválido (dígito verificador).`)
    // preço com vírgula decimal ("129,90"); sem separador de milhar quando vier com ponto decimal ("129.90")
    const rawPrice = (r[iPrice] ?? '').trim()
    const price = iPrice < 0 ? undefined : (/^\d+\.\d{1,2}$/.test(rawPrice) ? Number(rawPrice) : num(rawPrice))
    const stock = iStock < 0 ? undefined : num(r[iStock])
    const fields = { sku: plain(r[col('SKU')]), gtin, ...(price !== undefined ? { price } : {}), ...(stock !== undefined ? { stock } : {}) }
    const found = result.find((v) => axes.every((a) => norm(v.attrs[a] ?? '') === norm(attrs[a]!)))
    if (found) { Object.assign(found, fields); updated++ } else {
      result.push({ attrs, sku: null, gtin: null, price: null, stock: null, kit: false, components: [], ...fields })
      added++
    }
  })
  return { variations: result, updated, added, problems }
}

/**
 * Preço sugerido de um kit (27/11/2026): soma do preço cheio (preço de venda cadastrado, não o promocional) de cada
 * componente × quantidade. Se algum componente não tiver preço, não sugere e diz quais faltam.
 */
export function compositionPrice(components: Component[], info: Record<string, { price?: number | null } | undefined>): { price: number | null; missing: string[] } {
  if (!components.length) return { price: null, missing: [] }
  const missing = components.filter((c) => !(info[c.sku]?.price && info[c.sku]!.price! > 0)).map((c) => c.sku)
  if (missing.length) return { price: null, missing }
  const total = components.reduce((acc, c) => acc + (info[c.sku]!.price as number) * c.quantity, 0)
  return { price: Math.round(total * 100) / 100, missing: [] }
}

type Api = <T>(path: string, options?: Record<string, unknown>) => Promise<T>

/** Estoque/custo de uma ficha vinda do ERP, lidos da cópia sincronizada (kit = componente que acaba primeiro). */
export interface ErpKitPart { sku: string; name: string | null; quantity: number; available: number; kits: number; cost: number | null; found: boolean }
export interface ErpStockInfo { stock: number | null; cost: number | null; parts: ErpKitPart[]; kit?: boolean }
export interface ErpCatalogProduct extends CatalogProduct {
  source: 'erp' | 'lunna'
  erp_key: string | null
  erp_id: number | null
  erp_synced_at: string | null
  erp_warnings: string[]
  erp_payload: Record<string, unknown>
  erp_name: string | null
  erp_stock: (ErpStockInfo & { variations: Record<string, ErpStockInfo>; total_stock: number | null }) | null
  /** Campos salvos "apenas no Lunna": o valor do ERP fica guardado (a atualização automática não sobrescreve). */
  local_overrides: Record<string, ErpOverride>
  /** Anúncios vinculados, por canal de venda (anúncio com variações aparece uma vez: o pai). */
  channels: SalesChannel[] | null
}

export interface ErpOverride { erp_value: unknown; at: string; user: string | null }
export interface ChannelListing { id: string; title: string | null; status: string | null; status_label: string; url: string | null; thumbnail: string | null; account: string | null; skus: string[]; variations: number; catalog: boolean }
export interface SalesChannel { key: string; name: string; connected: boolean; listings: ChannelListing[] }

/** Item da prévia do que muda ao salvar a ficha do ERP; `erp: false` = não pode ir ao ERP (com o motivo). */
export interface ErpEditChange { key: string; label: string; from: unknown; to: unknown; erp: boolean; reason?: string | null }
export interface ErpEditResult {
  product: ErpCatalogProduct
  changes: ErpEditChange[]
  erp: { results: { what: string; ok: boolean; error?: string; fields?: string[] }[]; not_sent: ErpEditChange[] } | null
}
export interface ErpEditBody {
  fields?: Record<string, unknown>
  variations?: Record<string, { sku?: string | null; gtin?: string | null; price?: string | number | null; attrs?: Record<string, string> }>
  kit_components?: Component[]
  variation_components?: Record<string, Component[]>
  photos?: number[]
}

/** Campos editáveis da ficha do ERP (custo PEPS, histórico de entradas e estoque do kit não são editáveis). */
export const ERP_EDIT_FIELDS = [
  'name', 'sku', 'gtin', 'unit', 'ncm', 'cest', 'icms_origin', 'brand', 'category', 'warranty', 'supplier', 'notes', 'description', 'price',
  'weight_net', 'weight_gross', 'package_width', 'package_height', 'package_length', 'stock_control', 'min_stock', 'max_stock',
  'location', 'preparation_days', 'seo_title', 'seo_description', 'keywords', 'video_url'
] as const
export type ErpEditField = (typeof ERP_EDIT_FIELDS)[number]
/** Produto criado no Lunna (ainda fora do ERP, 11/12/2026): na mesma ficha, estoque e custo também são editáveis. */
export const LUNNA_ONLY_FIELDS = ['initial_stock', 'cost_price'] as const

const norm = (v: unknown) => (v === null || v === undefined ? '' : String(v).trim())
const sameValue = (a: unknown, b: unknown) => {
  const na = Number(String(a ?? '').replace(',', '.')), nb = Number(String(b ?? '').replace(',', '.'))
  if (norm(a) !== '' && norm(b) !== '' && !Number.isNaN(na) && !Number.isNaN(nb)) return Math.abs(na - nb) < 1e-6
  if (typeof a === 'boolean' || typeof b === 'boolean') return Boolean(a) === Boolean(b)
  return norm(a) === norm(b)
}
const compsKey = (list: Component[] | undefined) => JSON.stringify((list ?? []).filter((c) => norm(c.sku)).map((c) => [norm(c.sku), Number(c.quantity) || 1]))

/**
 * Monta o corpo de "Salvar" da ficha do ERP só com o que mudou entre o original e o rascunho da tela.
 * Fotos: manda a lista (na ordem) só quando a ordem mudou, alguma saiu ou entrou uma nova.
 */
export function buildErpEditBody(original: ErpCatalogProduct, draft: ErpCatalogProduct, photoIds: number[], addedPhotos: number[] = []): ErpEditBody {
  const body: ErpEditBody = {}
  const fields: Record<string, unknown> = {}
  const keys: readonly string[] = (original as unknown as { source?: string }).source === 'lunna' ? [...ERP_EDIT_FIELDS, ...LUNNA_ONLY_FIELDS] : ERP_EDIT_FIELDS
  for (const f of keys) {
    const a = (original as unknown as Record<string, unknown>)[f], b = (draft as unknown as Record<string, unknown>)[f]
    if (!sameValue(a, b)) fields[f] = b
  }
  if (Object.keys(fields).length) body.fields = fields

  const variations: NonNullable<ErpEditBody['variations']> = {}
  const varComps: Record<string, Component[]> = {}
  for (const v of draft.variations) {
    const o = original.variations.find((x) => x.key === v.key)
    if (!o || !v.key) continue
    const ch: NonNullable<ErpEditBody['variations']>[string] = {}
    if (!sameValue(o.sku, v.sku)) ch.sku = v.sku
    if (!sameValue(o.gtin, v.gtin)) ch.gtin = v.gtin
    if (!sameValue(o.price, v.price)) ch.price = v.price
    const attrs: Record<string, string> = {}
    for (const ax of draft.variation_axes) if (norm(o.attrs?.[ax]) !== norm(v.attrs?.[ax])) attrs[ax] = norm(v.attrs?.[ax])
    if (Object.keys(attrs).length) ch.attrs = attrs
    if (Object.keys(ch).length) variations[v.key] = ch
    if (v.kit && compsKey(o.components) !== compsKey(v.components)) varComps[v.key] = v.components
  }
  if (Object.keys(variations).length) body.variations = variations
  if (Object.keys(varComps).length) body.variation_components = varComps
  if (draft.kind === 'kit' && compsKey(original.kit_components) !== compsKey(draft.kit_components)) body.kit_components = draft.kit_components

  const before = original.assets.filter((a) => a.kind === 'foto').sort((a, b) => a.position - b.position || a.id - b.id).map((a) => a.id)
  if (addedPhotos.length || JSON.stringify(before) !== JSON.stringify(photoIds)) body.photos = photoIds
  return body
}

export const isEmptyEditBody = (b: ErpEditBody) => Object.keys(b).length === 0

export function catalogClient(api: Api) {
  return {
    list: (params: { q?: string; status?: string } = {}) => api<{ products: CatalogSummary[]; total: number }>('/api/catalog_products', { query: params }),
    get: (id: number | string) => api<CatalogProduct>(`/api/catalog_products/${id}`),
    /** Ficha completa vinda do ERP (migração de 27/11/2026), pelo id do produto (ou da variação) no ERP. */
    byErp: (erpId: number | string) => api<ErpCatalogProduct>(`/api/catalog_products/erp/${erpId}`),
    /** Relê agora no ERP a ficha vinda dele (admin; só leitura no ERP). */
    reimport: (id: number) => api<ErpCatalogProduct>(`/api/catalog_products/${id}/reimport`, { method: 'POST' }),
    /** Exportar o produto criado no Lunna para o ERP (11/12/2026): prévia e criação/vínculo. */
    erpExportPreview: (id: number) => api<ErpExportPreview>(`/api/catalog_products/${id}/erp_export`),
    erpExport: (id: number, link = false) =>
      api<{ status: 'created' | 'linked'; olist_id: number; warnings: string[]; product: ErpCatalogProduct }>(`/api/catalog_products/${id}/erp_export`, { method: 'POST', body: { link } }),
    /** Salva a edição da ficha do ERP: mode 'lunna' (só no Lunna) ou 'erp' (Lunna e ERP); dryRun = só a prévia do que muda. */
    erpEdit: (id: number, body: ErpEditBody, mode: 'lunna' | 'erp', dryRun = false) =>
      api<ErpEditResult>(`/api/catalog_products/${id}/erp_edit`, { method: 'POST', body: { ...body, mode, dry_run: dryRun } }),
    /** Volta ao valor do ERP um campo ajustado no Lunna ("variations", "kit_components", "images" ou o nome do campo). */
    resetOverride: (id: number, field: string) => api<ErpCatalogProduct>(`/api/catalog_products/${id}/reset_override`, { method: 'POST', body: { field } }),
    /** Foto nova (otimizada como as importadas); entra no fim da lista. */
    addPhoto: (id: number, data: string, name: string, variationKey?: string | null) =>
      api<Asset>(`/api/catalog_products/${id}/photos`, { method: 'POST', body: { data, name, variation_key: variationKey ?? null } }),
    create: (kind: CatalogKind) => api<CatalogProduct>('/api/catalog_products', { method: 'POST', body: { kind } }),
    update: (id: number, body: Partial<CatalogProduct>) => api<CatalogProduct>(`/api/catalog_products/${id}`, { method: 'PATCH', body }),
    remove: (id: number) => api<unknown>(`/api/catalog_products/${id}`, { method: 'DELETE' }),
    refreshTitles: (id: number) => api<CatalogProduct & { title_warnings?: string[] }>(`/api/catalog_products/${id}/titles`, { method: 'POST' }),
    generate: (id: number, replace = false) => api<CatalogProduct>(`/api/catalog_products/${id}/generate`, { method: 'POST', body: { replace } }),
    addAsset: (id: number, data: string, name: string, variationKey?: string | null) =>
      api<Asset>(`/api/catalog_products/${id}/assets`, { method: 'POST', body: { data, name, variation_key: variationKey ?? null } }),
    /** Muda a foto de referência de variação ('' = geral). */
    moveReference: (assetId: number, variationKey: string) =>
      api<CatalogProduct>(`/api/catalog_product_assets/${assetId}`, { method: 'PATCH', body: { variation_key: variationKey } }),
    swapReferences: (id: number, from: string, to: string) =>
      api<CatalogProduct>(`/api/catalog_products/${id}/references/swap`, { method: 'POST', body: { from, to } }),
    /** Fotos com IA (29/11/2026): recorte da foto real + cenas pela IA, em segundo plano. */
    generateImages: (id: number, body: { white: boolean; scenes: string[]; arts?: string[]; cenario?: boolean; pessoas?: boolean; single?: boolean; variation_keys?: string[]; images_guidance?: string }) =>
      api<CatalogProduct>(`/api/catalog_products/${id}/images`, { method: 'POST', body }),
    estimateImages: (id: number, images: number, arts: number) =>
      api<{ estimate: ImagesEstimate }>(`/api/catalog_products/${id}/images/estimate`, { method: 'POST', body: { images, arts } }),
    /** Imagens próprias por variação: guarda o plano e devolve total e custo (sample: só as próprias desta variação). */
    estimatePlan: (id: number, plan: ImagesPlan, sample?: string | null) =>
      api<PlanEstimate>(`/api/catalog_products/${id}/images/estimate`, { method: 'POST', body: { plan, ...(sample ? { sample_key: sample } : {}) } }),
    generatePlan: (id: number, body: { plan: ImagesPlan; confirmed_images: number; sample_key?: string; images_guidance?: string }) =>
      api<CatalogProduct>(`/api/catalog_products/${id}/images`, { method: 'POST', body }),
    suggestImageNotes: (id: number, keys: string[]) =>
      api<{ notes: Record<string, string> }>(`/api/catalog_products/${id}/images/notes`, { method: 'POST', body: { keys } }),
    orderImages: (id: number, ids: number[]) => api<CatalogProduct>(`/api/catalog_products/${id}/images/order`, { method: 'POST', body: { ids } }),
    reviewImage: (assetId: number, status: 'aprovada' | 'reprovada' | 'pendente') =>
      api<CatalogProduct>(`/api/catalog_product_assets/${assetId}/review`, { method: 'POST', body: { status } }),
    /** Muda o texto de uma arte; o Lunna redesenha (sem IA). */
    editArt: (assetId: number, title: string, support: string, items: { text: string; detail: string }[]) =>
      api<CatalogProduct>(`/api/catalog_product_assets/${assetId}/art`, { method: 'POST', body: { title, support, items } }),
    regenerateImage: (assetId: number, avoid = false, note = '') =>
      api<CatalogProduct>(`/api/catalog_product_assets/${assetId}/regenerate`, { method: 'POST', body: avoid ? { avoid: true, note } : {} }),
    removeAsset: (assetId: number) => api<unknown>(`/api/catalog_product_assets/${assetId}`, { method: 'DELETE' }),
    assetBlob: (assetId: number) => api<Blob>(`/api/catalog_product_assets/${assetId}`, { responseType: 'blob' }),
    skuSearch: (q: string, exclude?: number | null) => api<{ items: SkuHit[] }>('/api/catalog_products/sku_search', { query: exclude ? { q, exclude } : { q } }),
    kitParts: (simple: string, parent: string) => api<KitParts>('/api/catalog_products/kit_parts', { query: { simple, parent } })
  }
}
