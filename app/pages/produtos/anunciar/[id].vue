<script setup lang="ts">
import { ArrowLeftIcon, ArrowTopRightOnSquareIcon, CheckCircleIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, PlusIcon, TrashIcon, XCircleIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, reactive, ref, watch, watchEffect } from 'vue'
import ChannelPicker from '../../../components/produtos/anunciar/ChannelPicker.vue'
import ListingsCard from '../../../components/produtos/anunciar/ListingsCard.vue'
import PublishConfirmDialog from '../../../components/produtos/anunciar/PublishConfirmDialog.vue'
import { useToast } from '../../../composables/useToast'
import { usePageHeader } from '../../../composables/usePageHeader'
import { apiErrorMessage } from '../../../lib/apiErrors'
import { brl, dateTimeShort } from '../../../lib/format'
import {
  ML_YELLOW, SECTION_LABELS, publicationClient, titleMax,
  type Listing, type ListingResult, type Publication, type PublicationContext, type PublicationData, type SheetPreview, type ValidationResult
} from '../../../lib/catalogPublications'
import { useSessionStore } from '../../../stores/session'

/**
 * `/produtos/anunciar/:id?canal=mercado_livre` — "Anunciar / Publicar" um produto do Lunna (30/11/2026).
 * 1. canal de venda (só os conectados; hoje o Mercado Livre); 2. anúncios (quantidade, tabela, títulos, planilha);
 * 3. descrição, ficha técnica, embalagem e envio, garantia e regulatório, promoção e orientações para o Claude;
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
const catResults = ref<{ id: string; name: string; domain_name?: string }[]>([])
const catLoading = ref(false)
let applying = false

function apply(payload: { publication: Publication | null; context: PublicationContext }) {
  ctx.value = payload.context
  pub.value = payload.publication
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
    apply(await client.forProduct(productId.value, channel.value || 'mercado_livre'))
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

function chooseChannel(key: string) { void router.replace({ query: { ...route.query, canal: key } }) }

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
/** Campos da categoria que o usuário preenche: os obrigatórios que o Lunna não preenche sozinho + os que ele já preencheu. */
const mlFields = computed(() => attrs.value.filter((a) => !a.id.includes('ANVISA') && !a.id.includes('CONAMA') &&
  ((a.required && !autoFilled.value.has(a.id)) || form.ml_attributes?.[a.id])))
const optionalFields = computed(() => attrs.value.filter((a) => !a.required && !a.hidden && !AUTO.includes(a.id) && !a.id.includes('ANVISA') && !a.id.includes('CONAMA') &&
  !form.ml_attributes?.[a.id] && !Object.values(form.variation_attributes ?? {}).includes(a.id)))
const addField = ref('')
function setAttr(id: string, value: string, valueId?: string) {
  const next = { ...(form.ml_attributes ?? {}) }
  if (!value) delete next[id]
  else next[id] = valueId ? { value_id: valueId, value_name: value } : { value_name: value }
  form.ml_attributes = next
}
function onAddField() {
  if (addField.value) form.ml_attributes = { ...(form.ml_attributes ?? {}), [addField.value]: { value_name: '' } }
  addField.value = ''
}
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
    toast.success(`${keys.length} ${keys.length === 1 ? 'título sugerido' : 'títulos sugeridos'}${missing > 0 ? `; ${missing} sem sugestão dentro das regras, tente de novo` : ''}. Confira antes de publicar.`)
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
  preview.value = null
  toast.success('Tabela preenchida com a planilha.')
}

// ----- ficha técnica
function addSheetRow() { form.technical_sheet = [...(form.technical_sheet ?? []), { name: '', value: '' }] }
function removeSheetRow(i: number) { form.technical_sheet = form.technical_sheet.filter((_, j) => j !== i) }

// ----- promoção
const promoFinal = (price: number | null) => Math.round((Number(price) || 0) * (1 - (Number(form.promotion?.percent) || 0) / 100) * 100) / 100
const today = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)

// ----- conferência e validação no ML
const checks = computed(() => pub.value?.checks ?? { ok: false, pending: [], warnings: [] })
const grouped = computed(() => {
  const g: Record<string, string[]> = {}
  for (const c of checks.value.pending) (g[c.section] ??= []).push(c.message)
  return g
})
const SECTION_ANCHOR: Record<string, string> = { conta: 'sec-conta', categoria: 'sec-categoria', anuncios: 'sec-anuncios', descricao: 'sec-descricao', ficha: 'sec-ficha', embalagem: 'sec-embalagem', garantia: 'sec-garantia', regulatorio: 'sec-garantia', promocao: 'sec-promocao', fotos: 'sec-anuncios', estoque: 'sec-anuncios' }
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
const canPublish = computed(() => editable.value && checks.value.ok && !mlBlocked.value && !dirty.value && !saving.value && !suggesting.value)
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
      const promoWaiting = res.publication?.data.promotion?.active && ['waiting', undefined].includes(res.publication?.promotion_result?.state)
      if (res.publication?.status !== 'publicando' && !promoWaiting) stopPolling()
    } catch { /* tenta de novo no próximo ciclo */ }
  }, 3000)
}
function stopPolling() { if (poll) { clearInterval(poll); poll = null } }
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
async function retryPromotion() {
  if (!pub.value) return
  try {
    apply(await client.retryPromotion(pub.value.id))
    startPolling()
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível tentar a promoção de novo.'))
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
      <!-- barra do canal -->
      <section id="sec-conta" class="card flex flex-wrap items-center gap-3 p-4" data-test="anunciar-barra">
        <span class="inline-flex h-9 items-center gap-2 rounded-xl px-3 text-[14px] font-semibold" :style="{ backgroundColor: ML_YELLOW, color: '#2D3277' }">
          <img src="/logistica/ml-oval.png" alt="" class="h-6 w-auto" /> Mercado Livre
        </span>
        <label v-if="(ctx.channels[0]?.accounts.length ?? 0) > 1" class="flex items-center gap-2 text-[13px]">
          Conta
          <select v-model="form.account_id" class="input h-9 w-auto" :disabled="!editable" data-test="anunciar-conta">
            <option v-for="a in ctx.channels[0]?.accounts" :key="a.id" :value="a.id">{{ a.nickname }}</option>
          </select>
        </label>
        <span v-else-if="account" class="text-[13px] text-ink-2">Conta {{ account.nickname }}</span>
        <span class="rounded-full border border-line px-2 py-0.5 text-[12px] text-ink-2" data-test="anunciar-status">{{ statusLabel[pub.status] }}</span>
        <span class="ml-auto text-[12px] text-ink-3" data-test="anunciar-salvo">
          <template v-if="saving">Salvando…</template>
          <template v-else-if="dirty && editable">Alterações por salvar</template>
          <template v-else-if="savedAt">Rascunho salvo às {{ dateTimeShort(savedAt).split(' ').pop() }}</template>
          <template v-else>Rascunho salvo</template>
        </span>
        <button v-if="editable" type="button" class="btn-secondary h-9" :disabled="validating || suggesting" data-test="anunciar-validar" @click="validateOnMl">{{ validating ? 'Conferindo…' : 'Conferir no Mercado Livre' }}</button>
        <button v-if="editable" type="button" class="btn-primary h-9" :disabled="!canPublish" :title="checks.ok ? '' : 'Resolva as pendências da conferência'" data-test="anunciar-publicar-topo" @click="openConfirm">Publicar</button>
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
              <p v-for="(it, k) in results[l.key]?.items ?? {}" v-show="it.warning" :key="`w-${k}`" class="text-[12px] text-warning">{{ it.warning }}</p>
            </div>
          </li>
        </ul>
        <div v-if="pub.data.promotion?.active && pub.status !== 'publicando'" class="rounded-card border border-line p-3 text-[13px]" data-test="anunciar-promocao-resultado">
          <p class="font-semibold text-ink">Promoção ({{ pub.data.promotion.percent }}%)</p>
          <p v-if="!pub.promotion_result?.state || pub.promotion_result.state === 'waiting'" class="text-ink-3">Aplicando a promoção quando os anúncios ficarem ativos no Mercado Livre…</p>
          <p v-if="pub.promotion_result?.message" class="text-ink-2">{{ pub.promotion_result.message }}</p>
          <ul class="mt-1 space-y-0.5">
            <li v-for="(p, id) in pub.promotion_result?.items ?? {}" :key="id" :class="p.state === 'aplicada' ? 'text-success' : p.state === 'aguardando' ? 'text-ink-3' : 'text-warning'">{{ id }}: {{ p.message }}</li>
          </ul>
          <button v-if="canEdit && pub.promotion_result?.state === 'done'" type="button" class="btn-link mt-1 text-[12px]" @click="retryPromotion">Tentar a promoção de novo</button>
        </div>
        <p v-if="pub.status === 'erro' || pub.status === 'parcial'" class="text-[13px] text-ink-2">Corrija o que o Mercado Livre apontou abaixo e clique em Publicar de novo: o que já foi publicado não é criado outra vez.</p>
      </section>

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
            <span class="block font-semibold text-ink">{{ c.name }}</span><span class="text-[12px] text-ink-3">{{ c.domain_name }} · {{ c.id }}</span>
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
          <div class="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            <label v-for="a in mlFields" :key="a.id" class="text-[13px]" :data-test="`campo-ml-${a.id}`">
              <span class="mb-1 block text-ink-2">{{ a.name }}<span v-if="a.required" class="text-danger"> *</span><span v-if="a.unit" class="text-ink-3"> ({{ a.unit }})</span></span>
              <select v-if="a.values.length && a.value_type !== 'number_unit'" :value="form.ml_attributes[a.id]?.value_id ?? ''" class="input h-9" :disabled="!editable"
                      @change="setAttr(a.id, ($event.target as HTMLSelectElement).selectedOptions[0]?.text ?? '', ($event.target as HTMLSelectElement).value)">
                <option value="">Escolha…</option>
                <option v-for="v in a.values" :key="v.id" :value="v.id">{{ v.name }}</option>
              </select>
              <input v-else :value="form.ml_attributes[a.id]?.value_name ?? ''" class="input h-9" :disabled="!editable" :placeholder="a.hint ?? ''" @change="setAttr(a.id, ($event.target as HTMLInputElement).value)" />
            </label>
          </div>
          <div v-if="editable && optionalFields.length" class="flex flex-wrap items-center gap-2 text-[13px]">
            <select v-model="addField" class="input h-9 w-auto" aria-label="Acrescentar campo da categoria">
              <option value="">Acrescentar outro campo da categoria…</option>
              <option v-for="a in optionalFields" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
            <button type="button" class="btn-secondary h-9" :disabled="!addField" @click="onAddField">Acrescentar</button>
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
            <input v-model="form.shipping.flex" type="checkbox" class="mt-0.5" :disabled="!editable || ctx.flex_available === false" data-test="envio-flex" />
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

      <!-- promoção -->
      <section id="sec-promocao" class="card space-y-4 p-5" data-test="anunciar-promocao">
        <div>
          <h2 class="text-[16px] font-semibold text-ink">Critérios para promoção</h2>
          <p class="text-[12px] text-ink-3">Depois de publicar: primeiro uma campanha do Mercado Livre em que os anúncios já são candidatos e que aceita o desconto; campanha nova só com a sua autorização. Vale a margem mínima da empresa ({{ ctx.company.min_margin_pct }}%).</p>
        </div>
        <label class="flex items-center gap-2 text-[14px] font-semibold text-ink"><input v-model="form.promotion.active" type="checkbox" :disabled="!editable" data-test="promo-ativa" /> Publicar com promoção</label>
        <template v-if="form.promotion.active">
          <div class="flex flex-wrap items-end gap-4">
            <label class="text-[13px]"><span class="mb-1 block text-ink-2">Desconto (%)</span><input v-model.number="form.promotion.percent" type="number" min="5" max="79" step="1" class="input h-9 w-24" :disabled="!editable" data-test="promo-percentual" /></label>
            <label class="text-[13px]"><span class="mb-1 block text-ink-2">Início</span><input v-model="form.promotion.start" type="date" :min="today" class="input h-9" :disabled="!editable" data-test="promo-inicio" /></label>
          </div>
          <label class="flex items-start gap-2 text-[13px] text-ink">
            <input v-model="form.promotion.new_campaign" type="checkbox" class="mt-0.5" :disabled="!editable" data-test="promo-nova-campanha" />
            <span>Autorizo criar uma campanha nova se as campanhas do Mercado Livre não servirem <span class="block text-[12px] text-ink-3">Campanha do vendedor com desconto em %. O ML aceita até 14 dias por campanha: um período maior é dividido em partes.</span></span>
          </label>
          <label v-if="form.promotion.new_campaign" class="text-[13px]"><span class="mb-1 block text-ink-2">Fim da campanha *</span><input v-model="form.promotion.end" type="date" :min="form.promotion.start || today" class="input h-9" :disabled="!editable" data-test="promo-fim" /></label>
          <table class="w-full max-w-2xl text-[13px]" data-test="promo-precos">
            <thead><tr class="border-b border-line text-left text-ink-3"><th class="py-1">Anúncio</th><th class="py-1 text-right">Preço</th><th class="py-1 text-right">Com {{ form.promotion.percent || 0 }}%</th><th class="py-1 text-right">Margem estimada</th></tr></thead>
            <tbody>
              <tr v-for="(l, i) in form.listings" :key="l.key" class="border-b border-line">
                <td class="py-1">{{ i + 1 }}. {{ l.title || '—' }}</td><td class="py-1 text-right">{{ brl(l.price) }}</td><td class="py-1 text-right font-semibold">{{ brl(promoFinal(l.price)) }}</td>
                <td class="py-1 text-right">
                  <template v-if="validation?.listings.find((v) => v.key === l.key)?.promotion">
                    <span :class="validation.listings.find((v) => v.key === l.key)!.promotion!.ok ? 'text-success' : 'text-danger'">{{ validation.listings.find((v) => v.key === l.key)!.promotion!.margin_pct ?? '—' }}%</span>
                  </template>
                  <span v-else class="text-ink-3">em "Conferir no Mercado Livre"</span>
                </td>
              </tr>
            </tbody>
          </table>
        </template>
      </section>

      <!-- orientações -->
      <section class="card space-y-2 p-5" data-test="anunciar-orientacoes">
        <h2 class="text-[16px] font-semibold text-ink">Outras orientações para o Claude</h2>
        <p class="text-[12px] text-ink-3">Valem para o que a IA faz nesta publicação (como "Sugerir títulos"). Ex.: "destacar que vem com difusor"; "não usar a palavra profissional".</p>
        <textarea v-model="form.notes" rows="3" class="input h-auto py-2" :disabled="!editable" aria-label="Orientações para o Claude" data-test="anunciar-notas" />
      </section>

      <!-- conferência -->
      <section class="card space-y-3 p-5" data-test="anunciar-conferencia">
        <div class="flex flex-wrap items-center gap-2">
          <h2 class="text-[16px] font-semibold text-ink">Conferência antes de publicar</h2>
          <span v-if="checks.ok && mlBlocked" class="text-[13px] font-semibold text-danger">Conferência do Lunna ok, mas o Mercado Livre apontou problemas (abaixo)</span>
          <span v-else-if="checks.ok" class="inline-flex items-center gap-1 text-[13px] font-semibold text-success"><CheckCircleIcon class="h-5 w-5" aria-hidden="true" /> Tudo certo para publicar</span>
          <span v-else class="text-[13px] font-semibold text-danger">{{ checks.pending.length }} {{ checks.pending.length === 1 ? 'pendência' : 'pendências' }}</span>
        </div>
        <div v-if="!checks.ok" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div v-for="(msgs, sec) in grouped" :key="sec" class="rounded-card border border-danger bg-danger-soft p-3" :data-test="`pendencias-${sec}`">
            <button type="button" class="btn-link text-[13px] font-semibold" @click="goTo(String(sec))">{{ SECTION_LABELS[sec] ?? sec }}</button>
            <ul class="mt-1 list-disc space-y-0.5 pl-4 text-[12px] text-ink">
              <li v-for="m in msgs" :key="m">{{ m }}</li>
            </ul>
          </div>
        </div>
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
              <li v-if="v.promotion" :class="v.promotion.ok ? 'text-success' : 'text-warning'">Promoção: {{ brl(v.promotion.final_price) }}{{ v.promotion.margin_pct !== null ? `, margem estimada ${v.promotion.margin_pct}%` : '' }}{{ v.promotion.message ? ` · ${v.promotion.message}` : '' }}</li>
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

    <PublishConfirmDialog
      v-if="confirmOpen && pub"
      :data="form"
      :slots="ctx!.slots"
      :account="account?.nickname ?? ''"
      :user-products="true"
      :publishing="publishing"
      @confirm="publish"
      @cancel="confirmOpen = false"
    />
  </div>
</template>
