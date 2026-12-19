<script setup lang="ts">
import AiBrands from '../../../components/ui/AiBrands.vue'
import { ArrowLeftIcon, ArrowTopRightOnSquareIcon, CheckCircleIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, PlusIcon, TrashIcon, XCircleIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, reactive, ref, watch, watchEffect } from 'vue'
import ChannelPicker from '../../../components/produtos/anunciar/ChannelPicker.vue'
import ListingsCard from '../../../components/produtos/anunciar/ListingsCard.vue'
import QuantityStep from '../../../components/produtos/anunciar/QuantityStep.vue'
import PhotosCard from '../../../components/produtos/anunciar/PhotosCard.vue'
import PublishConfirmDialog from '../../../components/produtos/anunciar/PublishConfirmDialog.vue'
import { useToast } from '../../../composables/useToast'
import { usePageHeader } from '../../../composables/usePageHeader'
import { apiErrorMessage } from '../../../lib/apiErrors'
import { brl, dateTimeShort } from '../../../lib/format'
import {
  ML_YELLOW, SECTION_LABELS, forgetQuantityAnswers, markQuantityAnswered, publicationClient, quantityAnswered, titleMax,
  type GroupEntry, type Listing, type ListingResult, type PhotoOrderReport, type Publication, type PublicationContext, type PublicationData, type PublishAllReport, type SheetPreview, type ValidationResult
} from '../../../lib/catalogPublications'
import { useSessionStore } from '../../../stores/session'

/**
 * `/produtos/anunciar/:id?canal=mercado_livre` — "Anunciar / Publicar" um produto do Lunna (30/11/2026).
 * 1. canal de venda (só os conectados; hoje o Mercado Livre); 2. anúncios (quantidade, tabela, títulos, planilha);
 * 1b. quantos anúncios (só depois o card Anúncios abre); 3. fotos (ordem e as tiradas desta publicação), descrição,
 * ficha técnica, embalagem e envio, garantia e regulatório e critérios de promoção (os mesmos da seção Promoções);
 * 4. conferência; 5. Publicar (confirmação; um anúncio por vez, com a situação de cada um).
 * O rascunho é salvo sozinho; nada vai ao Mercado Livre antes do clique em Publicar com confirmação.
 */
const route = useRoute()
const router = useRouter()
const header = usePageHeader()
const session = useSessionStore()
const toast = useToast()
const { $api } = useNuxtApp()
const client = publicationClient($api as never)

const productId = computed(() => String(route.params.id))
const channel = computed(() => (typeof route.query.canal === 'string' ? route.query.canal : ''))
const canEdit = computed(() => session.isAdmin)

const ctx = ref<PublicationContext | null>(null)
const pub = ref<Publication | null>(null)
const form = reactive<PublicationData>({} as PublicationData)
const loading = ref(false)
/** "Quantos anúncios?" respondido nesta visita (o card Anúncios só abre depois) */
const qtyAnswered = ref(false)
const saving = ref(false)
const savedAt = ref<string | null>(null)
const dirty = ref(false)
const suggesting = ref(false)
const downloading = ref(false)
const uploading = ref(false)
const preview = ref<SheetPreview | null>(null)
const validating = ref(false)
const validation = ref<ValidationResult | null>(null)
const confirmOpen = ref(false)
const publishing = ref(false)
const catQuery = ref('')
const catResults = ref<{ id: string; name: string; domain_name?: string; path?: string | null; source?: 'produto' | 'mercado_livre' | 'vizinha' }[]>([])
const catLoading = ref(false)
let applying = false

// contas desta publicação (14/12/2026): um rascunho por conta; o que é comum vale para todas
const group = ref<GroupEntry[]>([])
function apply(payload: { publication: Publication | null; context: PublicationContext; group?: GroupEntry[] }) {
  ctx.value = payload.context
  pub.value = payload.publication
  if (payload.group) group.value = payload.group
  if (payload.publication) {
    applying = true
    Object.assign(form, structuredClone(payload.publication.data))
    form.package.final ??= {}
    queueMicrotask(() => { applying = false })
    dirty.value = false
  }
}

async function load() {
  loading.value = true
  try {
    const pubId = Number(route.query.pub)
    apply(pubId ? await client.get(pubId) : await client.forProduct(productId.value, channel.value || 'mercado_livre'))
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível abrir a publicação.'))
  } finally {
    loading.value = false
  }
}

watchEffect(() => {
  if (channel.value) void load()
  else if (!ctx.value) void loadChannels()
})

async function loadChannels() {
  try {
    const p = await client.peek(productId.value)
    ctx.value = p.context
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Produto não encontrado.'))
  }
}

function chooseChannel(key: string) {
  forgetQuantityAnswers() // escolher o canal sempre passa pela pergunta da quantidade
  void router.replace({ query: { ...route.query, canal: key } })
}

// ----- salvar (sozinho, 1,2 s depois da última mudança)
const editable = computed(() => canEdit.value && !!pub.value && ['rascunho', 'erro', 'parcial'].includes(pub.value.status))
let timer: ReturnType<typeof setTimeout> | null = null
watch(form, () => {
  if (applying || !pub.value) return
  dirty.value = true
  validation.value = null // a conferência do ML vale para o que foi conferido
  if (!editable.value) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void save(), 1200)
}, { deep: true })
onBeforeUnmount(() => { if (timer) clearTimeout(timer); stopPolling() })

async function save(): Promise<boolean> {
  if (!pub.value || !editable.value) return true
  if (timer) { clearTimeout(timer); timer = null }
  saving.value = true
  try {
    const { category: _c, ...data } = form
    const res = await client.save(pub.value.id, data)
    pub.value = res.publication
    ctx.value = res.context
    dirty.value = false
    savedAt.value = new Date().toISOString()
    return true
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível salvar o rascunho.'))
    return false
  } finally {
    saving.value = false
  }
}

// ----- categoria
const CATEGORY_SOURCE = { produto: 'Do cadastro do produto', mercado_livre: 'Sugerida pelo Mercado Livre', vizinha: 'Outra do mesmo grupo' } as const
async function searchCategories() {
  if (!pub.value) return
  catLoading.value = true
  try {
    catResults.value = (await client.categories(pub.value.id, catQuery.value || form.listings[0]?.title || ctx.value?.product.name || '')).categories
    if (!catResults.value.length) toast.error('O Mercado Livre não sugeriu categorias para esse texto.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível buscar categorias.'))
  } finally {
    catLoading.value = false
  }
}
async function chooseCategory(id: string) {
  if (!pub.value || !(await save())) return
  catLoading.value = true
  try {
    apply(await client.setCategory(pub.value.id, id))
    catResults.value = []
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível usar essa categoria.'))
  } finally {
    catLoading.value = false
  }
}
const maxTitle = computed(() => titleMax(form.category))
const attrs = computed(() => form.category?.attributes ?? [])
const AUTO = ['BRAND', 'MODEL', 'GTIN', 'SELLER_SKU', 'ITEM_CONDITION', 'SELLER_PACKAGE_HEIGHT', 'SELLER_PACKAGE_WIDTH', 'SELLER_PACKAGE_LENGTH', 'SELLER_PACKAGE_WEIGHT', 'EMPTY_GTIN_REASON']
const autoFilled = computed(() => new Set([
  ...(ctx.value?.product.brand ? ['BRAND'] : []), ...(ctx.value?.product.model ? ['MODEL'] : []),
  'GTIN', 'SELLER_SKU', 'ITEM_CONDITION', 'SELLER_PACKAGE_HEIGHT', 'SELLER_PACKAGE_WIDTH', 'SELLER_PACKAGE_LENGTH', 'SELLER_PACKAGE_WEIGHT',
  ...Object.values(form.variation_attributes ?? {})
]))
// ----- ficha técnica do ML: preenchida pela IA ao escolher a categoria (só com dados do produto); o usuário confere
// marca e modelo vão sozinhos quando o produto tem; sem eles, aparecem aqui para preencher
const SKIP = computed(() => [...AUTO, 'AGID', 'APGID', 'LINE'].filter((id) => !(id === 'BRAND' && !ctx.value?.product.brand) && !(id === 'MODEL' && !ctx.value?.product.model)))
/** todos os campos que o ML aceita na categoria (obrigatórios e mais relevantes primeiro), menos os que o Lunna manda sozinho */
const specFields = computed(() => attrs.value
  .filter((a) => !SKIP.value.includes(a.id) && a.value_type !== 'picture_id' && !a.id.includes('ANVISA') && !a.id.includes('CONAMA') && !Object.values(form.variation_attributes ?? {}).includes(a.id))
  .sort((a, b) => Number(b.required) - Number(a.required) || (Number(a.relevance) || 9) - (Number(b.relevance) || 9) || Number(a.hidden) - Number(b.hidden)))
const showEmpty = ref(false)
const isFilled = (id: string) => !!form.ml_attributes?.[id] || Object.values(form.ml_variation_attributes ?? {}).some((v) => v?.[id])
const visibleSpecs = computed(() => specFields.value.filter((a) => showEmpty.value || a.required || isFilled(a.id)))
const emptyCount = computed(() => specFields.value.filter((a) => !isFilled(a.id)).length)
const ORIGIN: Record<string, string> = { ficha: 'ficha técnica', descricao: 'descrição', variacao: 'variação', nome: 'nome', erp: 'ERP', medidas: 'medidas' }
function sourceLabel(v?: { source?: string; origin?: string } | null) {
  if (!v || v.source === 'usuario' || !v.source) return ''
  return v.source === 'ficha' ? 'da ficha técnica' : `IA · ${ORIGIN[v.origin ?? ''] ?? 'dados do produto'}`
}
function setAttr(id: string, value: string, valueId?: string) {
  const next = { ...(form.ml_attributes ?? {}) }
  if (!value && !valueId) delete next[id]
  else next[id] = { ...(valueId ? { value_id: valueId } : {}), ...(value ? { value_name: value } : {}), source: 'usuario' }
  form.ml_attributes = next
}
function setVarAttr(slot: string, id: string, value: string) {
  const all = { ...(form.ml_variation_attributes ?? {}) }
  const cur = { ...(all[slot] ?? {}) }
  if (!value) delete cur[id]
  else cur[id] = { value_name: value, source: 'usuario' }
  all[slot] = cur
  form.ml_variation_attributes = all
}
const filling = ref(false)
async function fillSpecs(force: boolean) {
  if (!pub.value || !form.category?.id) return
  if (!(await save())) return
  filling.value = true
  try {
    apply(await client.specFill(pub.value.id, force))
    const f = form.spec_fill
    if (force && f && !f.error) toast.success(`Ficha preenchida: ${f.filled} de ${f.total} campos. Confira os valores marcados "IA".`)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível preencher a ficha com a IA.'))
  } finally {
    filling.value = false
  }
}
// rascunho com categoria e ficha ainda não preenchida para ela (ex.: aberto antes desta função): preenche sozinho
watch(() => [pub.value?.id, form.category?.id, qtyAnswered.value] as const, ([id, cat, qty]) => {
  if (id && cat && qty && editable.value && form.spec_fill?.category_id !== cat && !filling.value) void fillSpecs(false)
})
const variationAttrOptions = computed(() => attrs.value.filter((a) => a.variation && !['GTIN', 'SELLER_SKU', 'EMPTY_GTIN_REASON', 'AGID', 'MPN'].includes(a.id)))
const needsAnvisa = computed(() => attrs.value.some((a) => a.id.includes('ANVISA')))
const needsConama = computed(() => attrs.value.some((a) => a.id.includes('CONAMA')))

// ----- títulos
async function suggestTitles(onlyEmpty: boolean) {
  if (!pub.value || !(await save())) return
  suggesting.value = true
  try {
    const res = await client.suggestTitles(pub.value.id, onlyEmpty)
    const keys = Object.keys(res.titles)
    if (!keys.length) { toast.success(onlyEmpty ? 'Todos os anúncios já têm título.' : 'Nenhum título novo.'); return }
    form.listings = form.listings.map((l) => (res.titles[l.key] ? { ...l, title: res.titles[l.key]! } : l))
    const missing = (onlyEmpty ? form.listings.filter((l) => !l.title.trim()).length : form.listings.length - keys.length)
    if (res.warnings?.length) toast.show('success', `${keys.length} ${keys.length === 1 ? 'título sugerido' : 'títulos sugeridos'}. ${res.warnings.join(' ')}`, 12000)
    else toast.success(`${keys.length} ${keys.length === 1 ? 'título sugerido' : 'títulos sugeridos'}${missing > 0 ? `; ${missing} sem sugestão dentro das regras, tente de novo` : ''}. Confira antes de publicar.`)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível sugerir títulos.'))
  } finally {
    suggesting.value = false
  }
}

// ----- planilha
async function downloadSheet(qty: number) {
  if (!pub.value || !(await save())) return
  downloading.value = true
  try {
    const blob = await client.sheet(pub.value.id, qty)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `planilha-anuncios-${ctx.value?.product.sku || ctx.value?.product.id}.xlsx`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível gerar a planilha.'))
  } finally {
    downloading.value = false
  }
}
function uploadSheet(file: File) {
  if (!pub.value) return
  if (!/\.xlsx$/i.test(file.name)) { toast.error('Envie o arquivo .xlsx (o modelo baixado no Lunna).'); return }
  const reader = new FileReader()
  uploading.value = true
  reader.onload = async () => {
    try {
      preview.value = await client.uploadSheet(pub.value!.id, String(reader.result))
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Não foi possível ler a planilha.'))
    } finally {
      uploading.value = false
    }
  }
  reader.readAsDataURL(file)
}
function applyPreview() {
  if (!preview.value) return
  form.listings = preview.value.listings.map((l) => ({ ...l, title: l.title ?? '', type: l.type ?? 'classico' })) as Listing[]
  // "SKU nesta conta" da planilha (15/12/2026)
  if (preview.value.skus && Object.keys(preview.value.skus).length) form.skus = { ...(form.skus ?? {}), ...preview.value.skus }
  preview.value = null
  toast.success('Tabela preenchida com a planilha.')
}

// ----- fotos: aplicar a ordem da 1ª variação nas outras (a IA casa as equivalentes)
const applyingOrder = ref(false)
const orderReport = ref<PhotoOrderReport[] | null>(null)
const customizedOthers = computed(() => {
  const first = ctx.value?.photos[0]?.key
  return Object.entries(form.photos ?? {}).some(([k, v]) => k !== first && (v.order?.length || v.off?.length))
})
async function applyOrder(e: { source: string; order: number[]; off: number[] }) {
  if (!pub.value) return
  applyingOrder.value = true
  try {
    const res = await client.photoOrder(pub.value.id, e.source, e.order, e.off)
    form.photos = res.photos
    await save()
    orderReport.value = res.report
    const unmatched = res.report.reduce((n, r) => n + r.unmatched, 0)
    toast.success(`Ordem aplicada em ${res.report.length} ${res.report.length === 1 ? 'variação' : 'variações'}${unmatched ? `; ${unmatched} ${unmatched === 1 ? 'foto sem equivalente foi' : 'fotos sem equivalente foram'} para o fim` : ''}. Confira as fotos.`)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível aplicar a ordem nas variações.'))
  } finally {
    applyingOrder.value = false
  }
}

// ----- ficha técnica
function addSheetRow() { form.technical_sheet = [...(form.technical_sheet ?? []), { name: '', value: '' }] }
function removeSheetRow(i: number) { form.technical_sheet = form.technical_sheet.filter((_, j) => j !== i) }

// ----- quantos anúncios (passo antes do card Anúncios)
// Sempre pergunta quantos anúncios ao entrar pelo canal (pedido do dono, 01/12/2026), em rascunho novo ou salvo e também
// pela URL com ?canal=. A resposta vale só para esta visita (aba): recarregar no meio da edição não pergunta de novo;
// entrar de novo pelo produto, pelo Criar Produto com IA ou pelo botão do canal pergunta.
watch(() => pub.value?.id, (id) => { qtyAnswered.value = !!id && quantityAnswered(id) }, { immediate: true })
function confirmQuantity(listings: Listing[]) {
  form.listings = listings
  form.quantity_set = true
  qtyAnswered.value = true
  if (pub.value) markQuantityAnswered(pub.value.id)
}
const showAll = computed(() => qtyAnswered.value || !editable.value)

// ----- promoção: as regras da seção Promoções
const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${String(n).replace('.', ',')}%`)

// ----- conferência e validação no ML
// resultado: as variações que faltaram e os avisos iguais numa linha só (19/12/2026)
function missingOf(key: string): string[] {
  const r = results.value[key]
  if (r?.status !== 'erro' || !Object.values(r.items ?? {}).some((it) => it.id)) return []
  return Object.entries(r.items ?? {}).filter(([, it]) => !it.id).map(([k]) => ctx.value?.slots.find((s) => s.key === k)?.name || k)
}
function warningsOf(key: string) {
  const count = new Map<string, number>()
  for (const it of Object.values(results.value[key]?.items ?? {})) if (it.warning) count.set(it.warning, (count.get(it.warning) ?? 0) + 1)
  return [...count].map(([text, n]) => ({ text, count: n }))
}
const checks = computed(() => pub.value?.checks ?? { ok: false, pending: [], warnings: [] })
const grouped = computed(() => {
  const g: Record<string, string[]> = {}
  for (const c of checks.value.pending) (g[c.section] ??= []).push(c.message)
  // o card de estoque fica na tela enquanto houver variação sem estoque (os campos não somem ao preencher)
  if (editable.value && noStock.value.length && !g.estoque) g.estoque = []
  return g
})
const SECTION_ANCHOR: Record<string, string> = { conta: 'sec-conta', categoria: 'sec-categoria', anuncios: 'sec-anuncios', descricao: 'sec-descricao', ficha: 'sec-ficha', embalagem: 'sec-embalagem', garantia: 'sec-garantia', regulatorio: 'sec-garantia', promocao: 'sec-promocao', fotos: 'sec-fotos', estoque: 'sec-anuncios' }
function goTo(section: string) { document.getElementById(SECTION_ANCHOR[section] ?? 'sec-anuncios')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }

async function validateOnMl() {
  if (!pub.value || !(await save())) return
  validating.value = true
  try {
    validation.value = await client.validate(pub.value.id)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível conferir no Mercado Livre.'))
  } finally {
    validating.value = false
  }
}

// ----- publicar
const account = computed(() => ctx.value?.channels[0]?.accounts.find((a) => a.id === form.account_id))
// o ML apontou problemas na última conferência: corrigir (qualquer mudança limpa a conferência) antes de publicar
const mlBlocked = computed(() => !!validation.value && !validation.value.ok)
// Estoque na própria tela (14/12/2026): anúncio sem estoque do Lunna ganha um campo aqui, sem sair e sem perder o que foi feito
const noStock = computed(() => (ctx.value?.slots ?? []).filter((sl) => !(Number(sl.stock) > 0)))
// variações sem estoque (16/12/2026): campo de estoque a publicar no card de pendências; a lista não some ao digitar
const stockPending = computed(() => noStock.value)
const stockFromErp = computed(() => noStock.value.some((sl) => sl.stock_source === 'erp'))
function setPublishStock(key: string, raw: string) {
  const n = Math.floor(Number(raw))
  const next = { ...(form.publish_stock ?? {}) }
  if (n > 0) next[key] = n
  else delete next[key]
  form.publish_stock = next
}
// "Aplicar estoque de 1 unidade em cada variação sem estoque e zerar após a publicação" (15/12/2026, pedido do dono)
async function setOneThenZero(on: boolean) {
  form.stock_one_then_zero = on
  await save()
}
const stockDraft = reactive<Record<string, string>>({})
const savingStock = ref(false)
async function saveStock() {
  if (!pub.value) return
  const stocks: Record<string, number> = {}
  for (const sl of noStock.value) {
    if (sl.stock_source === 'erp') continue
    const n = Number(String(stockDraft[sl.key] ?? '').replace(',', '.'))
    if (n > 0) stocks[sl.key] = n
  }
  if (!Object.keys(stocks).length) { toast.error('Informe uma quantidade maior que zero.'); return }
  savingStock.value = true
  try {
    const res = await client.setStock(pub.value.id, stocks)
    // só a conferência e o contexto: o rascunho do anúncio na tela (talvez ainda não salvo) não é trocado
    if (res.publication) pub.value = { ...pub.value, checks: res.publication.checks }
    ctx.value = res.context
    for (const k of Object.keys(stocks)) delete stockDraft[k]
    toast.success('Estoque salvo no produto.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível salvar o estoque.'))
  } finally {
    savingStock.value = false
  }
}
const canPublish = computed(() => editable.value && checks.value.ok && !mlBlocked.value && !dirty.value && !saving.value && !suggesting.value)
// ----- várias contas
const accountBusy = ref(false)
const groupReport = ref<PublishAllReport[] | null>(null)
const inGroup = (accountId: string) => group.value.find((g) => g.account_id === accountId)
async function switchTo(id: number) {
  if (pub.value?.id === id) return
  if (!(await save())) return
  apply(await client.get(id))
  void router.replace({ query: { ...route.query, pub: String(id) } })
}
async function toggleAccount(accountId: string, on: boolean) {
  if (!pub.value || accountBusy.value) return
  if (!(await save())) return
  accountBusy.value = true
  try {
    if (on) {
      const res = await client.addAccount(pub.value.id, accountId)
      apply(res)
      if (res.publication) void router.replace({ query: { ...route.query, pub: String(res.publication.id) } })
    } else {
      const entry = inGroup(accountId)
      if (!entry) return
      const res = await client.removeAccount(entry.id)
      if (entry.id === pub.value.id) {
        apply(res)
        if (res.publication) void router.replace({ query: { ...route.query, pub: String(res.publication.id) } })
      } else if (res.group) group.value = res.group
    }
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível mudar as contas.'))
  } finally {
    accountBusy.value = false
  }
}
async function publishAllAccounts() {
  if (!pub.value) return
  publishing.value = true
  try {
    const res = await client.publishAll(pub.value.id)
    groupReport.value = res.report
    confirmOpen.value = false
    apply(await client.get(pub.value.id))
    startGroupPolling()
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível publicar.'))
  } finally {
    publishing.value = false
  }
}
let groupPoll: ReturnType<typeof setInterval> | null = null
function startGroupPolling() {
  if (groupPoll) clearInterval(groupPoll)
  groupPoll = setInterval(async () => {
    if (!pub.value) return
    try {
      const res = await client.get(pub.value.id)
      apply(res)
      if (!(res.group ?? []).some((g) => g.status === 'publicando')) {
        if (groupPoll) { clearInterval(groupPoll); groupPoll = null }
      }
    } catch { /* tenta de novo */ }
  }, 3000)
}
onBeforeUnmount(() => { if (groupPoll) clearInterval(groupPoll) })

async function openConfirm() {
  if (!(await save())) return
  if (!checks.value.ok) { toast.error('Há pendências na conferência.'); goTo(checks.value.pending[0]?.section ?? 'anuncios'); return }
  confirmOpen.value = true
}
async function publish() {
  if (!pub.value) return
  publishing.value = true
  try {
    apply(await client.publish(pub.value.id))
    confirmOpen.value = false
    startPolling()
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível publicar.'))
  } finally {
    publishing.value = false
  }
}
let poll: ReturnType<typeof setInterval> | null = null
function startPolling() {
  stopPolling()
  poll = setInterval(async () => {
    if (!pub.value) return
    try {
      const res = await client.get(pub.value.id)
      apply(res)
      if (res.publication?.status !== 'publicando') {
        stopPolling()
        afterPublish(res.publication)
      }
    } catch { /* tenta de novo no próximo ciclo */ }
  }, 3000)
}
function stopPolling() { if (poll) { clearInterval(poll); poll = null } }

// Terminou de publicar (11/12/2026, pedido do dono): sai do Anunciar e abre a lista de Anúncios já filtrada pelo SKU do
// produto, com o aviso dos anúncios criados (códigos e links) e, se algum falhou, o caminho de volta só para eles.
function afterPublish(p: { status: string; results?: Record<string, unknown>; data?: { listings?: Listing[] } } | null | undefined) {
  if (!p || !['publicado', 'parcial'].includes(p.status)) return
  const res = (p.results ?? {}) as Record<string, ListingResult>
  const listings = form.listings.length ? form.listings : (p.data?.listings ?? [])
  const ids = listings.flatMap((l) => Object.values(res[l.key]?.items ?? {}).map((it) => it.id).filter(Boolean)) as string[]
  const failed = listings.filter((l) => res[l.key]?.status === 'erro').length
  const query: Record<string, string> = { publicados: ids.join(','), produto: String(route.params.id) }
  if (ctx.value?.product.sku) query.q = ctx.value.product.sku
  if (failed) query.falhas = String(failed)
  router.push({ path: '/anuncios', query })
}
watch(() => pub.value?.status, (s) => { if (s === 'publicando' && !poll) startPolling() })

const results = computed(() => (pub.value?.results ?? {}) as Record<string, ListingResult>)
const publishedView = computed(() => pub.value && pub.value.status !== 'rascunho')
async function newDraft() {
  try {
    apply(await client.newDraft(productId.value, channel.value))
    validation.value = null
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível abrir um novo rascunho.'))
  }
}
const backTo = computed(() => (ctx.value?.product.source === 'erp' && ctx.value.product.erp_id ? `/produtos/ficha/${ctx.value.product.erp_id}` : `/produtos/ia/${productId.value}`))
const statusLabel: Record<string, string> = { rascunho: 'Rascunho', publicando: 'Publicando…', publicado: 'Publicado', parcial: 'Publicado em parte', erro: 'Com erro' }

watchEffect(() => {
  header.state.title = 'Anunciar'
  header.state.subtitle = 'Produtos'
  header.state.sync = null
  header.state.generatedAt = null
  header.state.refreshing = false
  header.state.onRefresh = null
})
</script>

<template>
  <div class="page space-y-5" data-test="anunciar">
    <NuxtLink :to="backTo" class="btn-link inline-flex items-center gap-1 text-[13px]"><ArrowLeftIcon class="h-4 w-4" /> Voltar ao produto</NuxtLink>
    <header>
      <h1 class="page-title">Anunciar / Publicar</h1>
      <p class="page-subtitle">{{ ctx?.product.name ?? 'Produto' }}<span v-if="ctx?.product.sku" class="text-ink-3"> · SKU {{ ctx.product.sku }}</span></p>
    </header>

    <!-- 1. canal -->
    <ChannelPicker v-if="!channel && ctx" :channels="ctx.channels" @choose="chooseChannel" />

    <p v-else-if="loading && !pub" class="card p-10 text-center text-ink-3" role="status">Carregando…</p>
    <p v-else-if="channel && ctx && !pub" class="card p-6 text-center text-ink-3">Ainda não há publicação deste produto. Só administradores preparam anúncios.</p>

    <template v-else-if="pub && ctx">
      <!-- resultado da publicação em várias contas (14/12/2026): cada conta com o seu resultado -->
      <section v-if="groupReport" class="card space-y-2 p-4" data-test="anunciar-resultado-contas">
        <p class="text-[14px] font-semibold text-ink">Publicação em {{ group.length }} contas</p>
        <ul class="space-y-1 text-[13px]">
          <li v-for="g in group" :key="g.id" class="flex flex-wrap items-center gap-2">
            <span class="font-semibold">{{ g.nickname }}</span>
            <span :class="g.status === 'publicado' ? 'text-success' : g.status === 'publicando' ? 'text-ink-2' : g.status === 'erro' ? 'text-danger' : 'text-warning'">{{ statusLabel[g.status] ?? g.status }}</span>
            <span v-if="groupReport.find((r) => r.id === g.id)?.reason" class="text-[12px] text-ink-3">· {{ groupReport.find((r) => r.id === g.id)?.reason }}</span>
            <button v-if="g.id !== pub.id" type="button" class="btn-link text-[12px]" @click="switchTo(g.id)">ver</button>
          </li>
        </ul>
        <p class="text-[12px] text-ink-3">Uma conta que não publicou não desfaz as outras: abra a conta, corrija e publique de novo.</p>
      </section>

      <!-- Replicado de outra conta (14/12/2026): o que é desta conta -->
      <section v-if="form.replicated_from" class="card space-y-3 border-primary p-5" data-test="anunciar-replicado">
        <div>
          <h2 class="text-[16px] font-semibold text-ink">Dados desta conta</h2>
          <p class="text-[13px] text-ink-2">Rascunho replicado do anúncio <a :href="`https://produto.mercadolivre.com.br/MLB-${form.replicated_from.item_id.replace(/^MLB/, '')}`" target="_blank" rel="noopener" class="btn-link">{{ form.replicated_from.item_id }}</a> da conta {{ form.replicated_from.nickname }}: fotos, título, categoria, ficha técnica, descrição e garantia vieram de lá. Confira o que muda nesta conta antes de publicar.</p>
        </div>
        <div class="flex flex-wrap gap-3">
          <label v-for="sl in ctx.slots" :key="sl.key" class="flex flex-col gap-1 text-[12px] text-ink-2" :data-test="`anunciar-sku-${sl.key}`">
            SKU {{ sl.name ? `· ${sl.name}` : 'nesta conta' }}
            <input :value="form.skus?.[sl.key] ?? ''" type="text" class="input h-9 w-56 font-mono" :placeholder="sl.sku ?? 'SKU'" :disabled="!editable" @input="form.skus = { ...(form.skus ?? {}), [sl.key]: ($event.target as HTMLInputElement).value }" />
          </label>
        </div>
        <ul class="list-disc space-y-0.5 pl-5 text-[12px] text-ink-2">
          <li>EAN, preço e tipo de anúncio (Clássico/Premium): no quadro Anúncios, abaixo.</li>
          <li>Estoque: conforme o controle desta conta (ERP ou Lunna); sem estoque, informe na Conferência antes de publicar.</li>
          <li>Frete (Full, Flex, coleta) e promoção: nos quadros de Envio e Promoção.</li>
          <li>Título: use "Sugerir títulos" para um título diferente do da outra conta.</li>
        </ul>
        <p class="rounded-card border border-warning bg-warning-soft p-2 text-[12px] text-ink">O Mercado Livre tem regras para anúncios iguais do mesmo vendedor em contas diferentes: confira antes de publicar e, se puder, varie título e fotos.</p>
      </section>

      <!-- barra do canal -->
      <section id="sec-conta" class="card flex flex-wrap items-center gap-3 p-4" data-test="anunciar-barra">
        <span class="inline-flex h-9 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold" :style="{ backgroundColor: ML_YELLOW, color: '#2D3277' }">
          <img src="/logistica/ml-oval.png" alt="" class="h-6 w-auto" /> Mercado Livre
        </span>
        <div v-if="(ctx.channels[0]?.accounts.length ?? 0) > 1" class="flex flex-wrap items-center gap-2 text-[13px]" data-test="anunciar-contas">
          Publicar em
          <span v-for="a in ctx.channels[0]?.accounts" :key="a.id" class="inline-flex items-center gap-1 rounded-full border px-2 py-1"
            :class="inGroup(a.id)?.id === pub.id ? 'border-primary bg-primary-soft font-semibold text-primary' : inGroup(a.id) ? 'border-primary' : 'border-line text-ink-2'">
            <input type="checkbox" :checked="!!inGroup(a.id)" :disabled="!editable || accountBusy || (!!inGroup(a.id) && group.length <= 1)" :aria-label="`Publicar na conta ${a.nickname}`" :data-test="`anunciar-conta-${a.id}`" @change="toggleAccount(a.id, ($event.target as HTMLInputElement).checked)" />
            <button type="button" class="px-0.5" :disabled="!inGroup(a.id)" :title="inGroup(a.id) ? 'Ver os dados desta conta' : 'Marque para publicar também nesta conta'" @click="inGroup(a.id) && switchTo(inGroup(a.id)!.id)">{{ a.nickname }}<template v-if="inGroup(a.id) && inGroup(a.id)!.status !== 'rascunho'"> · {{ statusLabel[inGroup(a.id)!.status] }}</template></button>
          </span>
          <span v-if="group.length > 1" class="text-[12px] text-ink-3">Editando: {{ account?.nickname }} · o que é comum vale para todas; título, preço, tipo, EAN, SKU, frete e promoção são de cada conta</span>
        </div>
        <span v-else-if="account" class="text-[13px] text-ink-2">Conta {{ account.nickname }}</span>
        <span class="rounded-full border border-line px-2 py-0.5 text-[12px] text-ink-2" data-test="anunciar-status">{{ statusLabel[pub.status] }}</span>
        <span class="ml-auto text-[12px] text-ink-3" data-test="anunciar-salvo">
          <template v-if="saving">Salvando…</template>
          <template v-else-if="dirty && editable">Alterações por salvar</template>
          <template v-else-if="savedAt">Rascunho salvo às {{ dateTimeShort(savedAt).split(' ').pop() }}</template>
          <template v-else>Rascunho salvo</template>
        </span>
        <button v-if="editable && showAll" type="button" class="btn-secondary h-9" :disabled="validating || suggesting" data-test="anunciar-validar" @click="validateOnMl">{{ validating ? 'Conferindo…' : 'Conferir no Mercado Livre' }}</button>
        <button v-if="editable && showAll" type="button" class="btn-primary h-9" :disabled="!canPublish" :title="checks.ok ? '' : 'Resolva as pendências da conferência'" data-test="anunciar-publicar-topo" @click="openConfirm">{{ group.length > 1 ? `Publicar em ${group.length} contas` : 'Publicar' }}</button>
      </section>

      <!-- andamento / resultado da publicação -->
      <section v-if="publishedView" class="card space-y-3 p-5" data-test="anunciar-resultado">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-[16px] font-semibold text-ink">Publicação no Mercado Livre</h2>
          <span class="text-[13px] text-ink-3">{{ statusLabel[pub.status] }}<template v-if="pub.published_at"> · {{ dateTimeShort(pub.published_at) }}</template></span>
          <button v-if="pub.status === 'publicado'" type="button" class="btn-secondary ml-auto h-9" data-test="anunciar-novo" @click="newDraft">Anunciar de novo (novo rascunho)</button>
        </div>
        <p v-if="typeof pub.results._error === 'string'" class="text-[13px] text-danger">{{ pub.results._error }}</p>
        <ul class="divide-y divide-line">
          <li v-for="(l, i) in pub.data.listings" :key="l.key" class="flex flex-wrap items-start gap-3 py-2" :data-test="`resultado-${i + 1}`">
            <span class="mt-0.5">
              <CheckCircleIcon v-if="results[l.key]?.status === 'publicado'" class="h-5 w-5 text-success" aria-label="Publicado" />
              <XCircleIcon v-else-if="results[l.key]?.status === 'erro'" class="h-5 w-5 text-danger" aria-label="Erro" />
              <span v-else class="inline-block h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-label="Publicando" />
            </span>
            <div class="min-w-0 flex-1">
              <p class="text-[14px] font-semibold text-ink">{{ i + 1 }}. {{ l.title }}</p>
              <p v-if="results[l.key]?.status === 'erro'" class="text-[13px] text-danger">{{ results[l.key]?.error }}</p>
              <p v-else-if="!results[l.key]?.status || results[l.key]?.status === 'publicando'" class="text-[13px] text-ink-3">{{ pub.status === 'publicando' ? 'Publicando…' : 'Aguardando' }}</p>
              <div class="mt-1 flex flex-wrap gap-2">
                <a v-for="(it, k) in results[l.key]?.items ?? {}" v-show="it.id" :key="k" :href="it.permalink" target="_blank" rel="noopener" class="inline-flex items-center gap-1 rounded border border-line px-2 py-0.5 text-[12px] text-ink-2 hover:border-primary">
                  {{ it.id }}<template v-if="ctx.slots.find((s) => s.key === k)?.name"> · {{ ctx.slots.find((s) => s.key === k)?.name }}</template>
                  <ArrowTopRightOnSquareIcon class="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>
              <p v-if="missingOf(l.key).length" class="mt-1 text-[13px] text-ink" data-test="resultado-faltam"><strong>Faltam {{ missingOf(l.key).length }}:</strong> {{ missingOf(l.key).join(', ') }}</p>
              <p v-if="results[l.key]?.note" class="text-[12px] text-ink-2" data-test="resultado-nota">{{ results[l.key]?.note }}</p>
              <p v-for="w in warningsOf(l.key)" :key="w.text" class="text-[12px] text-warning" data-test="resultado-aviso">{{ w.text }}<template v-if="w.count > 1"> ({{ w.count }} variações)</template></p>
            </div>
          </li>
        </ul>
        <p v-if="['publicado', 'parcial'].includes(pub.status)" class="text-[13px] text-ink-2" data-test="anunciar-promocao-resultado">
          Promoção: os anúncios publicados seguem as regras da seção Promoções
          ({{ pub.data.promotion.no_automation ? 'marcados como "Não automatizar"' : pub.data.promotion.mode === 'price' ? 'por valor' : 'por margem' }}); aparecem lá depois da próxima sincronização.
        </p>
        <p v-if="pub.status === 'erro' || pub.status === 'parcial'" class="text-[13px] text-ink-2">Clique em Publicar de novo para criar só o que faltou; o que já foi publicado não é criado outra vez. Se o Mercado Livre apontou algum campo acima, corrija antes.</p>
      </section>

      <!-- quantos anúncios: passo próprio; o card Anúncios só abre depois -->
      <QuantityStep v-if="!showAll" :listings="form.listings" :slots="ctx.slots" :max="ctx.max_listings" :title-pool="ctx.title_pool ?? []" @confirm="confirmQuantity" />

      <template v-if="showAll">
      <!-- categoria -->
      <section id="sec-categoria" class="card space-y-3 p-5" data-test="anunciar-categoria">
        <div>
          <h2 class="text-[16px] font-semibold text-ink">Categoria do Mercado Livre</h2>
          <p class="text-[12px] text-ink-3">Define o limite do título e os campos obrigatórios da ficha. O Mercado Livre sugere pela descrição do produto.</p>
        </div>
        <p v-if="form.category?.id" class="text-[14px] text-ink" data-test="categoria-atual"><strong>{{ form.category.path || form.category.name }}</strong> <span class="text-ink-3">({{ form.category.id }} · título até {{ maxTitle }} caracteres)</span></p>
        <div v-if="editable" class="flex flex-wrap items-center gap-2">
          <input v-model="catQuery" class="input h-9 max-w-xl flex-1" :placeholder="form.listings[0]?.title || 'Ex.: secador de cabelo'" aria-label="Texto para sugerir a categoria" data-test="categoria-busca" @keydown.enter.prevent="searchCategories" />
          <button type="button" class="btn-secondary h-9 gap-1" :disabled="catLoading" data-test="categoria-sugerir" @click="searchCategories"><MagnifyingGlassIcon class="h-4 w-4" aria-hidden="true" /> {{ catLoading ? 'Buscando…' : form.category?.id ? 'Trocar categoria' : 'Sugerir categorias' }}</button>
        </div>
        <div v-if="catResults.length" class="flex flex-wrap gap-2" data-test="categoria-opcoes">
          <button v-for="c in catResults" :key="c.id" type="button" class="rounded-card border border-line px-3 py-2 text-left text-[13px] hover:border-primary" @click="chooseCategory(c.id)">
            <span class="block font-semibold text-ink">{{ c.path || c.name }}</span><span class="text-[12px] text-ink-3">{{ CATEGORY_SOURCE[c.source ?? 'mercado_livre'] }} · {{ c.id }}</span>
          </button>
        </div>
      </section>

      <ListingsCard
        :listings="form.listings"
        :slots="ctx.slots"
        :max="maxTitle"
        :max-listings="ctx.max_listings"
        :can-edit="editable"
        :suggesting="suggesting"
        :downloading="downloading"
        :uploading="uploading"
        :preview="preview"
        @update:listings="form.listings = $event"
        @suggest="suggestTitles"
        @download="downloadSheet"
        @upload="uploadSheet"
        @apply-preview="applyPreview"
        @close-preview="preview = null"
      />

      <PhotosCard :groups="ctx.photos" :max="ctx.max_pictures" :can-edit="editable" :applying="applyingOrder" :report="orderReport" :customized-others="customizedOthers" @change="form.photos = $event" @apply="applyOrder" />

      <!-- descrição -->
      <section id="sec-descricao" class="card space-y-2 p-5" data-test="anunciar-descricao">
        <div class="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 class="text-[16px] font-semibold text-ink">Descrição</h2>
            <p class="text-[12px] text-ink-3">A do produto, para mudar só nesta publicação se quiser. Texto simples: sem links, telefone, e-mail ou emojis.</p>
          </div>
          <span class="text-[12px] text-ink-3">{{ (form.description ?? '').length.toLocaleString('pt-BR') }} caracteres</span>
        </div>
        <textarea v-model="form.description" rows="12" class="input h-auto py-2 font-mono text-[13px]" :disabled="!editable" aria-label="Descrição do anúncio" data-test="anunciar-descricao-texto" />
      </section>

      <!-- ficha técnica -->
      <section id="sec-ficha" class="card space-y-4 p-5" data-test="anunciar-ficha">
        <div>
          <h2 class="text-[16px] font-semibold text-ink">Ficha técnica</h2>
          <p class="text-[12px] text-ink-3">A do produto. Marca ({{ ctx.product.brand || '—' }}), modelo ({{ ctx.product.model || '—' }}), EAN, SKU, condição e embalagem vão sozinhos; os itens abaixo com o mesmo nome de um campo da categoria também.</p>
        </div>
        <div class="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
          <div v-for="(row, i) in form.technical_sheet" :key="i" class="flex items-center gap-2">
            <input v-model="row.name" class="input h-9 w-2/5" :disabled="!editable" placeholder="Característica" :aria-label="`Característica ${i + 1}`" />
            <input v-model="row.value" class="input h-9 flex-1" :disabled="!editable" placeholder="Valor" :aria-label="`Valor ${i + 1}`" />
            <button v-if="editable" type="button" class="rounded p-1 text-ink-3 hover:text-danger" :aria-label="`Tirar ${row.name}`" @click="removeSheetRow(i)"><TrashIcon class="h-4 w-4" /></button>
          </div>
        </div>
        <button v-if="editable" type="button" class="btn-link inline-flex items-center gap-1 text-[13px]" @click="addSheetRow"><PlusIcon class="h-4 w-4" /> Acrescentar característica</button>

        <div v-if="form.category?.id" class="space-y-3 rounded-card border border-line p-3" data-test="anunciar-campos-ml">
          <p class="text-[13px] font-semibold text-ink">Campos do Mercado Livre nesta categoria</p>
          <div v-if="ctx.product.variation_axes.length && ctx.slots.length > 1" class="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            <label v-for="axis in ctx.product.variation_axes" :key="axis" class="text-[13px]">
              <span class="mb-1 block text-ink-2">Variação "{{ axis }}" corresponde ao campo</span>
              <select v-model="form.variation_attributes[axis]" class="input h-9" :disabled="!editable" :data-test="`eixo-ml-${axis}`">
                <option value="">— campo próprio "{{ axis }}" —</option>
                <option v-for="a in variationAttrOptions" :key="a.id" :value="a.id">{{ a.name }}</option>
              </select>
            </label>
          </div>
          <div class="flex flex-wrap items-center gap-2 rounded-card bg-surface-2 px-3 py-2" data-test="ficha-resumo">
            <p v-if="filling" class="text-[13px] text-ink-2" role="status">A IA está preenchendo a ficha com os dados do produto…</p>
            <p v-else-if="form.spec_fill?.error" class="text-[13px] text-danger">{{ form.spec_fill.error }}</p>
            <p v-else-if="form.spec_fill?.category_id === form.category.id" class="text-[13px] text-ink-2">
              <strong class="text-ink">{{ form.spec_fill.filled }} de {{ form.spec_fill.total }}</strong> campos preenchidos com os dados do produto ·
              {{ form.spec_fill.empty }} vazios por falta de dado
              <template v-if="form.spec_fill.missing_required?.length"> · <span class="text-danger">obrigatórios sem dado: {{ form.spec_fill.missing_required.join(', ') }}</span></template>
            </p>
            <p v-else class="text-[13px] text-ink-3">A ficha ainda não foi preenchida pela IA para esta categoria.</p>
            <button v-if="editable" type="button" class="btn-secondary ml-auto h-9" :disabled="filling" data-test="ficha-preencher-ia" @click="fillSpecs(true)">{{ filling ? 'Preenchendo…' : 'Preencher ficha com IA' }}</button>
            <AiBrands v-if="editable" use="text" />
          </div>
          <p class="text-[12px] text-ink-3">A IA usa só o que está no produto (ficha, descrição, nome, variações, medidas): o que não estiver lá fica vazio. O que você digitar aqui não é trocado pela IA.</p>
          <div class="grid gap-x-3 gap-y-2 md:grid-cols-2 xl:grid-cols-3">
            <label v-for="a in visibleSpecs" :key="a.id" class="text-[13px]" :data-test="`campo-ml-${a.id}`">
              <span class="mb-1 flex items-center gap-1 text-ink-2">
                <span class="truncate">{{ a.name }}<span v-if="a.required" class="text-danger"> *</span></span>
                <span v-if="sourceLabel(form.ml_attributes[a.id])" class="ml-auto shrink-0 rounded bg-primary-soft px-1.5 text-[10px] font-semibold text-primary" :data-test="`campo-ml-origem-${a.id}`">{{ sourceLabel(form.ml_attributes[a.id]) }}</span>
              </span>
              <select v-if="a.values.length && !a.multivalued && a.value_type !== 'number_unit'" :value="form.ml_attributes[a.id]?.value_id ?? ''" class="input h-9" :disabled="!editable"
                      @change="setAttr(a.id, ($event.target as HTMLSelectElement).value === '-1' ? '' : ($event.target as HTMLSelectElement).selectedOptions[0]?.text ?? '', ($event.target as HTMLSelectElement).value)">
                <option value="">—</option>
                <option v-for="v in a.values" :key="v.id" :value="v.id">{{ v.name }}</option>
                <option value="-1">Não se aplica</option>
              </select>
              <input v-else :value="form.ml_attributes[a.id]?.value_id === '-1' ? 'Não se aplica' : form.ml_attributes[a.id]?.value_name ?? ''" class="input h-9" :disabled="!editable"
                     :placeholder="a.units?.length ? `ex.: 10 ${a.units[0]}` : a.multivalued ? 'valores separados por vírgula' : (a.hint ?? '')" @change="setAttr(a.id, ($event.target as HTMLInputElement).value)" />
            </label>
          </div>
          <button v-if="emptyCount" type="button" class="btn-link text-[13px]" data-test="ficha-mostrar-vazios" @click="showEmpty = !showEmpty">
            {{ showEmpty ? 'Esconder os campos vazios' : `Mostrar os campos vazios (${emptyCount})` }}
          </button>
          <div v-if="ctx.slots.length > 1 && Object.keys(form.ml_variation_attributes ?? {}).length" class="space-y-2 border-t border-line pt-2" data-test="ficha-por-variacao">
            <p class="text-[13px] font-semibold text-ink">Por variação</p>
            <div v-for="s in ctx.slots" :key="s.key" class="flex flex-wrap items-center gap-2 text-[13px]">
              <span class="w-32 shrink-0 font-semibold text-ink-2">{{ s.name }}</span>
              <label v-for="(v, id) in form.ml_variation_attributes?.[s.key] ?? {}" :key="id" class="flex items-center gap-1">
                <span class="text-ink-3">{{ attrs.find((a) => a.id === id)?.name ?? id }}</span>
                <input :value="v.value_name ?? ''" class="input h-8 w-36" :disabled="!editable" @change="setVarAttr(s.key, String(id), ($event.target as HTMLInputElement).value)" />
              </label>
            </div>
          </div>
        </div>
        <p v-else class="text-[12px] text-ink-3">Escolha a categoria para ver os campos obrigatórios do Mercado Livre.</p>
      </section>

      <!-- embalagem e envio -->
      <section id="sec-embalagem" class="card space-y-4 p-5" data-test="anunciar-embalagem">
        <div>
          <h2 class="text-[16px] font-semibold text-ink">Embalagem e envio</h2>
          <p class="text-[12px] text-ink-3">Medidas da embalagem do produto em centímetros inteiros e peso em kg (vão para o cálculo do frete).</p>
        </div>
        <div class="grid grid-cols-2 gap-3 md:grid-cols-4">
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Largura (cm)</span><input v-model.number="form.package.width" type="number" min="1" step="1" class="input h-9" :disabled="!editable" data-test="emb-largura" /></label>
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Altura (cm)</span><input v-model.number="form.package.height" type="number" min="1" step="1" class="input h-9" :disabled="!editable" data-test="emb-altura" /></label>
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Comprimento (cm)</span><input v-model.number="form.package.length" type="number" min="1" step="1" class="input h-9" :disabled="!editable" data-test="emb-comprimento" /></label>
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Peso (kg)</span><input v-model.number="form.package.weight" type="number" min="0" step="0.001" class="input h-9" :disabled="!editable" data-test="emb-peso" /></label>
        </div>
        <label class="flex items-center gap-2 text-[13px] text-ink">
          <input v-model="form.package.extra" type="checkbox" :disabled="!editable" data-test="emb-extra" />
          Vou usar caixa ou proteção extra (as medidas finais do pacote é que vão para o frete)
        </label>
        <div v-if="form.package.extra" class="grid grid-cols-2 gap-3 rounded-card border border-primary bg-primary-soft p-3 md:grid-cols-4" data-test="emb-final">
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Largura final (cm) *</span><input v-model.number="form.package.final.width" type="number" min="1" step="1" class="input h-9" :disabled="!editable" /></label>
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Altura final (cm) *</span><input v-model.number="form.package.final.height" type="number" min="1" step="1" class="input h-9" :disabled="!editable" /></label>
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Comprimento final (cm) *</span><input v-model.number="form.package.final.length" type="number" min="1" step="1" class="input h-9" :disabled="!editable" /></label>
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Peso final (kg) *</span><input v-model.number="form.package.final.weight" type="number" min="0" step="0.001" class="input h-9" :disabled="!editable" /></label>
        </div>
        <fieldset class="space-y-2">
          <legend class="text-[13px] font-semibold text-ink">Forma de entrega</legend>
          <label class="flex items-start gap-2 text-[13px] text-ink">
            <input v-model="form.shipping.free" type="checkbox" class="mt-0.5" :disabled="!editable" data-test="envio-gratis" />
            <span>Frete grátis <span class="block text-[12px] text-ink-3">No Mercado Livre o frete grátis é obrigatório a partir de R$ 79; abaixo disso, quem paga é o comprador se desmarcado.</span></span>
          </label>
          <label class="flex items-start gap-2 text-[13px]" :class="ctx.flex_available === false ? 'text-ink-3' : 'text-ink'">
            <input type="checkbox" class="mt-0.5" :checked="form.shipping.flex && ctx.flex_available !== false" :disabled="!editable || ctx.flex_available === false" data-test="envio-flex" @change="form.shipping.flex = ($event.target as HTMLInputElement).checked" />
            <span>Mercado Envios Flex <span class="block text-[12px] text-ink-3">{{ ctx.flex_available === false ? 'Sua conta não tem o Envios Flex ativo no Mercado Livre.' : ctx.flex_available ? 'Sua conta tem o Flex ativo.' : 'Ativado no anúncio se a conta tiver o Flex.' }}</span></span>
          </label>
          <label class="flex items-start gap-2 text-[13px] text-ink">
            <input v-model="form.shipping.pickup" type="checkbox" class="mt-0.5" :disabled="!editable" data-test="envio-retirada" />
            <span>Retirada no local <span class="block text-[12px] text-ink-3">Conforme o Mercado Livre permitir para a conta.</span></span>
          </label>
        </fieldset>
      </section>

      <!-- garantia e regulatório -->
      <section id="sec-garantia" class="card space-y-4 p-5" data-test="anunciar-garantia">
        <h2 class="text-[16px] font-semibold text-ink">Garantia e regulatório</h2>
        <div class="flex flex-wrap items-end gap-4">
          <fieldset class="flex flex-wrap gap-3 text-[13px]">
            <legend class="mb-1 text-ink-2">Garantia</legend>
            <label v-for="(label, key) in { vendedor: 'Do vendedor', fabrica: 'De fábrica', sem: 'Sem garantia' }" :key="key" class="flex items-center gap-1">
              <input v-model="form.warranty.type" type="radio" :value="key" :disabled="!editable" :data-test="`garantia-${key}`" /> {{ label }}
            </label>
          </fieldset>
          <label v-if="form.warranty.type !== 'sem'" class="text-[13px]"><span class="mb-1 block text-ink-2">Prazo</span><input v-model.number="form.warranty.time" type="number" min="1" class="input h-9 w-24" :disabled="!editable" data-test="garantia-prazo" /></label>
          <label v-if="form.warranty.type !== 'sem'" class="text-[13px]"><span class="mb-1 block text-ink-2">Unidade</span>
            <select v-model="form.warranty.unit" class="input h-9 w-28" :disabled="!editable"><option value="dias">dias</option><option value="meses">meses</option><option value="anos">anos</option></select>
          </label>
        </div>
        <div class="grid gap-3 md:grid-cols-2">
          <div class="text-[13px]">
            <span class="mb-1 block text-ink-2">Anvisa (registro ou notificação)<span v-if="needsAnvisa" class="text-danger"> * pedido pela categoria</span></span>
            <div class="flex items-center gap-3">
              <input v-model="form.regulatory.anvisa" class="input h-9 flex-1" :disabled="!editable || form.regulatory.anvisa_na" data-test="reg-anvisa" />
              <label class="flex items-center gap-1 whitespace-nowrap"><input v-model="form.regulatory.anvisa_na" type="checkbox" :disabled="!editable" /> Não se aplica</label>
            </div>
          </div>
          <div class="text-[13px]">
            <span class="mb-1 block text-ink-2">Conama<span v-if="needsConama" class="text-danger"> * pedido pela categoria</span></span>
            <div class="flex items-center gap-3">
              <input v-model="form.regulatory.conama" class="input h-9 flex-1" :disabled="!editable || form.regulatory.conama_na" data-test="reg-conama" />
              <label class="flex items-center gap-1 whitespace-nowrap"><input v-model="form.regulatory.conama_na" type="checkbox" :disabled="!editable" /> Não se aplica</label>
            </div>
          </div>
        </div>
      </section>

      <!-- promoção: as mesmas regras da seção Promoções -->
      <section id="sec-promocao" class="card space-y-4 p-5" data-test="anunciar-promocao">
        <div>
          <h2 class="text-[16px] font-semibold text-ink">Critérios para promoção</h2>
          <p class="text-[12px] text-ink-3">As mesmas regras da seção Promoções, gravadas em cada anúncio publicado: a rotina de promoções do Lunna cuida dele como dos outros.</p>
        </div>
        <fieldset class="flex flex-wrap gap-4 text-[13px]">
          <legend class="sr-only">Limite por margem ou por valor</legend>
          <label class="flex items-center gap-1"><input v-model="form.promotion.mode" type="radio" value="margin" :disabled="!editable" data-test="promo-modo-margem" /> Por margem</label>
          <label class="flex items-center gap-1"><input v-model="form.promotion.mode" type="radio" value="price" :disabled="!editable" data-test="promo-modo-valor" /> Por valor</label>
        </fieldset>
        <div v-if="form.promotion.mode !== 'price'" class="flex flex-wrap items-end gap-4">
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Margem mínima (%)</span><input v-model.number="form.promotion.min_margin_pct" type="number" step="0.1" class="input h-9 w-28" :placeholder="ctx.company.min_margin_pct === null ? '' : String(ctx.company.min_margin_pct)" :disabled="!editable" data-test="promo-margem-min" /></label>
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Margem máxima (%)</span><input v-model.number="form.promotion.max_margin_pct" type="number" step="0.1" class="input h-9 w-28" :placeholder="ctx.company.max_margin_pct === null ? '' : String(ctx.company.max_margin_pct)" :disabled="!editable" data-test="promo-margem-max" /></label>
        </div>
        <div v-else class="flex flex-wrap items-end gap-4">
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Valor mínimo (R$)</span><input v-model.number="form.promotion.min_price" type="number" step="0.01" min="0" class="input h-9 w-32" :disabled="!editable" data-test="promo-valor-min" /></label>
          <label class="text-[13px]"><span class="mb-1 block text-ink-2">Valor máximo (R$)</span><input v-model.number="form.promotion.max_price" type="number" step="0.01" min="0" class="input h-9 w-32" :disabled="!editable" data-test="promo-valor-max" /></label>
        </div>
        <p class="rounded-card border border-line bg-surface-2 px-3 py-2 text-[12px] text-ink-2" data-test="promo-padrao">
          Sem preencher, vale a margem padrão do Lunna (Configurações › Promoções): mínima {{ pct(ctx.company.min_margin_pct) }} e máxima {{ ctx.company.max_margin_pct === null ? 'sem limite' : pct(ctx.company.max_margin_pct) }}.
        </p>
        <label class="flex items-start gap-2 text-[13px] text-ink">
          <input v-model="form.promotion.no_automation" type="checkbox" class="mt-0.5" :disabled="!editable" data-test="promo-nao-automatizar" />
          <span><strong>Não automatizar promoções neste(s) anúncio(s)</strong> <span class="block text-[12px] text-ink-3">A rotina e o lote da seção Promoções não mexem nesses anúncios.</span></span>
        </label>
        <table v-if="validation" class="w-full max-w-3xl text-[13px]" data-test="promo-margens">
          <thead><tr class="border-b border-line text-left text-ink-3"><th class="py-1">Anúncio</th><th class="py-1 text-right">Preço</th><th class="py-1 text-right">Margem no preço cheio</th><th class="py-1 pl-3">Observação</th></tr></thead>
          <tbody>
            <tr v-for="v in validation.listings" :key="v.key" class="border-b border-line">
              <td class="py-1">{{ v.number }}. {{ form.listings.find((l) => l.key === v.key)?.title || '—' }}</td>
              <td class="py-1 text-right">{{ brl(v.margin?.price ?? null) }}</td>
              <td class="py-1 text-right" :class="v.margin?.ok ? 'text-success' : 'text-warning'">{{ v.margin?.margin_pct !== undefined && v.margin?.margin_pct !== null ? pct(v.margin.margin_pct) : '—' }}</td>
              <td class="py-1 pl-3 text-[12px] text-ink-2">{{ v.margin?.message ?? 'Há espaço para promoção dentro dos limites.' }}</td>
            </tr>
          </tbody>
        </table>
        <p v-else class="text-[12px] text-ink-3">A margem de cada anúncio no preço cheio aparece em "Conferir no Mercado Livre".</p>
      </section>
      <!-- conferência -->
      <section class="card space-y-3 p-5" data-test="anunciar-conferencia">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-[16px] font-semibold text-ink">Conferência antes de publicar</h2>
          <span v-if="checks.ok && mlBlocked" class="text-[13px] font-semibold text-danger">Conferência do Lunna ok, mas o Mercado Livre apontou problemas (abaixo)</span>
          <span v-else-if="checks.ok" class="inline-flex items-center gap-1 text-[13px] font-semibold text-success"><CheckCircleIcon class="h-5 w-5" aria-hidden="true" /> Tudo certo para publicar</span>
          <span v-else class="text-[13px] font-semibold text-danger">{{ checks.pending.length }} {{ checks.pending.length === 1 ? 'pendência' : 'pendências' }}</span>
        </div>
        <div v-if="!checks.ok || (editable && noStock.length)" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div v-for="(msgs, sec) in grouped" :key="sec" class="rounded-card border p-3" :class="[msgs.length ? 'border-danger bg-danger-soft' : 'border-line bg-surface-2', sec === 'estoque' && editable ? 'md:col-span-2' : '']" :data-test="`pendencias-${sec}`">
            <button type="button" class="btn-link text-[13px] font-semibold" @click="goTo(String(sec))">{{ SECTION_LABELS[sec] ?? sec }}</button>
            <!-- estoque (16/12/2026, pedido do dono): o estoque a publicar ao lado de cada variação, só para este anúncio -->
            <template v-if="sec === 'estoque' && editable">
              <p class="mt-1 text-[12px] text-ink-2">Informe o estoque a publicar no Mercado Livre (vale só para este anúncio; não muda o estoque do Lunna nem do ERP e não é zerado depois). Ou use a caixa abaixo.</p>
              <ul class="mt-2 space-y-1.5">
                <li v-for="sl in stockPending" :key="sl.key" class="flex items-center gap-2 text-[12px] text-ink" :data-test="`estoque-publicar-${sl.key}`">
                  <span class="min-w-0 flex-1 truncate">{{ sl.name ? `Variação ${sl.name}` : 'Produto' }}<span v-if="sl.sku" class="ml-1 font-mono text-[11px] text-ink-3">{{ sl.sku }}</span></span>
                  <input :value="form.publish_stock?.[sl.key] ?? ''" type="number" min="1" step="1" inputmode="numeric" class="input h-8 w-24 text-right" placeholder="estoque"
                         :aria-label="`Estoque a publicar ${sl.name ?? ''}`" :data-test="`estoque-publicar-campo-${sl.key}`" @input="setPublishStock(sl.key, ($event.target as HTMLInputElement).value)" />
                </li>
              </ul>
            </template>
            <ul v-else class="mt-1 list-disc space-y-0.5 pl-4 text-[12px] text-ink">
              <li v-for="m in msgs" :key="m">{{ m }}</li>
            </ul>
          </div>
        </div>
        <label v-if="(noStock.length || form.stock_one_then_zero) && editable" class="flex items-start gap-2 rounded-card border border-line bg-surface-2 p-3 text-[13px]" data-test="anunciar-estoque-um-zerar">
          <input type="checkbox" class="mt-0.5 h-4 w-4" :checked="!!form.stock_one_then_zero" :disabled="saving" data-test="anunciar-estoque-um-zerar-caixa" @change="setOneThenZero(($event.target as HTMLInputElement).checked)" />
          <span>
            <span class="font-semibold text-ink">Aplicar estoque de 1 unidade em cada variação sem estoque e zerar após a publicação</span>
            <span class="block text-[12px] text-ink-2">
              Vale para as variações sem estoque cujo campo acima ficou vazio ({{ stockPending.filter((sl) => !form.publish_stock?.[sl.key]).length }}). Elas vão com 1 unidade no Mercado Livre e, logo depois de criadas,
              o Lunna zera o estoque delas lá (só delas; o estoque do Lunna e do ERP não muda). Nesses segundos alguém pode comprar uma unidade; se o Lunna não conseguir zerar, avisa no resultado da publicação.
              <template v-if="stockFromErp"> Atenção: se esta conta do Mercado Livre também estiver ligada ao ERP, o ERP pode depois atualizar o estoque do anúncio com o dele.</template>
            </span>
          </span>
        </label>
        <ul v-if="checks.warnings.length" class="space-y-1 text-[12px] text-warning">
          <li v-for="w in checks.warnings" :key="w.message" class="flex items-start gap-1"><ExclamationTriangleIcon class="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {{ w.message }}</li>
        </ul>
        <div v-if="validation" class="space-y-2 rounded-card border border-line p-3" data-test="anunciar-validacao">
          <p class="text-[13px] font-semibold" :class="validation.ok ? 'text-success' : 'text-danger'">
            {{ validation.ok ? 'O Mercado Livre aceitou os anúncios na conferência (nada foi criado).' : 'O Mercado Livre apontou problemas (nada foi criado):' }}
          </p>
          <div v-for="v in validation.listings" :key="v.key" class="text-[12px]">
            <p class="font-semibold text-ink">Anúncio {{ v.number }}: <span :class="v.ok ? 'text-success' : 'text-danger'">{{ v.ok ? 'aceito' : 'com problemas' }}</span></p>
            <ul class="list-disc pl-4">
              <li v-for="e in v.errors" :key="e" class="text-danger">{{ e }}</li>
              <li v-for="w in v.warnings" :key="w" class="text-ink-2">{{ w }}</li>
              <li v-if="v.margin" :class="v.margin.ok ? 'text-success' : 'text-warning'">Margem no preço cheio: {{ v.margin.margin_pct !== undefined && v.margin.margin_pct !== null ? pct(v.margin.margin_pct) : '—' }}{{ v.margin.message ? ` · ${v.margin.message}` : '' }}</li>
            </ul>
          </div>
          <p class="text-[11px] text-ink-3">As fotos sobem ao Mercado Livre só na publicação; a conferência do ML é feita sem elas (o Lunna confere as fotos acima).</p>
        </div>
        <div v-if="editable" class="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
          <button type="button" class="btn-secondary h-10" :disabled="validating || suggesting" data-test="anunciar-validar-baixo" @click="validateOnMl">{{ validating ? 'Conferindo…' : 'Conferir no Mercado Livre' }}</button>
          <button type="button" class="h-10 rounded-xl px-6 text-[15px] font-semibold shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-50" :style="{ backgroundColor: ML_YELLOW, color: '#2D3277' }"
                  :disabled="!canPublish" data-test="anunciar-publicar" @click="openConfirm">
            {{ pub.status === 'erro' || pub.status === 'parcial' ? 'Publicar de novo' : 'Publicar' }}
          </button>
        </div>
      </section>
      </template>
    </template>

    <PublishConfirmDialog
      v-if="confirmOpen && pub"
      :data="form"
      :slots="ctx!.slots"
      :account="group.length > 1 ? group.map((g) => g.nickname).join(', ') : (account?.nickname ?? '')"
      :user-products="true"
      :publishing="publishing"
      @confirm="group.length > 1 ? publishAllAccounts() : publish()"
      @cancel="confirmOpen = false"
    />
  </div>
</template>
