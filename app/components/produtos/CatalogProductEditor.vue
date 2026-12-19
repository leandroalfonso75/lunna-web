<script setup lang="ts">
import AiBrands from '../ui/AiBrands.vue'
import { shrinkImage } from '../../lib/imageUpload'
import { ArrowPathIcon, ExclamationTriangleIcon, PhotoIcon, SparklesIcon, TrashIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { queuedBlob } from '../../lib/thumbQueue'
import { computed, nextTick, onBeforeUnmount, reactive, ref, toRaw, watch } from 'vue'
import SkuPicker from './SkuPicker.vue'
import CatalogProductPhotos from './CatalogProductPhotos.vue'
import MissingPhotos from './MissingPhotos.vue'
import PerVariationToggle from './PerVariationToggle.vue'
import RefPhoto from './RefPhoto.vue'
import VariationReferences from './VariationReferences.vue'
import { missingPhotosText, perVariationImages, referenceBlocks, referenceLimit, type ImagesPlan } from '../../lib/variationImages'
import KitVariationsCard, { type KitBuild } from './KitVariationsCard.vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl, dateTimeShort } from '../../lib/format'
import { useSessionStore } from '../../stores/session'
import {
  AXIS_SUGGESTIONS, ICMS_ORIGINS, KIND_LABELS, SPED_TYPES, STATUS_LABELS, TITLE_MAX, TITLE_MIN, buildGrid, catalogClient, citedVariation, compositionCost, compositionPrice, importVariationsSheet, validGtin, variationsSheet,
  type CatalogProduct, type ComponentInfo, type SkuHit, type Variation
} from '../../lib/catalogProducts'

/**
 * "Criar Produto com IA" (26/11/2026): cadastro do produto no Lunna em etapas — referências (no Kit, os SKUs que o
 * compõem ou "Não tenho / não quero SKUs de referência"), variações (cada uma pode ser um kit, com itens comuns a todas),
 * rascunho pela IA e revisão por seção, com "Para conferir". Campos fiscais: a IA só sugere, o usuário confirma.
 * Promoção, tipo de anúncio e envio ficam para a publicação do anúncio. Exportar para o ERP (11/12/2026): com o produto
 * pronto, abre a ficha dele com a confirmação da exportação (o que vai, o que fica de fora, SKU já existente).
 */
const props = defineProps<{ product: CatalogProduct }>()
const emit = defineEmits<{ saved: [CatalogProduct]; deleted: [] }>()
/** Produto já criado (a IA já gerou ou não está mais em rascunho): as referências de criação ficam ocultas por padrão. */
const createdAlready = computed(() => !!props.product.ai_generated_at || props.product.status !== 'rascunho')
const showRefs = ref(false)
/** Revisão e Fotos só abrem depois do rascunho da IA (19/12/2026); quem já tem conteúdo salvo (ex.: anúncio replicado) não some. */
const showReview = computed(() => createdAlready.value || !!form.ai_generated_at || !!props.product.description || !!props.product.titles.length ||
  !!props.product.technical_sheet.length || props.product.assets.some((a) => a.kind === 'foto'))

const { $api } = useNuxtApp()
const client = catalogClient($api as never)
const session = useSessionStore()
const toast = useToast()
const canEdit = computed(() => session.isAdmin)

const form = reactive<CatalogProduct>(structuredClone(toRaw(props.product)))
const links = ref((form.references.links ?? []).join('\n'))
const axisValues = reactive<Record<string, string>>({})
const newAxis = ref('')
const tab = ref<'gerais' | 'conteudo' | 'ficha' | 'fiscal' | 'estoque' | 'outros'>('gerais')
const saving = ref(false)
const generating = ref(false)
const dirty = ref(false)
const openKitRow = ref<string | null>(null)
const found = reactive<Record<string, SkuHit>>({})
const thumbs = reactive<Record<number, string>>({})

const info = computed<Record<string, ComponentInfo | SkuHit>>(() => ({ ...form.components_info, ...found }))
const allRefs = computed(() => form.assets.filter((a) => a.kind === 'referencia'))
// sem imagens por variação, as fotos enviadas nos cards continuam guardadas e aparecem todas juntas
const perVariation = computed(() => perVariationImages(form))
const refImages = computed(() => (perVariation.value ? allRefs.value.filter((a) => !a.variation_key) : allRefs.value))
const hasKitRows = computed(() => form.variations.some((v) => v.kit))
// Kit (26/11/2026): "Usar como referências os produtos que formarão o(s) kit(s)" só aparece com componentes indicados e
// sem "Não tenho / não quero SKUs"; marcada, Links e Texto ficam desabilitados (o conteúdo fica guardado). Sem os
// componentes, a caixa some e é desmarcada.
// Kit = 1 produto com variações + 1 produto simples (26/11/2026): a grade de variações vale para o kit, cada linha é
// variação do pai + o simples (que fica nos itens comuns).
const variationKit = computed(() => form.kind === 'kit' && form.kit_with_variations)
const showGrid = computed(() => form.kind === 'variations' || (variationKit.value && form.variations.length > 0))
const showComponentRefs = computed(() => form.kind === 'kit' && !form.no_reference_skus &&
  (variationKit.value ? !!form.kit_simple_sku && form.variations.length > 0 : form.kit_components.length > 0))
const componentsOnly = computed(() => showComponentRefs.value && form.use_component_references)
// "Usar como referências as fotos dos produtos do kit" (27/11/2026): mesma regra de exibição; marcada, desabilita
// anexar e colar fotos (as já anexadas ficam guardadas)
const componentPhotos = computed(() => showComponentRefs.value && form.use_component_photos)
watch(showComponentRefs, (show) => {
  if (show) return
  if (form.use_component_references) form.use_component_references = false
  if (form.use_component_photos) form.use_component_photos = false
})
// Preço sugerido do kit (27/11/2026): soma dos preços cheios dos componentes × quantidade, só com o preço vazio
const kitPriceSuggestion = computed(() => compositionPrice(form.kit_components, info.value as Record<string, { price?: number | null }>))
// acompanha a soma enquanto o preço for o que a própria sugestão pôs (ao adicionar o 2º componente, ela sobe); se a
// pessoa editar o preço, a sugestão não mexe mais
let autoPrice: number | null = null
watch(() => kitPriceSuggestion.value.price, (price) => {
  if (form.kind !== 'kit' || form.kit_with_variations || !price) return
  const current = hasValue(form.price) ? Number(form.price) : null
  if (current === null || (autoPrice !== null && current === autoPrice)) {
    form.price = price
    autoPrice = price
  }
})
const kitCost = computed(() => compositionCost(form.kit_components, info.value))
const fiscalSuggestion = computed(() => form.ai_suggestions?.fiscal ?? {})
const kept = computed(() => (form.ai_suggestions?.kept ?? {}) as Record<string, unknown>)

function loadAxisValues() {
  for (const axis of form.variation_axes) {
    axisValues[axis] = [...new Set(form.variations.map((v) => v.attrs[axis]).filter(Boolean))].join(', ')
  }
}
loadAxisValues()

function reset(p: CatalogProduct) {
  Object.assign(form, structuredClone(toRaw(p)))
  links.value = (form.references.links ?? []).join('\n')
  loadAxisValues()
  dirty.value = false
}
watch(() => props.product, (p) => reset(p))
watch(form, () => { dirty.value = true }, { deep: true })

/** "Anunciar" (30/11/2026): salva o que estiver pendente e abre a escolha do canal de venda. */
async function anunciar() {
  if (dirty.value && !(await save())) return
  await navigateTo(`/produtos/anunciar/${form.id}`)
}

/** Fotos com IA: o que muda nas fotos já está salvo no servidor; não conta como alteração por salvar. */
async function onPhotos(p: CatalogProduct) {
  const was = dirty.value
  form.assets = p.assets
  form.images_info = p.images_info
  form.reference_variations = p.reference_variations
  form.reference_limit = p.reference_limit
  await nextTick()
  dirty.value = was
}
watch(links, () => { dirty.value = true })

// ----- imagens de referência
async function loadThumb(id: number) {
  if (thumbs[id]) return
  const blob = await queuedBlob(id, client.assetBlob)
  if (blob) thumbs[id] = URL.createObjectURL(blob)
}
watch(allRefs, (list) => list.forEach((a) => void loadThumb(a.id)), { immediate: true })
onBeforeUnmount(() => Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u)))

// Modelo com as palavras-chave (14/12/2026): o Modelo do Mercado Livre aceita até 110 caracteres (mesma regra da Curva
// ABC); entram palavras-chave inteiras, na ordem, até caber. Desmarcar volta ao Modelo de antes.
const MODEL_MAX = 110
const modelFromKeywords = ref(false)
let modelBefore: string | null = null
function keywordsModel(text: string) {
  const out: string[] = []
  for (const k of text.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean)) {
    if ([...out, k].join(' ').length <= MODEL_MAX) out.push(k)
  }
  return out.join(' ')
}
function toggleModelKeywords(on: boolean) {
  if (on) {
    modelBefore = form.model ?? ''
    form.model = keywordsModel(form.keywords ?? '')
  } else {
    form.model = modelBefore ?? form.model
    modelBefore = null
  }
  modelFromKeywords.value = on
}
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
/** até 12 fotos de referência (14/12/2026); com variações, 6 por variação até 80 no total (18/12/2026) */
const maxRefs = computed(() => referenceLimit(form))
const refRoom = computed(() => Math.max(0, maxRefs.value - allRefs.value.length))
const refBlocks = computed(() => (perVariation.value ? referenceBlocks(form) : []))
/** as imagens por variação já estão salvas no servidor: não contam como alteração por salvar */
async function onImagesPlan(plan: ImagesPlan) {
  if (!form.images_info) return
  const was = dirty.value
  form.images_info.plan = plan
  await nextTick()
  dirty.value = was
}
const missingPhotos = computed(() => missingPhotosText(form))
async function goToPhotos() {
  showRefs.value = true
  await nextTick()
  const at = document.querySelector('[data-falta-foto]') ?? document.querySelector('[data-test="refs-por-variacao"]')
  at?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}
async function setPerVariation(on: boolean) {
  const before = form.images_info?.plan ?? {}
  const plan = { ...before, enabled: on }
  await onImagesPlan(plan)
  try { await client.estimatePlan(form.id, plan) } catch (err) {
    await onImagesPlan(before)
    toast.error(apiErrorMessage(err, 'Não foi possível salvar a opção.'))
  }
}
async function moveRef(id: number, key: string) {
  try { await onPhotos(await client.moveReference(id, key)) } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível mudar a foto de variação.')) }
}
async function uploadImage(file: Blob, name: string) {
  if (!IMAGE_TYPES.includes(file.type)) { toast.error('Use imagens PNG, JPG ou WEBP.'); return }
  if (!refRoom.value) { toast.error(`No máximo ${maxRefs.value} fotos de referência.`); return }
  try {
    const asset = await client.addAsset(form.id, await shrinkImage(file), name)
    form.assets = [...form.assets, asset]
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível anexar a imagem.'))
  }
}
function onFiles(e: Event) {
  Array.from((e.target as HTMLInputElement).files ?? []).slice(0, refRoom.value).forEach((f) => uploadImage(f, f.name))
  ;(e.target as HTMLInputElement).value = ''
}
// Colar (Ctrl+V) um print ou imagem copiada (26/11/2026), além do upload de arquivo; texto colado segue normal.
function onPaste(e: ClipboardEvent) {
  if (!canEdit.value || componentPhotos.value) return
  const files = Array.from(e.clipboardData?.items ?? []).filter((it) => it.kind === 'file' && it.type.startsWith('image/')).map((it) => it.getAsFile()).filter((f): f is File => !!f)
  if (!files.length) return
  e.preventDefault()
  const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')
  files.forEach((f, i) => uploadImage(f, f.name && f.name !== 'image.png' ? f.name : `colada-${stamp}-${i + 1}.png`))
}

// Planilha das variações (26/11/2026): modelo com as variações já preenchidas e envio da planilha preenchida.
const sheetResult = ref<string | null>(null)
function downloadSheet() {
  if (!form.variations.length) makeGrid()
  if (!form.variations.length) { toast.error('Digite os valores das variações (ex.: Cor: azul, verde, preto) antes de baixar o modelo.'); return }
  const blob = new Blob([variationsSheet(form.variation_axes, form.variations)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `variacoes-${(form.name || 'produto').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'produto'}.csv`
  a.click()
  URL.revokeObjectURL(url)
}
async function onSheet(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (!/\.(csv|txt)$/i.test(file.name)) { toast.error('Envie a planilha em CSV (no Excel: Salvar como › CSV).'); return }
  const res = importVariationsSheet(await file.text(), form.variation_axes, form.variations)
  form.variations = res.variations
  loadAxisValues()
  sheetResult.value = `Planilha lida: ${res.updated} variação(ões) atualizada(s)${res.added ? `, ${res.added} nova(s)` : ''}.${res.problems.length ? ` ${res.problems.join(' ')}` : ''}`
  if (res.problems.length) toast.error(res.problems[0]!)
  else toast.success('Planilha aplicada. Confira a grade e clique em Salvar.')
}
async function removeImage(id: number) {
  await client.removeAsset(id).catch(() => null)
  form.assets = form.assets.filter((a) => a.id !== id)
}

// ----- variações
function addAxis(name: string) {
  const axis = name.trim()
  if (!axis || form.variation_axes.includes(axis) || form.variation_axes.length >= 3) return
  form.variation_axes = [...form.variation_axes, axis]
  axisValues[axis] = ''
  newAxis.value = ''
}
function removeAxis(axis: string) {
  form.variation_axes = form.variation_axes.filter((a) => a !== axis)
  Reflect.deleteProperty(axisValues, axis)
  form.variations = form.variations.map((v) => ({ ...v, attrs: Object.fromEntries(Object.entries(v.attrs).filter(([k]) => k !== axis)) }))
}
function makeGrid() {
  const values: Record<string, string[]> = {}
  for (const axis of form.variation_axes) values[axis] = (axisValues[axis] ?? '').split(/[,;\n]/)
  form.variations = buildGrid(form.variation_axes, values, form.variations)
}
function removeVariation(i: number) {
  form.variations = form.variations.filter((_, k) => k !== i)
}
const rowKey = (v: Variation, i: number) => v.key ?? `nova-${i}`
// "Repetir em todas" (26/11/2026): o preço ou o estoque inicial da 1ª variação vai para todas as outras (substitui)
const hasValue = (x: unknown) => x !== null && x !== undefined && x !== ''
function repeatFirst(field: 'price' | 'stock') {
  const value = form.variations[0]?.[field]
  if (!hasValue(value)) return
  form.variations = form.variations.map((v) => ({ ...v, [field]: value }))
}
const AXIS_PLACEHOLDERS: Record<string, string> = { Cor: 'Azul, Verde, Preto', Tamanho: 'P, M, G, GG', Voltagem: '127V, 220V', Tom: '104, 105, 109' }
// quantas variações a grade vai ter (produto dos valores de cada tipo)
const gridPreview = computed(() => {
  const counts = form.variation_axes.map((a) => (axisValues[a] ?? '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean).length)
  if (!counts.length || counts.some((n) => !n)) return 'Digite os valores de cada tipo.'
  const total = counts.reduce((a, b) => a * b, 1)
  return counts.length > 1 ? `${counts.join(' × ')} = ${total} variações` : `${total} variações`
})
const variationLabel = (v: Variation) => form.variation_axes.map((a) => v.attrs[a]).filter(Boolean).join(' / ')

function rememberHit(hit: SkuHit) { found[hit.sku] = hit }

// Kit de 1 produto com várias unidades (13/12/2026): um SKU só, com a quantidade. Abre assim quando já está salvo desse jeito.
const kitUnits = ref(form.kind === 'kit' && !form.kit_with_variations && form.kit_components.length === 1 && Number(form.kit_components[0]?.quantity) > 1)
function onKitUnits(yes: boolean) {
  kitUnits.value = yes
  if (yes && form.kit_components.length > 1) form.kit_components = form.kit_components.slice(0, 1)
  if (yes && form.kit_components.length === 1 && Number(form.kit_components[0]!.quantity) < 2) form.kit_components = [{ ...form.kit_components[0]!, quantity: 2 }]
}

function onKitToggle(yes: boolean) {
  form.kit_with_variations = yes
  if (yes) {
    form.no_reference_skus = false
    form.kit_components = []
    return
  }
  // "Não": a grade de kits sai (o usuário confirmou no card quando já havia kits montados)
  form.variations = []
  form.variation_axes = []
  form.common_components = []
  form.kit_simple_sku = null
  form.kit_parent_sku = null
}

// Monta a grade: uma variação por variação escolhida do pai, cada uma = variação + simples. Linhas que continuam (mesma
// variação do pai) mantêm SKU, EAN, preço e estoque já preenchidos.
async function onKitBuild(b: KitBuild) {
  const byChild = new Map(form.variations.map((v) => [v.components[0]?.sku, v]))
  form.kit_with_variations = true
  form.kit_simple_sku = b.simple
  form.kit_simple_quantity = b.simpleQty
  form.kit_parent_sku = b.parent
  form.kit_parent_quantity = b.parentQty
  form.kit_components = []
  form.variation_axes = [b.axis]
  form.common_components = [{ sku: b.simple, quantity: b.simpleQty }]
  form.variations = b.rows.map((r) => {
    const old = byChild.get(r.childSku)
    return {
      ...(old?.key ? { key: old.key } : {}),
      attrs: { [b.axis]: r.value },
      sku: old?.sku ?? null,
      gtin: old?.gtin ?? null, price: old?.price ?? r.suggestedPrice, stock: old?.stock ?? null,
      kit: true, components: [{ sku: r.childSku, quantity: b.parentQty }]
    }
  })
  loadAxisValues()
  if (await save()) toast.success(`${b.rows.length} kits montados. Preencha SKU, EAN e estoque; o preço veio sugerido pela soma dos preços cheios.`)
}
const kitComposition = (v: Variation) => [...v.components.map((c) => `${c.quantity > 1 ? `${c.quantity}× ` : ''}${c.sku}`),
  ...form.common_components.map((c) => `${c.quantity > 1 ? `${c.quantity}× ` : ''}${c.sku}`)].join(' + ')

// ----- salvar / IA
function payload(): Partial<CatalogProduct> {
  const { id: _id, assets: _a, components_info: _c, ai_suggestions: _s, ai_review: _r, ai_generated_at: _g, ai_error: _e, erp_exports: _x, created_at: _ca, updated_at: _ua, kind: _k, keyword_research: _kr, ...rest } = toRaw(form)
  return { ...rest, references: { ...form.references, links: links.value.split('\n').map((l) => l.trim()).filter(Boolean) } }
}

const problems = computed(() => {
  const list: string[] = []
  if (form.gtin && !validGtin(form.gtin)) list.push('EAN do produto inválido')
  form.variations.forEach((v) => { if (v.gtin && !validGtin(v.gtin)) list.push(`EAN inválido em ${variationLabel(v)}`) })
  form.titles.forEach((t, i) => { if (t.length > TITLE_MAX) list.push(`Título ${i + 1} com ${t.length} caracteres (máx. ${TITLE_MAX})`) })
  return list
})

async function save(status?: CatalogProduct['status']) {
  saving.value = true
  try {
    const saved = await client.update(form.id, { ...payload(), ...(status ? { status } : {}) })
    reset(saved)
    emit('saved', saved)
    toast.success(status === 'pronto' ? 'Produto marcado como pronto.' : 'Produto salvo.')
    return true
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível salvar o produto.'))
    return false
  } finally {
    saving.value = false
  }
}

/** "Refazer títulos e palavras-chave" (18/12/2026): só esses dois campos, pelas buscas do Mercado Livre e do Google. */
const refreshingTitles = ref(false)
async function refreshTitles() {
  if (dirty.value && !(await save())) return
  refreshingTitles.value = true
  try {
    const { title_warnings: warnings, ...p } = await client.refreshTitles(form.id)
    reset(p)
    emit('saved', p)
    tab.value = 'conteudo'
    if (warnings?.length) toast.show('success', `Títulos refeitos. ${warnings.join(' ')}`, 12000)
    else toast.success('Títulos e palavras-chave refeitos com as buscas reais.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível refazer os títulos agora.'))
  } finally {
    refreshingTitles.value = false
  }
}
const searchTerms = computed(() => form.keyword_research?.terms ?? [])
const LEVEL_LABELS = { alta: 'Alta', media: 'Média', baixa: 'Baixa' } as const
const titleTone = (t: string | undefined) => { const n = t?.length ?? 0; return n > TITLE_MAX ? 'text-danger' : n >= TITLE_MIN ? 'text-success' : 'text-warning' }

async function generate(replace = false) {
  if (dirty.value && !(await save())) return
  generating.value = true
  try {
    const p = await client.generate(form.id, replace)
    reset(p)
    emit('saved', p)
    tab.value = 'gerais'
    toast.success('Rascunho preenchido pela IA. Revise as seções e o "Para conferir".')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'A IA não conseguiu preencher agora.'))
  } finally {
    generating.value = false
  }
}

function useFiscal(field: 'ncm' | 'cest' | 'icms_origin' | 'sped_item_type') {
  const value = fiscalSuggestion.value[field]
  if (value === undefined || value === null) return
  ;(form as unknown as Record<string, unknown>)[field] = value
}
function useKept(field: string) {
  const value = kept.value[field]
  ;(form as unknown as Record<string, unknown>)[field] = Array.isArray(value) ? structuredClone(value) : value
  const next = Object.fromEntries(Object.entries(kept.value).filter(([k]) => k !== field))
  form.ai_suggestions = { ...form.ai_suggestions, kept: next }
}
const KEPT_LABELS: Record<string, string> = { name: 'Nome', brand: 'Marca', line: 'Linha', model: 'Modelo', category: 'Categoria', description: 'Descrição', keywords: 'Palavras-chave', seo_title: 'Título SEO', seo_description: 'Descrição SEO', titles: 'Títulos', technical_sheet: 'Ficha técnica', condition: 'Condição', sale_format: 'Formato de venda' }

function addTitle() { form.titles = [...form.titles, ''] }
function addSheetRow() { form.technical_sheet = [...form.technical_sheet, { name: '', value: '' }] }

const confirmDelete = ref(false)
async function destroy() {
  if (!confirmDelete.value) { confirmDelete.value = true; return }
  await client.remove(form.id).catch((err) => toast.error(apiErrorMessage(err, 'Não foi possível excluir.')))
  emit('deleted')
}

const hasReferences = computed(() => !!(links.value.trim() || form.references.text?.trim() || allRefs.value.length || form.kit_components.length ||
  form.common_components.length || form.variations.some((v) => v.components.length)))
const TABS = [
  { key: 'gerais', label: 'Dados gerais' }, { key: 'conteudo', label: 'Títulos e descrição' }, { key: 'ficha', label: 'Ficha técnica' },
  { key: 'fiscal', label: 'Fiscal' }, { key: 'estoque', label: 'Embalagem e estoque' }, { key: 'outros', label: 'Outros' }
] as const
</script>

<template>
  <div class="space-y-5" data-test="produto-ia">
    <!-- cabeçalho -->
    <div class="card flex flex-wrap items-center gap-3 p-4">
      <SparklesIcon class="h-6 w-6 text-primary" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <p class="truncate text-[17px] font-semibold text-ink">{{ form.name || 'Novo produto' }}</p>
        <p class="text-[13px] text-ink-3">
          {{ KIND_LABELS[form.kind] }} · <span data-test="produto-status">{{ STATUS_LABELS[form.status] }}</span>
          <template v-if="form.ai_generated_at"> · rascunho da IA em {{ dateTimeShort(form.ai_generated_at) }}</template>
        </p>
      </div>
      <template v-if="canEdit">
        <button type="button" class="btn-secondary h-9" :disabled="saving" data-test="produto-salvar" @click="save()">{{ saving ? 'Salvando…' : 'Salvar' }}</button>
        <button type="button" class="btn-primary h-9" :disabled="saving || problems.length > 0 || !form.name || !!missingPhotos" :title="missingPhotos ?? undefined" data-test="produto-pronto" @click="save('pronto')">Marcar como pronto</button>
        <button type="button" class="btn-secondary h-9" :disabled="saving || product.status !== 'pronto' || dirty" :title="product.status !== 'pronto' ? 'Marque o produto como pronto para exportar ao ERP' : dirty ? 'Salve as alterações antes de exportar' : 'Criar o produto no ERP conectado à empresa (com confirmação)'" data-test="produto-exportar" @click="navigateTo(`/produtos/ficha/lunna-${product.id}?exportar=1`)">Exportar para o ERP</button>
        <!-- Anunciar / Publicar (30/11/2026): escolhe o canal e prepara os anúncios; nada vai ao canal antes de Publicar -->
        <button type="button" class="btn-primary h-9" :disabled="saving || !!missingPhotos" :title="missingPhotos ? missingPhotos : dirty ? 'Salva o produto e abre o Anunciar' : 'Anunciar o produto num canal de venda'" data-test="produto-anunciar" @click="anunciar">Anunciar</button>
      </template>
    </div>
    <p v-if="problems.length" class="rounded-card border border-danger bg-danger-soft px-3 py-2 text-[13px] text-danger" data-test="produto-problemas">{{ problems.join(' · ') }}</p>

    <MissingPhotos v-if="createdAlready && canEdit" :text="missingPhotos" @show="goToPhotos" />

    <!-- kit: 1 produto com variações + 1 produto simples -->
    <KitVariationsCard
      v-if="form.kind === 'kit'"
      :enabled="form.kit_with_variations"
      :simple-sku="form.kit_simple_sku"
      :simple-qty="Number(form.kit_simple_quantity) || 1"
      :parent-sku="form.kit_parent_sku"
      :parent-qty="Number(form.kit_parent_quantity) || 1"
      :built-count="form.kit_with_variations ? form.variations.length : 0"
      :can-edit="canEdit"
      :units="kitUnits"
      @units="onKitUnits"
      @toggle="onKitToggle"
      @build="onKitBuild"
    />

    <!-- 1. referências: na criação ficam abertas (é a entrada de dados); no produto já criado, atrás do botão (11/12/2026) -->
    <button v-if="createdAlready" type="button" class="btn-secondary self-start" :aria-expanded="showRefs" data-test="mostrar-referencias" @click="showRefs = !showRefs">
      {{ showRefs ? 'Ocultar referências de criação do produto' : 'Mostrar referências de criação do produto' }}
    </button>
    <template v-if="!createdAlready || showRefs">
    <section class="card space-y-4 p-5" data-test="produto-referencias">
      <div>
        <p class="text-[15px] font-semibold text-ink">1. Referências</p>
        <p class="text-[12px] text-ink-3">A IA usa só o que estiver aqui. Links de anúncios do Mercado Livre são lidos pela API; outros sites, pelo texto da página.</p>
      </div>

      <div v-if="form.kind === 'kit' && !form.kit_with_variations" class="space-y-2 rounded-card border border-line p-3" data-test="kit-componentes">
        <template v-if="kitUnits">
          <p class="text-[13px] font-semibold text-ink">SKU do produto e quantidade de unidades</p>
          <p class="text-[12px] text-ink-3">O kit é formado por várias unidades deste produto (use "qtd" para o número de unidades). Textos, ficha técnica e imagens partem dele.</p>
        </template>
        <template v-else>
          <p class="text-[13px] font-semibold text-ink">SKUs que compõem o kit</p>
          <p class="text-[12px] text-ink-3">Textos, ficha técnica e imagens do kit partem dos dados desses produtos.</p>
        </template>
        <SkuPicker v-model="form.kit_components" :info="info" :max="kitUnits ? 1 : 0" :exclude-id="form.id" :disabled="!canEdit || form.no_reference_skus" test-id="kit" @found="rememberHit" />
        <p v-if="kitUnits && form.kit_components.length === 1 && Number(form.kit_components[0]!.quantity) < 2" class="text-[12px] text-warning" data-test="kit-unidades-aviso">Informe 2 ou mais unidades.</p>
        <p v-if="kitCost !== null" class="text-[12px] text-ink-2">Custo somado dos componentes: <strong>{{ brl(kitCost) }}</strong></p>
        <p v-if="kitPriceSuggestion.price !== null" class="text-[12px] text-ink-2" data-test="kit-preco-sugerido">Preço sugerido (soma dos preços cheios dos componentes): <strong>{{ brl(kitPriceSuggestion.price) }}</strong> · vai para o preço de venda se ele estiver vazio, e pode ser editado.</p>
        <p v-else-if="kitPriceSuggestion.missing.length" class="text-[12px] text-warning" data-test="kit-preco-faltando">Sem preço de venda cadastrado: {{ kitPriceSuggestion.missing.join(', ') }}. O preço do kit não foi sugerido.</p>
        <label class="flex items-center gap-2 text-[13px] text-ink-2">
          <input v-model="form.no_reference_skus" type="checkbox" :disabled="!canEdit" data-test="kit-sem-skus" />
          Não tenho / não quero SKUs de referência (seguir com as referências abaixo)
        </label>
      </div>

      <div class="grid gap-3 md:grid-cols-2">
        <div class="text-[13px]">
          <label class="block">
            <span class="mb-1 block font-semibold text-ink">Links (um por linha)</span>
            <textarea v-model="links" rows="4" class="input h-auto py-2 disabled:opacity-50" :disabled="!canEdit || componentsOnly" placeholder="https://www.mercadolivre.com.br/... ou site do fabricante" data-test="produto-links" />
          </label>
          <label v-if="showComponentRefs" class="mt-2 flex cursor-pointer items-start gap-2 rounded-card border border-primary bg-primary-soft px-3 py-2 text-[14px] font-semibold text-ink" data-test="kit-usar-componentes">
            <input v-model="form.use_component_references" type="checkbox" class="mt-1" :disabled="!canEdit" data-test="kit-usar-componentes-caixa" />
            <span>Usar como referências os produtos que formarão o(s) kit(s), inclusive suas descrições, fichas técnicas e demais especificações.</span>
          </label>
        </div>
        <label class="text-[13px]">
          <span class="mb-1 block font-semibold text-ink">Texto (manual, especificações, descrição do fornecedor…)</span>
          <textarea v-model="form.references.text" rows="4" class="input h-auto py-2 disabled:opacity-50" :disabled="!canEdit || componentsOnly" data-test="produto-texto" />
          <span class="mt-1 block text-[12px] text-ink-3" data-test="produto-texto-dica">Sugerimos colar aqui a ficha técnica, descrição, perguntas e respostas e avaliações do(s) anúncio(s) utilizado(s) como referência no campo anterior.</span>
        </label>
      </div>
      <PerVariationToggle v-if="form.kind === 'variations' && form.images_info" :checked="perVariation" :disabled="!canEdit" data-test="refs-por-variacao" @change="setPerVariation" />
      <VariationReferences v-if="perVariation" :product="form" :can-edit="canEdit" :thumbs="thumbs" @update="onPhotos" />
      <div v-if="!perVariation || refBlocks.length">
        <p v-if="perVariation" class="mb-1 text-[13px] font-semibold text-ink">Fotos gerais <span class="font-normal text-ink-3">(valem para todas as variações e contam no mesmo total)</span></p>
        <p v-else class="mb-1 text-[13px] font-semibold text-ink">Fotos do produto <span class="font-normal text-ink-3">(até {{ maxRefs }})</span></p>
        <p v-if="!perVariation && allRefs.length > maxRefs" class="mb-1 text-[12px] text-warning" data-test="refs-acima">São {{ allRefs.length }} fotos e, sem imagens diferentes por variação, o limite é {{ maxRefs }}. Nenhuma foi apagada; para anexar outra, tire algumas.</p>
        <div class="flex flex-wrap items-center gap-2" @paste="onPaste">
          <RefPhoto v-for="a in refImages" :key="a.id" :asset="a" :thumb="thumbs[a.id]" :can-edit="canEdit" :blocks="refBlocks" @remove="removeImage(a.id)" @move="moveRef(a.id, $event)" />
          <label v-if="canEdit && refRoom" class="btn-secondary h-9" :class="componentPhotos ? 'pointer-events-none opacity-50' : 'cursor-pointer'" :aria-disabled="componentPhotos" data-test="produto-anexar-botao">
            Anexar fotos
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple class="hidden" :disabled="componentPhotos" data-test="produto-anexar" @change="onFiles" />
          </label>
          <div
            v-if="canEdit && refRoom"
            :tabindex="componentPhotos ? -1 : 0"
            role="button"
            :aria-disabled="componentPhotos"
            class="flex h-20 min-w-[220px] flex-1 items-center justify-center rounded border-2 border-dashed border-line px-3 text-center text-[12px] text-ink-3 outline-none focus:border-primary focus:text-primary"
            :class="componentPhotos ? 'pointer-events-none opacity-50' : ''"
            aria-label="Área para colar imagem: clique e pressione Ctrl+V"
            data-test="produto-colar"
          >
            Clique aqui e cole (Ctrl+V) um print ou uma imagem copiada
          </div>
        </div>
      </div>
      <label v-if="showComponentRefs" class="flex cursor-pointer items-start gap-2 rounded-card border border-primary bg-primary-soft px-3 py-2 text-[14px] font-semibold text-ink" data-test="kit-usar-fotos">
        <input v-model="form.use_component_photos" type="checkbox" class="mt-1" :disabled="!canEdit" data-test="kit-usar-fotos-caixa" />
        <span>Usar como referências as fotos dos produtos que formarão o(s) kit(s).</span>
      </label>
      <label class="block text-[13px]">
        <span class="mb-1 block font-semibold text-ink">Observações para a IA</span>
        <textarea v-model="form.notes" rows="2" class="input h-auto py-2" :disabled="!canEdit" placeholder="Ex.: produto sem garantia de fábrica; destacar que vem com difusor." />
      </label>
    </section>
    </template>

    <!-- 2. variações -->
    <section v-if="showGrid" class="card space-y-4 p-5" data-test="produto-variacoes">
      <div v-if="variationKit">
        <p class="text-[15px] font-semibold text-ink">2. Kits por variação</p>
        <p class="text-[12px] text-ink-3" data-test="kits-por-variacao">
          Cada linha é um kit: a variação de <strong class="font-mono">{{ form.kit_parent_sku }}</strong> + <strong class="font-mono">{{ form.kit_simple_sku }}</strong>.
          Preencha SKU, EAN, preço e estoque inicial de cada kit (ou use a planilha). Para trocar os SKUs ou as variações, use "Montar de novo" em Composição do kit.
        </p>
      </div>
      <div v-else>
        <p class="text-[15px] font-semibold text-ink">2. Variações</p>
        <p class="text-[12px] text-ink-3">
          Escolha os <strong>tipos de variação</strong> do produto: pode combinar até 3 (ex.: roupas com <strong>Cor</strong> e <strong>Tamanho</strong>).
          Em cada tipo, digite os valores separados por vírgula e clique em "Montar grade": a grade cria todas as combinações (Azul / P, Azul / M, Verde / P…).
          Uma variação pode ser um kit: marque "É kit" e escolha o item dela; o que vai em todas fica em "Itens em todas as variações-kit".
        </p>
      </div>
      <div v-if="form.variation_axes.length && !variationKit" class="space-y-2" data-test="tipos-variacao">
        <div v-for="(axis, i) in form.variation_axes" :key="axis" class="grid items-center gap-2 md:grid-cols-[200px_1fr_auto]">
          <span class="text-[13px] font-semibold text-ink">{{ i + 1 }}º tipo: {{ axis }}</span>
          <input v-model="axisValues[axis]" class="input h-9" :disabled="!canEdit" :placeholder="AXIS_PLACEHOLDERS[axis] ?? 'valor 1, valor 2, valor 3'" :data-test="`eixo-${axis}`" />
          <button v-if="canEdit" type="button" class="btn-link p-0 text-[12px]" :aria-label="`Remover ${axis}`" @click="removeAxis(axis)">remover</button>
        </div>
      </div>
      <div v-if="canEdit && form.variation_axes.length < 3 && !variationKit" class="flex flex-wrap items-center gap-2 rounded-card border border-dashed border-line px-3 py-2" data-test="adicionar-tipo">
        <span class="text-[13px] text-ink-2">{{ form.variation_axes.length ? 'Adicionar outro tipo de variação:' : 'Adicionar tipo de variação:' }}</span>
        <button v-for="s in AXIS_SUGGESTIONS.filter((x) => !form.variation_axes.includes(x))" :key="s" type="button" class="btn-secondary h-8 px-3 text-[13px]" :data-test="`tipo-sugestao-${s}`" @click="addAxis(s)">+ {{ s }}</button>
        <input v-model="newAxis" class="input h-8 w-48" placeholder="Outro tipo de variação" data-test="eixo-novo" @keydown.enter.prevent="addAxis(newAxis)" />
        <button type="button" class="btn-secondary h-8 px-3 text-[13px]" :disabled="!newAxis.trim()" data-test="eixo-adicionar" @click="addAxis(newAxis)">Adicionar</button>
      </div>
      <div v-if="canEdit && form.variation_axes.length && !variationKit" class="flex items-center gap-3">
        <button type="button" class="btn-primary h-9" data-test="montar-grade" @click="makeGrid">Montar grade</button>
        <span class="text-[12px] text-ink-3">{{ gridPreview }}</span>
      </div>
      <div v-if="canEdit && form.variation_axes.length" class="flex flex-wrap items-center gap-2 rounded-card border border-line bg-surface-2 px-3 py-2 text-[13px]" data-test="variacoes-planilha">
        <span class="text-ink-2">SKU, EAN, preço e estoque também por planilha:</span>
        <button type="button" class="btn-secondary h-8 px-3 text-[13px]" data-test="planilha-baixar" @click="downloadSheet">Baixar modelo de planilha</button>
        <label class="btn-secondary h-8 cursor-pointer px-3 text-[13px]">
          Enviar planilha preenchida
          <input type="file" accept=".csv,text/csv" class="hidden" data-test="planilha-enviar" @change="onSheet" />
        </label>
        <span class="w-full text-[11px] text-ink-3">O modelo vem com as variações da grade já preenchidas (uma linha por variação). Preencha SKU, EAN, preço e estoque no Excel, salve em CSV e envie.</span>
        <span v-if="sheetResult" class="w-full text-[12px] text-ink" data-test="planilha-resultado">{{ sheetResult }}</span>
      </div>

      <div v-if="form.variations.length" class="overflow-x-auto">
        <table class="w-full min-w-[820px] border-collapse text-[13px]">
          <thead class="bg-surface-2 text-left text-ink-2">
            <tr><th class="px-2 py-2">Variação</th><th class="px-2 py-2">SKU</th><th class="px-2 py-2">EAN</th><th class="px-2 py-2">Preço</th><th class="px-2 py-2">Estoque inicial</th><th class="px-2 py-2">{{ variationKit ? 'Composição' : 'É kit' }}</th><th class="px-2 py-2" /></tr>
          </thead>
          <tbody>
            <template v-for="(v, i) in form.variations" :key="rowKey(v, i)">
              <tr class="border-b border-line" data-test="variacao-linha">
                <td class="px-2 py-1 font-semibold text-ink">{{ variationLabel(v) }}</td>
                <td class="px-2 py-1"><input v-model="v.sku" class="input h-8" :disabled="!canEdit" data-test="variacao-sku" /></td>
                <td class="px-2 py-1"><input v-model="v.gtin" class="input h-8" :class="v.gtin && !validGtin(v.gtin) ? 'border-danger' : ''" :disabled="!canEdit" data-test="variacao-ean" /></td>
                <td class="px-2 py-1">
                  <div class="flex items-center gap-1">
                    <input v-model.number="v.price" type="number" step="0.01" min="0" class="input h-8 w-28" :disabled="!canEdit" data-test="variacao-preco" />
                    <button v-if="canEdit && i === 0 && hasValue(v.price) && form.variations.length > 1" type="button" class="btn-link whitespace-nowrap p-0 text-[12px]" data-test="repetir-preco" @click="repeatFirst('price')">Repetir em todas</button>
                  </div>
                </td>
                <td class="px-2 py-1">
                  <div class="flex items-center gap-1">
                    <input v-model.number="v.stock" type="number" step="1" min="0" class="input h-8 w-24" :disabled="!canEdit" placeholder="opcional" data-test="variacao-estoque" />
                    <button v-if="canEdit && i === 0 && hasValue(v.stock) && form.variations.length > 1" type="button" class="btn-link whitespace-nowrap p-0 text-[12px]" data-test="repetir-estoque" @click="repeatFirst('stock')">Repetir em todas</button>
                  </div>
                </td>
                <td v-if="variationKit" class="px-2 py-1 font-mono text-[12px] text-ink-2" data-test="variacao-composicao">{{ kitComposition(v) }}</td>
                <td v-else class="px-2 py-1">
                  <label class="flex items-center gap-1">
                    <input v-model="v.kit" type="checkbox" :disabled="!canEdit" data-test="variacao-kit" @change="v.kit && (openKitRow = rowKey(v, i))" />
                    <button v-if="v.kit" type="button" class="btn-link p-0 text-[12px]" @click="openKitRow = openKitRow === rowKey(v, i) ? null : rowKey(v, i)">{{ v.components.length ? `${v.components.length} item(ns)` : 'escolher' }}</button>
                  </label>
                </td>
                <td class="px-2 py-1 text-right"><button v-if="canEdit" type="button" class="btn-link p-0.5" aria-label="Tirar variação" @click="removeVariation(i)"><TrashIcon class="h-4 w-4" /></button></td>
              </tr>
              <tr v-if="v.kit && !variationKit && openKitRow === rowKey(v, i)" class="border-b border-line bg-surface-2">
                <td colspan="7" class="px-3 py-2">
                  <p class="mb-1 text-[12px] text-ink-2">Item próprio de <strong>{{ variationLabel(v) }}</strong> (o que muda nesta variação). Os itens comuns entram sozinhos.</p>
                  <SkuPicker v-model="v.components" :info="info" :disabled="!canEdit" test-id="variacao-componente" @found="rememberHit" />
                  <p v-if="compositionCost([...form.common_components, ...v.components], info) !== null" class="mt-1 text-[12px] text-ink-3">Custo da composição: {{ brl(compositionCost([...form.common_components, ...v.components], info)) }}</p>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <div v-if="hasKitRows && !variationKit" class="space-y-2 rounded-card border border-line p-3" data-test="itens-comuns">
        <p class="text-[13px] font-semibold text-ink">Itens em todas as variações-kit</p>
        <p class="text-[12px] text-ink-3">Ex.: o Pó Solto que vai junto de cada tom de base, ou o difusor que vai com o secador de 127V e de 220V.</p>
        <SkuPicker v-model="form.common_components" :info="info" :disabled="!canEdit" test-id="comum" @found="rememberHit" />
      </div>
      <MissingPhotos v-if="!createdAlready && canEdit && form.variations.length" :text="missingPhotos" @show="goToPhotos" />
    </section>

    <!-- 3. IA -->
    <section class="card flex flex-wrap items-center gap-3 p-5" data-test="produto-ia-gerar">
      <div class="min-w-0 flex-1">
        <p class="text-[15px] font-semibold text-ink">{{ showGrid ? '3' : '2' }}. Rascunho com IA</p>
        <p class="text-[12px] text-ink-3">Preenche nome, marca, modelo, categoria, títulos ({{ TITLE_MIN }} a {{ TITLE_MAX }} caracteres), descrição, ficha técnica e SEO só com o que está nas referências, e sugere os campos fiscais. O que você já digitou não é trocado.</p>
        <p v-if="form.ai_error" class="mt-1 text-[12px] text-danger">{{ form.ai_error }}</p>
      </div>
      <template v-if="canEdit">
        <button type="button" class="btn-primary h-10 px-5" :disabled="generating || !hasReferences || !!missingPhotos" :title="missingPhotos ?? undefined" data-test="produto-gerar" @click="generate(false)">
          <ArrowPathIcon v-if="generating" class="h-4 w-4 animate-spin" />
          <SparklesIcon v-else class="h-4 w-4" />
          {{ generating ? 'Gerando… (até 1 minuto)' : form.ai_generated_at ? 'Completar com a IA' : 'Gerar rascunho com IA' }}
        </button>
        <button v-if="form.ai_generated_at" type="button" class="btn-secondary h-10" :disabled="generating || !!missingPhotos" title="Gera de novo e troca nome, títulos, descrição, ficha e SEO; preço, SKU, EAN, estoque e medidas digitadas ficam" data-test="produto-regerar" @click="generate(true)">Gerar de novo substituindo os textos</button>
        <AiBrands use="text" />
      </template>
      <MissingPhotos v-if="!createdAlready && canEdit" :text="missingPhotos" @show="goToPhotos" />
      <p v-if="!showReview" class="w-full text-[12px] text-ink-3" data-test="produto-proximos">A revisão do cadastro e as fotos do anúncio abrem depois que o rascunho for gerado.</p>
    </section>

    <template v-if="showReview">
    <!-- 4. revisão -->
    <section class="grid gap-5 lg:grid-cols-[1fr_320px]">
      <div class="card space-y-4 p-5" data-test="produto-revisao">
        <p class="text-[15px] font-semibold text-ink">{{ showGrid ? '4' : '3' }}. Revisão do cadastro</p>
        <nav class="flex flex-wrap gap-1 border-b border-line">
          <button v-for="t in TABS" :key="t.key" type="button" class="-mb-px border-b-2 px-3 py-2 text-[13px]" :class="tab === t.key ? 'border-primary font-semibold text-primary' : 'border-transparent text-ink-2'" :data-test="`aba-${t.key}`" @click="tab = t.key">{{ t.label }}</button>
        </nav>

        <fieldset :disabled="!canEdit" class="space-y-3">
          <div v-if="tab === 'gerais'" class="grid gap-3 md:grid-cols-2">
            <label class="text-[13px] md:col-span-2"><span class="mb-1 block font-semibold">Nome do produto</span><input v-model="form.name" class="input" maxlength="120" data-test="campo-nome" /></label>
            <label class="text-[13px]"><span class="mb-1 block font-semibold">SKU{{ showGrid ? ' do produto pai' : '' }}</span><input v-model="form.sku" class="input" data-test="campo-sku" /></label>
            <label v-if="!showGrid" class="text-[13px]"><span class="mb-1 block font-semibold">EAN / GTIN</span><input v-model="form.gtin" class="input" :class="form.gtin && !validGtin(form.gtin) ? 'border-danger' : ''" data-test="campo-ean" /></label>
            <label class="text-[13px]"><span class="mb-1 block font-semibold">Marca</span><input v-model="form.brand" class="input" /></label>
            <label class="text-[13px]"><span class="mb-1 block font-semibold">Linha</span><input v-model="form.line" class="input" /></label>
            <div class="text-[13px]">
              <label><span class="mb-1 block font-semibold">Modelo</span><input v-model="form.model" class="input" :maxlength="MODEL_MAX" data-test="campo-modelo" /></label>
              <label v-if="form.keywords?.trim()" class="mt-1 flex items-center gap-2 text-[12px] text-ink-2" :title="`Junta as palavras-chave (aba Títulos e descrição) até ${MODEL_MAX} caracteres, sem cortar palavra`">
                <input type="checkbox" :checked="modelFromKeywords" :disabled="!canEdit" data-test="modelo-palavras-chave" @change="toggleModelKeywords(($event.target as HTMLInputElement).checked)" />
                Preencher com as palavras-chave encontradas
              </label>
              <span class="text-[11px] text-ink-3">{{ form.model?.length ?? 0 }}/{{ MODEL_MAX }}</span>
            </div>
            <label class="text-[13px] md:col-span-2"><span class="mb-1 block font-semibold">Categoria (caminho completo)</span><input v-model="form.category" class="input" /></label>
            <label class="text-[13px]"><span class="mb-1 block font-semibold">Condição</span>
              <select v-model="form.condition" class="input"><option value="novo">Novo</option><option value="usado">Usado</option><option value="recondicionado">Recondicionado</option></select></label>
            <label class="text-[13px]"><span class="mb-1 block font-semibold">Formato de venda</span>
              <select v-model="form.sale_format" class="input"><option value="unidade">Unidade</option><option value="kit">Kit</option><option value="pack">Pack</option></select></label>
            <label class="text-[13px]"><span class="mb-1 block font-semibold">Unidade</span><input v-model="form.unit" class="input" placeholder="UN" /></label>
            <label class="text-[13px]"><span class="mb-1 block font-semibold">Preço de venda (R$)</span><input v-model="form.price" type="number" step="0.01" min="0" class="input" data-test="campo-preco" /></label>
            <label class="text-[13px]"><span class="mb-1 block font-semibold">Custo (R$) <span class="font-normal text-ink-3">· opcional</span></span><input v-model="form.cost_price" type="number" step="0.01" min="0" class="input" data-test="campo-custo" />
              <span class="mt-1 block text-[11px] text-ink-3" data-test="custo-dica">O custo será atualizado pelo valor de custo informado no lançamento do seu estoque, pelo método PEPS (Primeiro que entra, primeira que sai)</span>
              <span v-if="form.kind === 'kit' && kitCost !== null" class="mt-1 block text-[11px] text-ink-3">componentes somam {{ brl(kitCost) }} · <button type="button" class="btn-link p-0 text-[11px]" @click="form.cost_price = kitCost">usar</button></span></label>
          </div>

          <div v-else-if="tab === 'conteudo'" class="space-y-3">
            <div>
              <p class="mb-1 text-[13px] font-semibold">Títulos sugeridos <span class="font-normal text-ink-3">(de {{ TITLE_MIN }} a {{ TITLE_MAX }} caracteres, diferentes entre si: o ML inativa anúncios com o mesmo título)</span></p>
              <div v-for="(_, i) in form.titles" :key="i" class="mb-1">
               <div class="flex items-center gap-2">
                <input v-model="form.titles[i]" class="input h-9 flex-1" :class="(form.titles[i]?.length ?? 0) > TITLE_MAX ? 'border-danger' : ''" data-test="campo-titulo" />
                <span class="w-12 text-right text-[12px]" :class="titleTone(form.titles[i])" data-test="contador-titulo">{{ form.titles[i]?.length ?? 0 }}/{{ TITLE_MAX }}</span>
                <button type="button" class="btn-link p-0.5" aria-label="Tirar título" @click="form.titles = form.titles.filter((_, k) => k !== i)"><XMarkIcon class="h-4 w-4" /></button>
               </div>
               <p v-if="citedVariation(form.titles[i], form)" class="mt-0.5 text-[12px] text-danger" data-test="titulo-variacao">Cita a variação {{ citedVariation(form.titles[i], form) }}: o anúncio vende todas, tire do título.</p>
              </div>
              <div class="flex flex-wrap items-center gap-3">
                <button type="button" class="btn-link text-[13px]" @click="addTitle">+ título</button>
                <button v-if="canEdit && form.name" type="button" class="btn-secondary h-9 text-[13px]" :disabled="refreshingTitles || generating" title="Troca só os títulos e as palavras-chave; o resto do cadastro não muda" data-test="refazer-titulos" @click="refreshTitles">
                  {{ refreshingTitles ? 'Consultando as buscas…' : 'Refazer títulos e palavras-chave' }}</button>
                <AiBrands use="text" />
              </div>
            </div>
            <label class="block text-[13px]"><span class="mb-1 block font-semibold">Descrição <span class="font-normal text-ink-3">(texto simples, sem links, contatos ou emojis)</span></span>
              <textarea v-model="form.description" rows="12" class="input h-auto py-2 font-mono text-[12px]" data-test="campo-descricao" /></label>
            <div class="grid gap-3 md:grid-cols-2">
              <label class="text-[13px] md:col-span-2"><span class="mb-1 block font-semibold">Palavras-chave</span><input v-model="form.keywords" class="input" /></label>
              <details v-if="searchTerms.length" class="rounded-card border border-line px-3 py-2 text-[13px] md:col-span-2" data-test="buscas-reais">
                <summary class="cursor-pointer font-semibold text-ink">Buscas reais usadas ({{ searchTerms.filter((t) => t.used).length }} de {{ searchTerms.length }} encontradas)</summary>
                <p class="mt-1 text-[12px] text-ink-3">Mercado Livre: posição entre as buscas em alta da categoria. Google: posição nas sugestões de busca. Nenhum dos dois informa o número de buscas; a relevância vem dessas posições.</p>
                <table class="mt-2 w-full text-[13px]">
                  <thead><tr class="text-left text-[12px] text-ink-3"><th class="py-1 font-medium">Busca</th><th class="font-medium">Relevância</th><th class="font-medium">Mercado Livre</th><th class="font-medium">Google</th><th class="font-medium">Palavra-chave</th></tr></thead>
                  <tbody><tr v-for="t in searchTerms" :key="t.term" class="border-t border-line" :class="t.used ? 'text-ink' : 'text-ink-3'">
                    <td class="py-1">{{ t.term }}</td><td>{{ LEVEL_LABELS[t.level] }}</td><td>{{ t.ml ? `${t.ml}º` : '—' }}</td><td>{{ t.google ? `${t.google}º` : '—' }}</td><td>{{ t.used ? 'usada' : '—' }}</td></tr></tbody>
                </table>
              </details>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Título SEO</span><input v-model="form.seo_title" class="input" /></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Link do vídeo</span><input v-model="form.video_url" class="input" /></label>
              <label class="text-[13px] md:col-span-2"><span class="mb-1 block font-semibold">Descrição SEO</span><textarea v-model="form.seo_description" rows="2" class="input h-auto py-2" /></label>
            </div>
          </div>

          <div v-else-if="tab === 'ficha'" class="space-y-1">
            <div v-for="(row, i) in form.technical_sheet" :key="i" class="flex items-center gap-2" data-test="ficha-linha">
              <input v-model="row.name" class="input h-9 w-1/3" placeholder="Atributo" />
              <input v-model="row.value" class="input h-9 flex-1" placeholder="Valor" />
              <button type="button" class="btn-link p-0.5" aria-label="Tirar linha" @click="form.technical_sheet = form.technical_sheet.filter((_, k) => k !== i)"><XMarkIcon class="h-4 w-4" /></button>
            </div>
            <button type="button" class="btn-link text-[13px]" @click="addSheetRow">+ atributo</button>
          </div>

          <div v-else-if="tab === 'fiscal'" class="space-y-3" data-test="aba-fiscal-conteudo">
            <p class="flex items-start gap-2 rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink">
              <ExclamationTriangleIcon class="mt-0.5 h-4 w-4 shrink-0 text-warning" />
              Campos fiscais vão para a nota fiscal: a IA só sugere. Confira com a sua contabilidade antes de usar.
            </p>
            <p v-if="fiscalSuggestion.why" class="text-[12px] text-ink-3">Sugestão da IA: {{ fiscalSuggestion.why }}</p>
            <div class="grid gap-3 md:grid-cols-2">
              <label class="text-[13px]"><span class="mb-1 block font-semibold">NCM</span><input v-model="form.ncm" class="input border-warning" data-test="campo-ncm" />
                <span v-if="fiscalSuggestion.ncm && fiscalSuggestion.ncm !== form.ncm" class="mt-1 block text-[12px] text-ink-3">sugerido: {{ fiscalSuggestion.ncm }} · <button type="button" class="btn-link p-0 text-[12px]" data-test="usar-ncm" @click="useFiscal('ncm')">usar</button></span></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">CEST</span><input v-model="form.cest" class="input border-warning" />
                <span v-if="fiscalSuggestion.cest && fiscalSuggestion.cest !== form.cest" class="mt-1 block text-[12px] text-ink-3">sugerido: {{ fiscalSuggestion.cest }} · <button type="button" class="btn-link p-0 text-[12px]" @click="useFiscal('cest')">usar</button></span></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Origem (ICMS)</span>
                <select v-model="form.icms_origin" class="input border-warning"><option :value="null">Selecione</option><option v-for="(o, i) in ICMS_ORIGINS" :key="i" :value="i">{{ o }}</option></select>
                <span v-if="fiscalSuggestion.icms_origin !== undefined && fiscalSuggestion.icms_origin !== form.icms_origin" class="mt-1 block text-[12px] text-ink-3">sugerido: {{ ICMS_ORIGINS[fiscalSuggestion.icms_origin] }} · <button type="button" class="btn-link p-0 text-[12px]" @click="useFiscal('icms_origin')">usar</button></span></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Tipo do item (SPED)</span>
                <select v-model="form.sped_item_type" class="input border-warning"><option :value="null">Selecione</option><option v-for="s in SPED_TYPES" :key="s" :value="s">{{ s }}</option></select>
                <span v-if="fiscalSuggestion.sped_item_type && fiscalSuggestion.sped_item_type !== form.sped_item_type" class="mt-1 block text-[12px] text-ink-3">sugerido: {{ fiscalSuggestion.sped_item_type }} · <button type="button" class="btn-link p-0 text-[12px]" @click="useFiscal('sped_item_type')">usar</button></span></label>
            </div>
          </div>

          <div v-else-if="tab === 'estoque'" class="space-y-3">
            <p class="text-[12px] text-ink-3">
              Embalagem pronta para envio: largura × altura × comprimento em cm inteiros e peso bruto em kg.
              <span v-if="form.package_source === 'ia'" class="font-semibold text-ink-2">Medidas tiradas das referências pela IA: confira.</span>
              <span v-else-if="form.package_source === 'nao_encontrado'" class="font-semibold text-danger">Não encontradas nas referências: informe.</span>
            </p>
            <div class="grid gap-3 md:grid-cols-4">
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Largura (cm)</span><input v-model.number="form.package_width" type="number" min="0" step="1" class="input" /></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Altura (cm)</span><input v-model.number="form.package_height" type="number" min="0" step="1" class="input" /></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Comprimento (cm)</span><input v-model.number="form.package_length" type="number" min="0" step="1" class="input" /></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Peso bruto (kg)</span><input v-model="form.weight_gross" type="number" min="0" step="0.001" class="input" /></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Peso líquido (kg)</span><input v-model="form.weight_net" type="number" min="0" step="0.001" class="input" /></label>
            </div>
            <div class="grid gap-3 border-t border-line pt-3 md:grid-cols-3">
              <label class="flex items-center gap-2 text-[13px] md:col-span-3"><input v-model="form.stock_control" type="checkbox" /> Controlar estoque</label>
              <label v-if="!showGrid" class="text-[13px]"><span class="mb-1 block font-semibold">Estoque inicial</span><input v-model="form.initial_stock" type="number" min="0" step="1" class="input" placeholder="opcional" data-test="campo-estoque" />
                <span class="mt-1 block text-[11px] text-ink-3">Pode deixar em branco e lançar depois na seção Estoque.</span></label>
              <p v-else class="text-[12px] text-ink-3 md:col-span-3">O estoque inicial de cada variação fica na grade de variações (opcional; pode lançar depois na seção Estoque).</p>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Estoque mínimo</span><input v-model="form.min_stock" type="number" min="0" step="1" class="input" /></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Estoque máximo</span><input v-model="form.max_stock" type="number" min="0" step="1" class="input" /></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Localização</span><input v-model="form.location" class="input" /></label>
              <label class="text-[13px]"><span class="mb-1 block font-semibold">Dias para preparação</span><input v-model.number="form.preparation_days" type="number" min="0" step="1" class="input" /></label>
            </div>
          </div>

          <div v-else class="grid gap-3 md:grid-cols-2">
            <label class="text-[13px]"><span class="mb-1 block font-semibold">Garantia</span><input v-model="form.warranty" class="input" placeholder="Ex.: 90 dias pelo vendedor" /></label>
            <label class="text-[13px]"><span class="mb-1 block font-semibold">Fornecedor</span><input v-model="form.supplier" class="input" /></label>
            <label class="text-[13px]"><span class="mb-1 block font-semibold">Registro Anvisa</span><input v-model="form.regulatory.anvisa" class="input" placeholder="só se houver" /></label>
          </div>
        </fieldset>
      </div>

      <!-- para conferir -->
      <aside class="space-y-3">
        <div class="card space-y-2 p-4" data-test="para-conferir">
          <p class="text-[14px] font-semibold text-ink">Para conferir</p>
          <ul v-if="form.ai_review.length" class="list-disc space-y-1 pl-4 text-[12px] text-ink-2">
            <li v-for="(r, i) in form.ai_review" :key="i">{{ r }}</li>
          </ul>
          <p v-else class="text-[12px] text-ink-3">{{ form.ai_generated_at ? 'Nada pendente apontado pela IA.' : 'Aparece aqui depois do rascunho da IA: o que foi omitido por falta de evidência, divergências e o que você precisa confirmar.' }}</p>
        </div>
        <div v-if="Object.keys(kept).length" class="card space-y-2 p-4" data-test="sugestoes-guardadas">
          <p class="text-[14px] font-semibold text-ink">Sugestões da IA não aplicadas</p>
          <p class="text-[12px] text-ink-3">Estes campos já tinham valor seu; a IA sugeriu outro.</p>
          <div v-for="(value, field) in kept" :key="field" class="rounded border border-line p-2 text-[12px]">
            <p class="font-semibold text-ink">{{ KEPT_LABELS[field] ?? field }}</p>
            <p class="line-clamp-3 text-ink-2">{{ Array.isArray(value) ? value.map((x) => typeof x === 'string' ? x : `${(x as { name: string }).name}: ${(x as { value: string }).value}`).join(' · ') : value }}</p>
            <button v-if="canEdit" type="button" class="btn-link p-0 text-[12px]" @click="useKept(String(field))">usar esta</button>
          </div>
        </div>
        <div v-if="canEdit" class="card p-4">
          <button type="button" class="btn-link text-[12px] text-danger" data-test="produto-excluir" @click="destroy">{{ confirmDelete ? 'Clique de novo para excluir este rascunho' : 'Excluir este rascunho' }}</button>
        </div>
      </aside>
    </section>

    <!-- 4. fotos do anúncio (29/11/2026) -->
    <CatalogProductPhotos :product="form" :can-edit="canEdit" :step="showGrid ? 5 : 4" :missing-photos="missingPhotos" @update="onPhotos" @plan="onImagesPlan" @show-photos="goToPhotos" />
    </template>
  </div>
</template>
