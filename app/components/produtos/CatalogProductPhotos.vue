<script setup lang="ts">
import AiBrands from '../ui/AiBrands.vue'
import { shrinkImage } from '../../lib/imageUpload'
import { ArrowLeftIcon, ArrowPathIcon, ArrowRightIcon, CheckCircleIcon, CheckIcon, ExclamationTriangleIcon, PhotoIcon, SparklesIcon, StarIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { queuedBlob } from '../../lib/thumbQueue'
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { catalogClient, type Asset, type CatalogProduct, type ImagesEstimate } from '../../lib/catalogProducts'
import ImagesConfirmDialog from './ImagesConfirmDialog.vue'
import MissingPhotos from './MissingPhotos.vue'
import PerVariationToggle from './PerVariationToggle.vue'
import VariationImagesPlan from './VariationImagesPlan.vue'
import { REFS_PER_VARIATION, missingPhotosText, referenceBlocks, type ImagesPlan } from '../../lib/variationImages'

/**
 * Fotos do "Criar Produto com IA" (29/11/2026). Capa e fotos em fundo branco: recorte da foto REAL (a IA não mexe no
 * produto). Cenas (em uso, detalhe, ambiente…): a IA recebe as fotos reais e monta a cena; cada uma passa por uma
 * conferência automática (textos, peças, formato e, em produto de cor, a cor medida). Reprovada, é refeita uma vez e
 * depois fica com o aviso. Nada entra na galeria sem aprovação aqui, foto a foto. Cada variação usa a foto real dela.
 * Nada vai ao marketplace nem ao ERP.
 */
const props = defineProps<{ product: CatalogProduct; canEdit: boolean; step?: number; missingPhotos?: string | null }>()
const emit = defineEmits<{ update: [CatalogProduct]; plan: [ImagesPlan]; showPhotos: [] }>()

const { $api } = useNuxtApp()
const client = catalogClient($api as never)
const toast = useToast()

const target = ref<string | null>(null) // null = produto; senão a chave da variação
const thumbs = reactive<Record<number, string>>({})
const busy = ref(false)
const big = ref<number | null>(null)
const info = computed(() => props.product.images_info)
const job = computed(() => info.value?.job ?? {})
const running = computed(() => job.value.state === 'queued' || job.value.state === 'running')
const scenes = ref<string[]>([])
// recorte da foto real virou opção (14/12/2026): o padrão é a capa e o fundo branco gerados pela IA
const white = ref(false)
const arts = ref<string[]>([])
// artes com pessoa gerada pela IA (aprovado em 30/11/2026): no máximo 2 por galeria, com "Imagem ilustrativa"
const people = ref(false)
/** Orientações para as imagens (18/12/2026): valem para todas as fotos e artes geradas pela IA, inclusive "Excluir e gerar nova". */
const guidance = ref(props.product.images_guidance ?? '')
watch(() => props.product.images_guidance, (v) => { if ((v ?? '') !== guidance.value && document.activeElement?.getAttribute('data-test') !== 'fotos-orientacoes') guidance.value = v ?? '' })
const guidanceSaved = ref(false)
async function saveGuidance() {
  if (!props.canEdit || guidance.value.trim() === (props.product.images_guidance ?? '').trim()) return
  try {
    emit('update', await client.update(props.product.id, { images_guidance: guidance.value.trim() || null }))
    guidanceSaved.value = true
    setTimeout(() => { guidanceSaved.value = false }, 2500)
  } catch (e) { toast.error(apiErrorMessage(e, 'Não foi possível salvar as orientações.')) }
}
watch(info, (i) => {
  if (!i) return
  if (!scenes.value.length) scenes.value = i.scenes.filter((s) => s.default).map((s) => s.key)
  if (!arts.value.length) arts.value = (i.arts ?? []).map((a) => a.key)
}, { immediate: true })
const warnings = computed(() => job.value.warnings ?? [])

// limite de fotos por anúncio (14/12/2026): capa, fundo branco e cenas primeiro; as artes ficam com o que sobrar
const DIRECTOR_ARTS = 6
// Regra do dono (18/12/2026): imagens iguais em todas as variações; só marcando a caixa abre a janela para configurar
// imagens diferentes por variação (VariationImagesPlan).
const hasVariations = computed(() => props.product.variations.some((v) => v.key))
/** com variações (mesmo só a quantidade informada): um conjunto de imagens, usado em todas */
const shared = computed(() => hasVariations.value || referenceBlocks(props.product).length > 0)
const imagesPlan = ref<ImagesPlan>(props.product.images_info?.plan ?? {})
const perVariation = ref(!!imagesPlan.value.enabled)
const planMode = computed(() => shared.value && perVariation.value)
const planOpen = ref(false)
// a mesma caixa também fica em Referências, antes das fotos (19/12/2026)
watch(() => !!props.product.images_info?.plan?.enabled, (on) => {
  perVariation.value = on
  imagesPlan.value = { ...imagesPlan.value, enabled: on }
})
function setPlan(p: ImagesPlan) { imagesPlan.value = p; emit('plan', p) }
function togglePlan(on: boolean) {
  perVariation.value = on
  planOpen.value = on && !missingPhotosText({ ...props.product, images_info: { ...props.product.images_info!, plan: { enabled: true } } })
  setPlan({ ...imagesPlan.value, enabled: on })
  client.estimatePlan(props.product.id, imagesPlan.value).catch((e) => toast.error(apiErrorMessage(e, 'Não foi possível salvar a opção.')))
}
const planSummary = computed(() => {
  if (!hasVariations.value) return 'Para configurar e gerar, cadastre as variações e salve o produto.'
  if (!imagesPlan.value.slots?.length) return 'Escolha quais imagens mudam em cada variação.'
  const own = (imagesPlan.value.slots ?? []).filter((s) => s.own).length
  const common = (imagesPlan.value.slots ?? []).length - own
  const n = props.product.variations.filter((v) => v.key && (!imagesPlan.value.targets || imagesPlan.value.targets.includes(v.key)) && (isKit.value || refsOf(v.key).length)).length
  return `${own} próprias × ${n} ${n === 1 ? 'variação' : 'variações'} com foto real + ${common} em comum = ${own * n + common} imagens`
})
const plan = computed(() => {
  const max = info.value?.max_gallery ?? 10
  const extras = isKit.value ? 0 : Math.min(Math.max(commonRefs.value.length - 1, 0), 2)
  const fixed = scenes.value.length + (white.value ? 1 + extras : 0)
  const artsFit = arts.value.length ? Math.max(0, Math.min(DIRECTOR_ARTS, max - fixed)) : 0
  return { max, fixed, artsFit, total: Math.min(fixed, max) + artsFit }
})
const bothCovers = computed(() => white.value && scenes.value.includes('capa_ia'))

const targets = computed(() => [
  { key: null as string | null, label: 'Produto' },
  ...props.product.variations.filter((v) => v.key).map((v) => ({ key: v.key as string, label: Object.values(v.attrs).join(' / ') || v.sku || 'Variação' }))
])
const refsOf = (key: string | null) => props.product.assets.filter((a) => a.kind === 'referencia' && (a.variation_key ?? null) === key)
const fotosOf = (key: string | null) => props.product.assets.filter((a) => a.kind === 'foto' && (a.variation_key ?? null) === key).sort((a, b) => a.position - b.position || a.id - b.id)
const fotos = computed(() => fotosOf(target.value))
const refs = computed(() => refsOf(target.value))
/** as fotos gerais ou, sem elas, as da primeira variação com foto (mesma regra do servidor) */
const commonRefs = computed(() => refsOf(null).length ? refsOf(null) : refsOf(props.product.assets.find((a) => a.kind === 'referencia')?.variation_key ?? null))
const counts = (key: string | null) => {
  const f = fotosOf(key)
  return { total: f.length, pending: f.filter((a) => a.review_status === 'pendente').length, approved: f.filter((a) => a.review_status === 'aprovada' || !a.review_status).length }
}

async function loadThumb(id: number) {
  if (thumbs[id]) return
  const blob = await queuedBlob(id, client.assetBlob)
  if (blob) thumbs[id] = URL.createObjectURL(blob)
}
watch(() => props.product.assets, (list) => list.filter((a) => a.kind !== 'recorte').forEach((a) => void loadThumb(a.id)), { immediate: true })
onBeforeUnmount(() => { Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u)); if (timer) clearTimeout(timer) })

// acompanha a geração em segundo plano
let timer: ReturnType<typeof setTimeout> | null = null
async function poll() {
  timer = null
  try {
    const p = await client.get(props.product.id)
    emit('update', p)
    const st = p.images_info?.job?.state
    if (st === 'queued' || st === 'running') timer = setTimeout(poll, 4000)
    else if (st === 'done') toast.success(p.images_info?.job?.warnings?.length ? 'Fotos geradas, com avisos. Confira os avisos e aprove cada foto.' : 'Fotos geradas. Confira e aprove cada uma.')
    else if (st === 'failed') toast.error(p.images_info?.job?.message ?? 'Não foi possível gerar as fotos.')
  } catch { timer = setTimeout(poll, 8000) }
}
watch(running, (r) => { if (r && !timer) timer = setTimeout(poll, 4000) }, { immediate: true })

const isKit = computed(() => !!info.value?.kit)
const hasAnyRef = computed(() => props.product.assets.some((a) => a.kind === 'referencia'))
// total e custo antes de gerar (18/12/2026); só recortes não têm custo e começam direto
const confirming = ref(false)
const estimate = ref<ImagesEstimate | null>(null)
async function askGenerate() {
  if (busy.value) return
  // kit: as fotos reais vêm dos componentes; nos demais, precisa de foto real anexada
  if (!isKit.value && !hasAnyRef.value) { toast.error('Anexe ao menos uma foto real (em Referências ou na variação).'); return }
  const perTarget = Math.min(scenes.value.length, plan.value.max) + plan.value.artsFit
  if (!perTarget) return generate()
  estimate.value = null
  confirming.value = true
  try { estimate.value = (await client.estimateImages(props.product.id, perTarget, plan.value.artsFit)).estimate } catch (e) {
    confirming.value = false
    toast.error(apiErrorMessage(e, 'Não foi possível calcular o custo.'))
  }
}
async function generate() {
  if (busy.value) return
  confirming.value = false
  busy.value = true
  try {
    // com variações: um conjunto só ('' = o produto; null some no JSON do Rails), usado em todas
    const body = { white: white.value, scenes: scenes.value, arts: arts.value, pessoas: people.value, images_guidance: guidance.value.trim(), ...(shared.value ? { variation_keys: [''], single: true } : {}) }
    emit('update', await client.generateImages(props.product.id, body))
  } catch (e) {
    toast.error(apiErrorMessage(e, 'Não foi possível iniciar a geração.'))
  } finally {
    busy.value = false
  }
}

async function act(fn: () => Promise<CatalogProduct>, fail: string) {
  if (busy.value) return
  busy.value = true
  try { emit('update', await fn()) } catch (e) { toast.error(apiErrorMessage(e, fail)) } finally { busy.value = false }
}
const review = (a: Asset, status: 'aprovada' | 'reprovada' | 'pendente') => act(() => client.reviewImage(a.id, status), 'Não foi possível salvar.')
const regenerate = (a: Asset) => act(() => client.regenerateImage(a.id), 'Não foi possível gerar de novo.')
/** "Excluir e gerar nova" (14/12/2026): tira esta da galeria e gera outra que foge da proposta dela */
const replaceTarget = ref<Asset | null>(null)
const replaceNote = ref('')
const replaceNew = (a: Asset) => { replaceTarget.value = a; replaceNote.value = '' }
function confirmReplace() {
  const a = replaceTarget.value
  replaceTarget.value = null
  if (a) void act(() => client.regenerateImage(a.id, true, replaceNote.value.trim()), 'Não foi possível gerar outra.')
}

// editar o texto de uma arte (o Lunna redesenha; volta a aguardar aprovação)
const editing = ref<number | null>(null)
const artForm = reactive<{ title: string; support: string; items: { text: string; detail: string }[] }>({ title: '', support: '', items: [] })
function startEdit(a: Asset) {
  editing.value = a.id
  const arte = a.check?.arte
  artForm.title = arte?.titulo ?? ''
  artForm.support = arte?.apoio ?? ''
  const items = (arte?.itens ?? (arte?.linhas ?? []).map((l) => ({ texto: l, detalhe: '' }))).map((i) => ({ text: i.texto, detail: i.detalhe ?? '' }))
  while (items.length < 4) items.push({ text: '', detail: '' })
  artForm.items = items.slice(0, 4)
}
async function saveArt(a: Asset) {
  await act(() => client.editArt(a.id, artForm.title, artForm.support, artForm.items.filter((i) => i.text.trim())), 'Não foi possível salvar o texto.')
  editing.value = null
  // a arte foi redesenhada: troca a miniatura
  client.assetBlob(a.id).then((b) => { const old = thumbs[a.id]; thumbs[a.id] = URL.createObjectURL(b); if (old) URL.revokeObjectURL(old) }).catch(() => {})
}
function move(i: number, d: number) {
  const ids = fotos.value.map((a) => a.id)
  const j = i + d
  if (j < 0 || j >= ids.length) return
  ;[ids[i], ids[j]] = [ids[j]!, ids[i]!]
  void act(() => client.orderImages(props.product.id, ids), 'Não foi possível mudar a ordem.')
}
function makeCover(a: Asset) {
  const ids = [a.id, ...fotos.value.filter((x) => x.id !== a.id).map((x) => x.id)]
  void act(() => client.orderImages(props.product.id, ids), 'Não foi possível definir a capa.')
}

// fotos reduzidas antes de enviar (13/12/2026: foto grande de celular era barrada pelo servidor)
const readAsDataUrl = (f: File) => shrinkImage(f)
const TYPES = ['image/png', 'image/jpeg', 'image/webp']
/** Foto real da variação (referência para recorte e cenas). */
async function addRef(ev: Event) {
  const input = ev.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  for (const f of files) {
    if (!TYPES.includes(f.type)) { toast.error(`${f.name}: use PNG, JPG ou WEBP.`); continue }
    try {
      await client.addAsset(props.product.id, await readAsDataUrl(f), f.name, target.value)
    } catch (e) { toast.error(apiErrorMessage(e, `Não foi possível anexar ${f.name}.`)) }
  }
  emit('update', await client.get(props.product.id))
}
/** Trocar: põe uma foto sua no lugar desta (mesma posição). */
async function swap(a: Asset, ev: Event) {
  const input = ev.target as HTMLInputElement
  const f = input.files?.[0]
  input.value = ''
  if (!f) return
  if (!TYPES.includes(f.type)) { toast.error('Use PNG, JPG ou WEBP.'); return }
  await act(async () => {
    const novo = await client.addPhoto(props.product.id, await readAsDataUrl(f), f.name, a.variation_key)
    await client.removeAsset(a.id)
    const ids = fotos.value.map((x) => (x.id === a.id ? novo.id : x.id))
    return client.orderImages(props.product.id, ids)
  }, 'Não foi possível trocar a foto.')
}
async function removeRef(a: Asset) {
  await act(async () => { await client.removeAsset(a.id); return client.get(props.product.id) }, 'Não foi possível tirar a foto.')
}
async function removeFoto(a: Asset) {
  await act(async () => { await client.removeAsset(a.id); return client.get(props.product.id) }, 'Não foi possível excluir a foto.')
}

const statusOf = (a: Asset) => (a.review_status === 'aprovada' || !a.review_status ? 'aprovada' : a.review_status)
const originLabel = (a: Asset) => (a.origin === 'ia' ? 'cena pela IA' : a.origin === 'recorte' ? 'recorte da foto real' : a.origin === 'arte' ? 'arte com texto' : 'foto enviada')
const usd = (v?: number) => `US$ ${(v ?? 0).toFixed(2)}`
</script>

<template>
  <section class="card space-y-4 p-5" data-test="produto-fotos-ia">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div>
        <p class="text-[15px] font-semibold text-ink">{{ step ?? 4 }}. Fotos do anúncio</p>
        <p class="text-[12px] text-ink-3">Capa e fundo branco: gerados pela IA a partir da foto real (ou o recorte da própria foto, se marcar). Cenas: a IA monta a cena a partir da foto real e uma conferência automática compara textos, peças, formato e cor. Nada entra na galeria sem a sua aprovação.</p>
      </div>
      <p v-if="info" class="text-[12px] text-ink-3" data-test="fotos-limite">Hoje ainda dá para gerar {{ info.remaining_today }} de {{ info.daily_limit }} cenas</p>
    </div>

    <!-- produto / variações -->
    <div v-if="targets.length > 1" class="flex flex-wrap gap-1.5" role="tablist" aria-label="Fotos do produto e de cada variação">
      <button v-for="t in targets" :key="t.key ?? 'produto'" type="button" role="tab" :aria-selected="target === t.key" class="rounded-full border px-3 py-1 text-[13px]"
              :class="target === t.key ? 'border-primary bg-primary-soft font-semibold text-primary' : 'border-line text-ink-2'" :data-test="`fotos-alvo-${t.key ?? 'produto'}`" @click="target = t.key">
        {{ t.label }}
        <span v-if="counts(t.key).pending" class="ml-1 rounded-full bg-warning-soft px-1.5 text-[11px] text-ink">{{ counts(t.key).pending }} p/ aprovar</span>
        <span v-else-if="!refsOf(t.key).length && t.key" class="ml-1 text-[11px] text-ink-3">sem foto real</span>
      </button>
    </div>

    <!-- fotos reais (referência) -->
    <div class="rounded-card border border-line p-3">
      <p class="text-[13px] font-semibold text-ink">Fotos reais {{ target ? 'desta variação' : 'do produto' }}</p>
      <p class="mb-2 text-[12px] text-ink-3">{{ target ? 'A foto real desta cor/tom é usada nas imagens próprias dela (até 6).' : 'As fotos anexadas em Referências.' }}</p>
      <div class="flex flex-wrap items-center gap-2">
        <div v-for="a in refs" :key="a.id" class="relative h-16 w-16 overflow-hidden rounded border border-line" data-test="fotos-ref">
          <img v-if="thumbs[a.id]" :src="thumbs[a.id]" alt="" class="h-full w-full object-cover" />
          <button v-if="canEdit && target" type="button" class="absolute right-0.5 top-0.5 rounded-full bg-white/90 p-0.5" aria-label="Tirar foto real" @click="removeRef(a)"><XMarkIcon class="h-3.5 w-3.5" /></button>
        </div>
        <span v-if="!refs.length" class="text-[13px] text-ink-3">{{ target ? 'Nenhuma foto real desta variação.' : hasAnyRef ? 'Sem fotos gerais: serão usadas as da primeira variação com foto.' : 'Nenhuma foto em Referências.' }}</span>
        <label v-if="canEdit && target && planMode && refs.length < REFS_PER_VARIATION" class="btn-secondary h-9 cursor-pointer" data-test="fotos-ref-anexar">
          Anexar foto real
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple class="hidden" @change="addRef" />
        </label>
      </div>
    </div>

    <!-- gerar -->
    <div v-if="canEdit && info" class="space-y-3 rounded-card border border-line p-3" data-test="fotos-gerar">
      <PerVariationToggle v-if="shared" :checked="planMode" :disabled="!canEdit" data-test="fotos-por-variacao" @change="togglePlan" />
      <template v-if="!planMode">
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
        <label class="flex items-center gap-1.5"><input v-model="white" type="checkbox" /> Recorte da foto real (capa e fundo branco, sem custo)</label>
        <span class="text-ink-3">Cenas:</span>
        <label v-for="s in info.scenes.filter((x) => !x.variation)" :key="s.key" class="flex items-center gap-1.5"><input v-model="scenes" type="checkbox" :value="s.key" :data-test="`fotos-cena-${s.key}`" /> {{ s.label }}</label>
      </div>
      <div v-if="info.arts?.length" class="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]" data-test="fotos-artes">
        <span class="text-ink-3" title="Um diretor de arte de IA projeta cada arte com os dados da ficha; o Lunna desenha o texto e o produto real; uma revisão visual corrige até 2 vezes. Você pode editar o texto antes de aprovar.">Artes com texto (assuntos para o diretor de arte):</span>
        <label v-for="s in info.arts" :key="s.key" class="flex items-center gap-1.5"><input v-model="arts" type="checkbox" :value="s.key" :data-test="`fotos-arte-${s.key}`" /> {{ s.label }}</label>
      </div>
      <label v-if="info.arts?.length" class="flex items-center gap-1.5 text-[13px]" title="O diretor de arte escolhe até 2 artes com uma pessoa (usando o produto ou antes e depois). O produto real é conferido; cada uma leva a marca &quot;Imagem ilustrativa&quot; e conta no limite diário de cenas."><input v-model="people" type="checkbox" data-test="fotos-pessoas" /> Artes com pessoa gerada pela IA (até 2, "imagem ilustrativa")</label>
      </template>
      <label class="block text-[13px]">
        <span class="mb-1 flex items-center justify-between gap-2 font-semibold text-ink">Orientações para as imagens <span v-if="guidanceSaved" class="text-[12px] font-normal text-success">salvo</span></span>
        <textarea v-model="guidance" rows="2" maxlength="1000" class="input h-auto py-2" :disabled="!canEdit"
          placeholder="Ex.: fundo claro, sem modelo masculino, mostrar o produto na mão, clima de verão" data-test="fotos-orientacoes" @blur="saveGuidance" />
        <span class="mt-0.5 block text-[12px] text-ink-3">Valem para todas as fotos e artes geradas pela IA (cenas, pessoas, artes e "Excluir e gerar nova"). Ficam salvas no produto.</span>
      </label>
      <div v-if="planMode" class="flex flex-wrap items-center gap-3" data-test="fotos-plano-resumo">
        <p class="text-[13px] text-ink-2">{{ planSummary }}</p>
        <button type="button" class="btn-primary h-10 px-5" :disabled="!hasVariations || !!missingPhotos" data-test="fotos-plano-abrir" @click="planOpen = true">Configurar e gerar</button>
        <AiBrands use="image" />
        <MissingPhotos :text="missingPhotos ?? null" @show="emit('showPhotos')" />
      </div>
      <template v-else>
      <p class="text-[13px]" :class="plan.fixed > plan.max ? 'text-danger' : 'text-ink-2'" data-test="fotos-total">
        <strong>{{ plan.total }} de {{ plan.max }} fotos</strong> (limite do Mercado Livre por anúncio).
        <template v-if="plan.fixed > plan.max"> Capa, fundo branco e cenas marcados somam {{ plan.fixed }}: {{ plan.fixed - plan.max }} ficariam de fora. Desmarque alguma.</template>
        <template v-else-if="arts.length && plan.artsFit === 0"> As artes com texto ficam de fora: não sobra espaço depois da capa, do fundo branco e das cenas.</template>
        <template v-else-if="arts.length"> Até {{ plan.artsFit }} artes com texto (o diretor de arte escolhe as melhores entre os assuntos marcados).</template>
        <template v-if="bothCovers"> Recorte e capa gerada pela IA estão marcados juntos: a galeria terá as duas capas.</template>
      </p>
      <p v-if="isKit" class="text-[12px] text-ink-3">Kit: capa, artes e cenas partem das fotos reais dos componentes (montadas com as quantidades e tamanhos de cada um); em kit por variação, um conjunto por variação.</p>
      </template>
      <div class="flex flex-wrap items-center gap-3">
        <template v-if="!planMode">
        <button type="button" class="btn-primary h-10 px-5" :disabled="busy || running || (!white && !scenes.length && !arts.length)" data-test="fotos-gerar-botao" @click="askGenerate">
          <SparklesIcon class="h-4 w-4" aria-hidden="true" /> {{ running ? 'Gerando…' : job.state === 'failed' ? 'Tentar de novo' : 'Gerar fotos' }}
        </button>
        <AiBrands use="image" />
        </template>
        <span v-if="running" class="text-[13px] text-ink-2" data-test="fotos-andamento">
          <ArrowPathIcon class="mr-1 inline h-4 w-4 animate-spin" aria-hidden="true" />{{ job.done ?? 0 }} de {{ job.total ?? '…' }} prontas<template v-if="job.current"> · {{ job.current }}</template> · cada cena leva cerca de 20 s (mais a conferência)
        </span>
        <span v-else-if="job.state === 'failed'" class="text-[13px] text-danger">{{ job.message }}</span>
        <span v-else-if="job.state === 'done'" class="text-[13px] text-ink-3">Última geração: {{ usd(job.cost_usd) }}<template v-if="job.message"> · {{ job.message }}</template></span>
      </div>
    </div>

    <div v-if="warnings.length && !running" class="flex gap-2 rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink" data-test="fotos-avisos">
      <ExclamationTriangleIcon class="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
      <ul class="space-y-0.5"><li v-for="w in warnings" :key="w">{{ w }}</li></ul>
    </div>

    <!-- galeria -->
    <div v-if="fotos.length" class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" data-test="fotos-galeria">
      <div v-for="(a, i) in fotos" :key="a.id" class="flex flex-col overflow-hidden rounded-card border"
           :class="statusOf(a) === 'reprovada' ? 'border-danger opacity-60' : statusOf(a) === 'pendente' ? 'border-warning' : 'border-line'" :data-test="`fotos-item-${a.id}`">
        <button type="button" class="relative aspect-square bg-surface-2" :aria-label="`Ampliar foto ${i + 1}`" @click="big = a.id">
          <img v-if="thumbs[a.id]" :src="thumbs[a.id]" :alt="a.scene_label ?? `Foto ${i + 1}`" class="h-full w-full object-contain" />
          <PhotoIcon v-else class="m-auto h-8 w-8 text-ink-3" />
          <span class="absolute left-1 top-1 rounded px-1.5 text-[11px] font-semibold" :class="i === 0 ? 'bg-primary text-white' : 'bg-surface text-ink-2'">{{ i === 0 ? 'capa' : i + 1 }}</span>
        </button>
        <div class="flex-1 space-y-1 p-2 text-[12px]">
          <p class="font-semibold text-ink">{{ a.scene_label ?? 'Foto' }} <span class="font-normal text-ink-3">· {{ originLabel(a) }}</span></p>
          <p v-if="a.origin === 'ia' && a.check" class="flex items-start gap-1" :class="a.check.aprovada ? 'text-success' : 'text-danger'" data-test="fotos-conferencia">
            <CheckCircleIcon v-if="a.check.aprovada" class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <ExclamationTriangleIcon v-else class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span class="line-clamp-4" :title="a.check.motivo ?? ''">{{ a.check.aprovada ? 'Conferência ok' : 'Conferência reprovou' }}{{ a.check.motivo ? `: ${a.check.motivo}` : '' }}<template v-if="a.check.delta_e != null"> (dif. de cor {{ a.check.delta_e }})</template><template v-if="a.check.tentativa === 2"> · 2ª tentativa</template></span>
          </p>
          <p class="font-semibold" :class="statusOf(a) === 'aprovada' ? 'text-success' : statusOf(a) === 'reprovada' ? 'text-danger' : 'text-warning'">
            {{ statusOf(a) === 'aprovada' ? 'Selecionada por você' : statusOf(a) === 'reprovada' ? 'Excluída (fora da galeria)' : 'Aguardando sua escolha' }}
          </p>
          <template v-if="a.origin === 'arte' && canEdit">
            <div v-if="editing === a.id" class="space-y-1.5" data-test="fotos-arte-editor">
              <input v-model="artForm.title" class="input h-8 text-[12px] font-semibold" maxlength="50" aria-label="Título da arte" title="Use *palavra* para destacar" />
              <input v-model="artForm.support" class="input h-8 text-[12px]" maxlength="90" aria-label="Frase de apoio da arte" placeholder="Frase de apoio (opcional)" />
              <div v-for="(it, li) in artForm.items" :key="li" class="grid grid-cols-2 gap-1">
                <input v-model="it.text" class="input h-8 text-[12px]" maxlength="60" :aria-label="`Item ${li + 1} da arte`" placeholder="Item" />
                <input v-model="it.detail" class="input h-8 text-[12px]" maxlength="60" :aria-label="`Detalhe do item ${li + 1}`" placeholder="Detalhe" />
              </div>
              <p class="text-[11px] text-ink-3">Dica: *palavra* no título fica na cor de destaque.</p>
              <div class="flex gap-1">
                <button type="button" class="btn-primary h-7 px-2 text-[12px]" :disabled="busy" data-test="fotos-arte-salvar" @click="saveArt(a)">Salvar texto</button>
                <button type="button" class="btn-secondary h-7 px-2 text-[12px]" @click="editing = null">Cancelar</button>
              </div>
            </div>
            <button v-else type="button" class="btn-link p-0 text-[12px]" data-test="fotos-arte-editar" @click="startEdit(a)">Editar texto{{ a.check?.arte?.editado ? ' (editado)' : '' }}</button>
          </template>
        </div>
        <div v-if="canEdit" class="flex flex-wrap items-center gap-1 border-t border-line p-1.5">
          <button v-if="statusOf(a) !== 'aprovada'" type="button" class="btn-primary h-7 px-2 text-[12px]" :disabled="busy" data-test="fotos-aprovar" @click="review(a, 'aprovada')"><CheckIcon class="h-3.5 w-3.5" /> Selecionar</button>
          <button v-if="statusOf(a) !== 'reprovada' && a.origin" type="button" class="btn-secondary h-7 px-2 text-[12px]" :disabled="busy" data-test="fotos-reprovar" @click="review(a, 'reprovada')">Excluir</button>
          <button v-if="a.scene && a.origin !== 'recorte'" type="button" class="btn-secondary h-7 px-2 text-[12px]" :disabled="busy || running" title="Tira esta da galeria e gera outra, com proposta diferente (usa a IA do Lunna)" data-test="fotos-excluir-gerar" @click="replaceNew(a)">Excluir e gerar nova</button>
          <button v-if="a.scene" type="button" class="btn-secondary h-7 px-2 text-[12px]" :disabled="busy || running" title="Gera esta foto de novo (mesma cena)" data-test="fotos-regerar" @click="regenerate(a)"><ArrowPathIcon class="h-3.5 w-3.5" /></button>
          <AiBrands v-if="a.scene && a.origin !== 'recorte'" use="image" small />
          <label class="btn-secondary h-7 cursor-pointer px-2 text-[12px]" title="Trocar por uma foto sua">Trocar<input type="file" accept="image/png,image/jpeg,image/webp" class="hidden" @change="swap(a, $event)" /></label>
          <span class="ml-auto flex">
            <button type="button" class="rounded p-1 text-ink-2 hover:text-primary" :disabled="busy || i === 0" :aria-label="`Usar foto ${i + 1} como capa`" title="Usar como capa" @click="makeCover(a)"><StarIcon class="h-4 w-4" /></button>
            <button type="button" class="rounded p-1 text-ink-2 hover:text-primary disabled:opacity-30" :disabled="busy || i === 0" :aria-label="`Mover foto ${i + 1} para a esquerda`" @click="move(i, -1)"><ArrowLeftIcon class="h-4 w-4" /></button>
            <button type="button" class="rounded p-1 text-ink-2 hover:text-primary disabled:opacity-30" :disabled="busy || i === fotos.length - 1" :aria-label="`Mover foto ${i + 1} para a direita`" @click="move(i, 1)"><ArrowRightIcon class="h-4 w-4" /></button>
            <button type="button" class="rounded p-1 text-ink-2 hover:text-danger" :disabled="busy" :aria-label="`Excluir foto ${i + 1}`" @click="removeFoto(a)"><XMarkIcon class="h-4 w-4" /></button>
          </span>
        </div>
      </div>
    </div>
    <p v-else class="text-[13px] text-ink-3">Nenhuma foto {{ target ? 'desta variação' : 'do produto' }} ainda.</p>

    <div v-if="big !== null" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6" role="dialog" aria-label="Foto ampliada" @click="big = null">
      <img :src="thumbs[big]" alt="Foto ampliada" class="max-h-full max-w-full rounded-panel bg-white object-contain" />
    </div>

    <!-- janela das imagens diferentes por variação (18/12/2026) -->
    <div v-if="planOpen && planMode && hasVariations" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Imagens diferentes por variação" data-test="plano-janela" @keydown.esc="planOpen = false" @click.self="planOpen = false">
      <div class="card flex max-h-full w-full max-w-5xl flex-col">
        <div class="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
          <p class="text-[16px] font-semibold text-ink">Imagens diferentes por variação</p>
          <button type="button" class="rounded p-1 text-ink-2 hover:text-ink" aria-label="Fechar" data-test="plano-fechar" @click="planOpen = false"><XMarkIcon class="h-5 w-5" /></button>
        </div>
        <div class="overflow-y-auto p-5">
          <VariationImagesPlan :product="product" :plan="imagesPlan" :can-edit="canEdit" :running="running" :thumbs="thumbs" :guidance="guidance" @plan="setPlan" @update="emit('update', $event)" @started="planOpen = false" @open="target = $event; planOpen = false" />
        </div>
      </div>
    </div>

    <ImagesConfirmDialog v-if="confirming" title="Gerar fotos" :estimate="estimate" :lines="shared ? ['Imagens iguais em todas as variações'] : []" :busy="busy" @confirm="generate" @close="confirming = false" />

    <!-- "Excluir e gerar nova" (14/12/2026): orientação opcional para a IA -->
    <div v-if="replaceTarget" class="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Excluir e gerar nova" data-test="gerar-nova-dialogo" @click.self="replaceTarget = null">
      <div class="card w-full max-w-md space-y-3 p-5">
        <p class="text-[16px] font-semibold text-ink">Excluir e gerar nova</p>
        <p class="text-[13px] text-ink-2">A imagem sai e a IA faz outra, fugindo da proposta desta. Se quiser, diga o que ficou ruim, o que melhorar ou o que você quer na nova.</p>
        <p v-if="guidance.trim()" class="text-[12px] text-ink-3" data-test="gerar-nova-orientacoes">As orientações para as imagens também valem: “{{ guidance.trim() }}”</p>
        <textarea v-model="replaceNote" rows="4" maxlength="500" class="input h-auto py-2 text-[13px]" placeholder="Ex.: a modelo ficou parecida com a da foto; quero as presilhas espalhadas sobre uma penteadeira, luz natural" data-test="gerar-nova-texto" />
        <div class="flex justify-end gap-2">
          <button type="button" class="btn-secondary" @click="replaceTarget = null">Cancelar</button>
          <button type="button" class="btn-primary" data-test="gerar-nova-confirmar" @click="confirmReplace">Gerar nova</button>
          <AiBrands use="image" />
        </div>
      </div>
    </div>
  </section>
</template>
