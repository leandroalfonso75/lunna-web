<script setup lang="ts">
import AiBrands from '../ui/AiBrands.vue'
import ImageCreditsHint from '../credits/ImageCreditsHint.vue'
import { ArrowPathIcon, ChevronLeftIcon, ChevronRightIcon, CheckCircleIcon, PhotoIcon, StarIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useToast } from '../../composables/useToast'
import { shrinkImage } from '../../lib/imageUpload'
import { apiErrorMessage } from '../../lib/apiErrors'
import { useSessionStore } from '../../stores/session'

/**
 * Curva ABC > Fotos (pedido do usuário em 04/11/2026): gera fotos novas do anúncio pela OpenRouter, a partir das
 * fotos do próprio anúncio (e de anexos opcionais). O usuário seleciona as que quer e publica no anúncio do Mercado
 * Livre (confirmação dupla: muda o anúncio na hora).
 */
// alsoItemIds (Anúncios › Editar, 24/11/2026): outros anúncios selecionados com os mesmos SKUs; as fotos aprovadas vão
// também para eles, depois do anúncio principal.
const props = defineProps<{ itemId: string; title: string; suggestedCount: number; alsoItemIds?: string[] }>()
const emit = defineEmits<{ close: [] }>()

interface Photo { id: number; kind: 'gerada' | 'referencia'; position: number; approved: boolean; rejected?: boolean; ml_picture_id: string | null; cost_usd: number | null; cost_brl?: number | null; model: string | null }
interface Job { id: number; status: 'gerando' | 'pronto' | 'erro' | 'publicado'; count: number; instructions: string | null; error: string | null; publish_error: string | null; published_at: string | null; published_item_id: string | null; created_at: string; cost_usd: number; cost_brl?: number | null; usd_brl?: number | null; usd_brl_date?: string | null; usd_brl_source?: string | null; photos: Photo[] }
interface Alternative { item_id: string; status: string; pictures: number }

const { $api } = useNuxtApp()
const session = useSessionStore()
const toast = useToast()

const loading = ref(true)
const pictures = ref<{ id: string; url: string }[]>([])
const aiConfigured = ref(true)
const job = ref<Job | null>(null)
const images = reactive<Record<number, string>>({})
const form = reactive({ count: Math.min(Math.max(props.suggestedCount, 1), 6), instructions: '', refs: [] as string[], uploads: [] as string[] })
const sending = ref(false)
const publishing = ref(false)
const confirmPublish = ref(false)
// anúncio de catálogo: o ML não deixa trocar as fotos; publica no tradicional do mesmo produto
const catalogListing = ref(false)
const alternatives = ref<Alternative[]>([])
const publishTarget = ref(props.itemId)

// Galeria final (pedido do usuário em 04/11/2026): a ordem das fotos no anúncio, a 1ª é a capa. Tokens "ml:<id>" (foto
// atual do anúncio de destino) e "new:<id>" (imagem gerada aprovada).
const targetPictures = ref<{ id: string; url: string }[]>([])
const order = ref<string[]>([])
const originalCover = ref<string | null>(null)
const checkingCover = ref(false)
const coverWarning = ref<{ token: string; previous: string[]; reasons: string[] } | null>(null)
const coverOk = ref<string | null>(null)
let poll: ReturnType<typeof setInterval> | undefined

// reprovada (25/11/2026) some da tela e da publicação; o custo dela segue no total do pedido
const generated = computed(() => (job.value?.photos ?? []).filter((p) => p.kind === 'gerada' && !p.rejected))
// já publicada = o pedido foi publicado e a imagem tem id no ML (ter id sozinho só quer dizer que subiu)
const isPublished = (p: Photo) => job.value?.status === 'publicado' && !!p.ml_picture_id
const approved = computed(() => generated.value.filter((p) => p.approved && !isPublished(p)))
const query = () => ({ account_id: session.selectedAccountId })

async function load() {
  loading.value = true
  try {
    const res = await $api<{ pictures: { id: string; url: string }[]; jobs: Job[]; ai_configured: boolean; catalog_listing: boolean; alternatives: Alternative[] }>(`/api/items/${props.itemId}/photos`, { query: query() })
    pictures.value = res.pictures
    aiConfigured.value = res.ai_configured
    catalogListing.value = res.catalog_listing
    alternatives.value = res.alternatives ?? []
    publishTarget.value = (res.catalog_listing && res.alternatives?.[0]?.item_id) || props.itemId
    await loadTargetPictures()
    form.refs = res.pictures.map((p) => p.url)
    const last = res.jobs[0]
    if (last && last.status !== 'publicado') setJob(last)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível carregar as fotos do anúncio.'))
  } finally {
    loading.value = false
  }
}

function setJob(j: Job) {
  job.value = j
  for (const p of j.photos.filter((x) => x.kind === 'gerada')) void loadImage(p.id)
  clearInterval(poll)
  if (j.status === 'gerando') poll = setInterval(refresh, 4000)
}

async function refresh() {
  if (!job.value) return
  const res = await $api<{ jobs: Job[] }>(`/api/items/${props.itemId}/photos`, { query: query() }).catch(() => null)
  const j = res?.jobs.find((x) => x.id === job.value?.id)
  if (j) setJob(j)
}

async function loadImage(id: number) {
  if (images[id]) return
  const getBlob = $api as unknown as (path: string, options: Record<string, unknown>) => Promise<Blob>
  const blob = await getBlob(`/api/photo_images/${id}`, { query: query(), responseType: 'blob' }).catch(() => null)
  if (blob) images[id] = URL.createObjectURL(blob)
}

function toggleRef(url: string) {
  form.refs = form.refs.includes(url) ? form.refs.filter((u) => u !== url) : [...form.refs, url]
}

// 13/12/2026: escolher de novo SUBSTITUI os anexos (antes somava: 4 + 4 = 8) e cada foto é reduzida antes de enviar
async function onFiles(e: Event) {
  const files = Array.from((e.target as HTMLInputElement).files ?? []).filter((f) => f.type.startsWith('image/')).slice(0, 4)
  form.uploads = await Promise.all(files.map((f) => shrinkImage(f)))
}

async function generate() {
  sending.value = true
  try {
    const j = await $api<Job>(`/api/items/${props.itemId}/photos`, {
      method: 'POST', query: query(),
      body: { count: form.count, instructions: form.instructions, reference_urls: form.refs, uploads: form.uploads }
    })
    form.uploads = []
    setJob(j)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível pedir a geração.'))
  } finally {
    sending.value = false
  }
}

async function approve(p: Photo) {
  const next = !p.approved
  try {
    await $api(`/api/photo_images/${p.id}`, { method: 'PATCH', query: query(), body: { approved: next } })
    p.approved = next
    confirmPublish.value = false
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível salvar a aprovação.'))
  }
}

/** Custos em R$ pela cotação do dia que a API manda (pedido do usuário em 25/11/2026); sem cotação, em US$. */
const brlFormat = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
function money(brl: number | null | undefined, usd: number | null | undefined) {
  if (brl !== null && brl !== undefined) return brlFormat.format(brl)
  return usd !== null && usd !== undefined ? `US$ ${usd.toFixed(3)}` : ''
}
function moneyTitle(usd: number | null | undefined, model?: string | null) {
  const rate = job.value?.usd_brl
  const day = job.value?.usd_brl_date ? new Date(`${job.value.usd_brl_date}T12:00:00`).toLocaleDateString('pt-BR') : ''
  const parts = [usd !== null && usd !== undefined ? `US$ ${usd.toFixed(3)}` : '', rate ? `cotação US$ 1 = ${brlFormat.format(rate)}${day ? ` (${job.value?.usd_brl_source ?? 'PTAX'} de ${day})` : ''}` : '', model ?? '']
  return parts.filter(Boolean).join(' · ')
}

// Reprovar (pedido do usuário em 25/11/2026): avisa que a geração já foi paga; "Excluir mesmo assim" tira a imagem da
// tela (e da ordem), "Manter imagem e Selecionar" seleciona.
const rejecting = ref<Photo | null>(null)
const rejectBusy = ref(false)

async function confirmReject() {
  const p = rejecting.value
  if (!p) return
  rejectBusy.value = true
  try {
    await $api(`/api/photo_images/${p.id}`, { method: 'DELETE', query: query() })
    p.approved = false
    p.rejected = true
    confirmPublish.value = false
    rejecting.value = null
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível excluir a imagem.'))
  } finally {
    rejectBusy.value = false
  }
}

// "Excluir e gerar nova" (14/12/2026): tira esta e pede outra no mesmo pedido, que foge da proposta dela
const replacing = ref<number | null>(null)
const replaceTarget = ref<Photo | null>(null)
const replaceNote = ref('')
function replaceNew(p: Photo) { replaceTarget.value = p; replaceNote.value = '' }
async function confirmReplace() {
  const p = replaceTarget.value
  replaceTarget.value = null
  if (!p) return
  replacing.value = p.id
  try {
    const j = await $api<Job>(`/api/photo_images/${p.id}/replace`, { method: 'POST', query: query(), body: { note: replaceNote.value.trim() } })
    setJob(j)
    confirmPublish.value = false
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível gerar outra.'))
  } finally {
    replacing.value = null
  }
}

// Baixar todas (14/12/2026): um .zip com as imagens geradas (as excluídas ficam de fora)
const zipping = ref(false)
async function downloadAll() {
  if (!job.value) return
  zipping.value = true
  try {
    const getBlob = $api as unknown as (path: string, options: Record<string, unknown>) => Promise<Blob>
    const blob = await getBlob(`/api/photo_jobs/${job.value.id}/download`, { query: query(), responseType: 'blob' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${props.itemId}-imagens-ia.zip`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível baixar as imagens.'))
  } finally {
    zipping.value = false
  }
}

// Excluir antes de publicar (14/12/2026): foto atual do anúncio sai da galeria; nova volta a "não selecionada"
const removed = ref<string[]>([])
async function removeFromGallery(token: string) {
  if (order.value.length <= 1) { toast.error('O anúncio precisa de ao menos uma foto.'); return }
  confirmPublish.value = false
  if (token.startsWith('ml:')) {
    removed.value = [...removed.value, token]
    const previous = [...order.value]
    order.value = order.value.filter((t) => t !== token)
    if (previous[0] === token) void checkCover(previous)
    return
  }
  const p = generated.value.find((x) => `new:${x.id}` === token)
  if (p?.approved) await approve(p)
}

async function keepAndApprove() {
  const p = rejecting.value
  rejecting.value = null
  if (p && !p.approved) await approve(p)
}

async function loadTargetPictures() {
  const res = await $api<{ pictures: { id: string; url: string }[] }>(`/api/items/${publishTarget.value}/photos`, { query: query() }).catch(() => null)
  targetPictures.value = res?.pictures ?? []
  originalCover.value = targetPictures.value[0] ? `ml:${targetPictures.value[0].id}` : null
  removed.value = []
  order.value = [...targetPictures.value.map((p) => `ml:${p.id}`), ...approved.value.map((p) => `new:${p.id}`)]
  coverOk.value = null
}

// aprovou/reprovou: a nova entra no fim, a reprovada sai; o resto da ordem fica como o usuário deixou
watch(() => approved.value.map((p) => p.id).join(','), () => {
  const fresh = approved.value.map((p) => `new:${p.id}`)
  order.value = [...order.value.filter((t) => (t.startsWith('ml:') && !removed.value.includes(t)) || fresh.includes(t)), ...fresh.filter((t) => !order.value.includes(t))]
})
watch(publishTarget, () => void loadTargetPictures())

function thumb(token: string) {
  if (token.startsWith('new:')) return images[Number(token.slice(4))] ?? ''
  return targetPictures.value.find((p) => `ml:${p.id}` === token)?.url ?? ''
}

function move(index: number, delta: number) {
  moveTo(index, index + delta)
}

/** Leva a foto da posição `from` para a posição `to` (setas e arrastar). Mexeu na capa: confere a nova. */
function moveTo(from: number, to: number) {
  if (from === to || to < 0 || to >= order.value.length || from < 0 || from >= order.value.length) return
  const previous = [...order.value]
  const next = [...order.value]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item as string)
  order.value = next
  confirmPublish.value = false
  if (to === 0 || from === 0) void checkCover(previous)
}

// Arrastar para mudar a ordem (pedido do usuário em 25/11/2026): solta a foto na posição de outra.
const dragFrom = ref<number | null>(null)
const dragOver = ref<number | null>(null)
function onDragStart(i: number, e: DragEvent) {
  dragFrom.value = i
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', String(i))
  }
}
function onDrop(i: number) {
  if (dragFrom.value !== null) moveTo(dragFrom.value, i)
  dragFrom.value = null
  dragOver.value = null
}
function onDragEnd() {
  dragFrom.value = null
  dragOver.value = null
}

function makeCover(index: number) {
  if (index === 0) return
  const previous = [...order.value]
  const next = [...order.value]
  const [item] = next.splice(index, 1)
  order.value = [item as string, ...next]
  confirmPublish.value = false
  void checkCover(previous)
}

/** Capa nova (diferente da atual do anúncio): confere pela IA se segue o padrão do ML; fora dele, avisa. */
async function checkCover(previous: string[]) {
  const token = order.value[0]
  coverOk.value = null
  if (!token || token === originalCover.value || !job.value) return
  checkingCover.value = true
  try {
    const res = await $api<{ ok: boolean; reasons: string[] }>(`/api/photo_jobs/${job.value.id}/check_cover`, {
      method: 'POST', query: query(), body: { ref: token, item_id: publishTarget.value }
    })
    if (order.value[0] !== token) return
    if (res.ok) coverOk.value = token
    else coverWarning.value = { token, previous, reasons: res.reasons }
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível conferir a capa agora.'))
  } finally {
    checkingCover.value = false
  }
}

function cancelCover() {
  if (coverWarning.value) order.value = coverWarning.value.previous
  coverWarning.value = null
}

/** "Publicar mesmo assim" no aviso da capa: é a confirmação; publica direto. */
async function publishAnyway() {
  coverWarning.value = null
  confirmPublish.value = true
  await publish()
}

async function publish() {
  if (!job.value) return
  if (!confirmPublish.value) {
    confirmPublish.value = true
    return
  }
  publishing.value = true
  try {
    const jobId = job.value.id
    const res = await $api<{ message: string; job: Job }>(`/api/photo_jobs/${jobId}/publish`, {
      method: 'POST', query: query(), body: { confirm: true, target_item_id: publishTarget.value, order: order.value, remove: removed.value }
    })
    toast.success(res.message)
    const others = (props.alsoItemIds ?? []).filter((id) => id !== publishTarget.value)
    const failed: string[] = []
    for (const id of others) {
      try {
        await $api(`/api/photo_jobs/${jobId}/publish`, { method: 'POST', query: query(), body: { confirm: true, target_item_id: id, order: order.value } })
      } catch (err) {
        failed.push(`${id}: ${apiErrorMessage(err, 'recusado pelo Mercado Livre')}`)
      }
    }
    if (others.length) {
      if (failed.length) toast.error(`Fotos publicadas em ${others.length - failed.length} de ${others.length} outro(s) anúncio(s). ${failed.join(' · ')}`)
      else toast.success(`As mesmas fotos foram publicadas também em ${others.length} outro(s) anúncio(s) do mesmo SKU.`)
    }
    job.value = res.job
  } catch (err) {
    toast.error(apiErrorMessage(err, 'O Mercado Livre não aceitou a publicação.'))
  } finally {
    publishing.value = false
    confirmPublish.value = false
  }
}

// "Adicionar foto" (pedido do usuário em 25/11/2026): gera mais uma imagem no mesmo pedido (mesmas referências e
// instruções), até 10; a tela volta a acompanhar a geração.
const MAX_PHOTOS = 10
const adding = ref(false)
const canAdd = computed(() => !!job.value && session.isAdmin && (job.value.status === 'pronto' || job.value.status === 'erro') && job.value.count < MAX_PHOTOS)

async function addPhoto() {
  if (!job.value) return
  adding.value = true
  try {
    const j = await $api<Job>(`/api/photo_jobs/${job.value.id}/add_photo`, { method: 'POST', query: query() })
    confirmPublish.value = false
    setJob(j)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível pedir mais uma imagem.'))
  } finally {
    adding.value = false
  }
}

function newRequest() {
  job.value = null
  confirmPublish.value = false
}

onMounted(load)
onBeforeUnmount(() => {
  clearInterval(poll)
  Object.values(images).forEach((u) => URL.revokeObjectURL(u))
})
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" role="dialog" aria-modal="true" data-test="gerar-fotos" @click.self="emit('close')">
    <div class="card my-6 w-full max-w-4xl space-y-4 p-5">
      <header class="flex items-start gap-3">
        <PhotoIcon class="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
        <div class="min-w-0 flex-1">
          <p class="text-[17px] font-semibold text-ink">Gerar fotos para o anúncio</p>
          <p class="truncate text-[13px] text-ink-3">{{ itemId }} · {{ title }}</p>
        </div>
        <button type="button" class="btn-link" aria-label="Fechar" @click="emit('close')"><XMarkIcon class="h-5 w-5" /></button>
      </header>

      <p v-if="loading" class="text-ink-3">Carregando as fotos do anúncio…</p>

      <p v-else-if="!aiConfigured" class="rounded-card border border-warning bg-warning-soft p-3 text-[13px] text-ink">
        A IA está indisponível no momento; o administrador do Lunna foi avisado.
      </p>

      <!-- pedido -->
      <template v-else-if="!job">
        <div>
          <p class="mb-1 text-[13px] font-semibold text-ink">Fotos de referência (do próprio anúncio)</p>
          <p class="mb-2 text-[12px] text-ink-3">A IA usa estas fotos para manter o produto igual ao real. Clique para tirar ou pôr.</p>
          <div class="flex flex-wrap gap-2">
            <button
              v-for="p in pictures"
              :key="p.id"
              type="button"
              class="relative h-20 w-20 overflow-hidden rounded border-2"
              :class="form.refs.includes(p.url) ? 'border-primary' : 'border-line opacity-40'"
              @click="toggleRef(p.url)"
            >
              <img :src="p.url" alt="" class="h-full w-full object-cover" loading="lazy" />
              <CheckCircleIcon v-if="form.refs.includes(p.url)" class="absolute right-0.5 top-0.5 h-5 w-5 rounded-full bg-white text-primary" />
            </button>
            <p v-if="!pictures.length" class="text-[12px] text-ink-3">O anúncio não tem fotos; anexe ao menos uma referência.</p>
          </div>
        </div>
        <div class="grid gap-3 md:grid-cols-[160px_1fr]">
          <label class="text-[13px]">
            <span class="mb-1 block font-semibold text-ink">Quantas imagens</span>
            <input v-model.number="form.count" type="number" min="1" max="6" class="input" data-test="fotos-quantidade" />
            <span class="mt-1 block text-[11px] text-ink-3">até 6 por pedido</span>
          </label>
          <label class="text-[13px]">
            <span class="mb-1 block font-semibold text-ink">O que você quer nas fotos (opcional)</span>
            <textarea v-model="form.instructions" rows="3" class="input h-auto py-2" placeholder="Ex.: uma foto com o produto em uso no banheiro, outra mostrando o kit completo." />
          </label>
        </div>
        <label class="block text-[13px]">
          <span class="mb-1 block font-semibold text-ink">Anexar outras referências (opcional)</span>
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple class="text-[12px]" @change="onFiles" />
          <span v-if="form.uploads.length" class="ml-2 text-[12px] text-ink-3">{{ form.uploads.length }} anexo(s)</span>
        </label>
        <div class="flex items-center gap-2">
          <button type="button" class="btn-primary h-9" :disabled="sending || !session.isAdmin || (!form.refs.length && !form.uploads.length) || form.count < 1 || form.count > 6" data-test="fotos-gerar" @click="generate">
            {{ sending ? 'Enviando…' : `Gerar ${form.count} imagem(ns)` }}
          </button>
          <AiBrands use="image" />
          <ImageCreditsHint :need="form.count" />
          <span v-if="!session.isAdmin" class="text-[12px] text-ink-3">Só administradores geram e publicam fotos.</span>
          <span v-else class="text-[12px] text-ink-3">Usa a IA do Lunna. Nada vai para o Mercado Livre sem você publicar.</span>
        </div>
      </template>

      <!-- resultado -->
      <template v-else>
        <div class="flex flex-wrap items-center gap-2 text-[13px]">
          <span v-if="job.status === 'gerando'" class="flex items-center gap-1 text-ink-2"><ArrowPathIcon class="h-4 w-4 animate-spin" /> Gerando {{ generated.length }} de {{ job.count }}… (cada imagem leva até 40 s)</span>
          <span v-else-if="job.status === 'publicado'" class="font-semibold text-success">Publicadas no anúncio {{ job.published_item_id ?? itemId }} em {{ new Date(job.published_at ?? '').toLocaleString('pt-BR') }}.</span>
          <span v-else class="text-ink-2">Escolha as que quer publicar.</span>
          <span v-if="job.cost_usd" class="text-ink-3" :title="moneyTitle(job.cost_usd)" data-test="fotos-custo">· custo da geração: {{ money(job.cost_brl, job.cost_usd) }}<template v-if="job.usd_brl"> (dólar a {{ brlFormat.format(job.usd_brl) }}{{ job.usd_brl_date ? `, PTAX de ${new Date(`${job.usd_brl_date}T12:00:00`).toLocaleDateString('pt-BR')}` : '' }})</template></span>
          <button v-if="generated.length && job.status !== 'gerando'" type="button" class="btn-secondary h-8 px-3 text-[13px]" :disabled="zipping" data-test="fotos-baixar-todas" @click="downloadAll">{{ zipping ? 'Preparando…' : 'Baixar todas (.zip)' }}</button>
          <button
            v-if="canAdd"
            type="button"
            class="btn-secondary ml-auto h-8 px-3 text-[13px]"
            :disabled="adding"
            title="Gera mais uma imagem neste pedido, com as mesmas referências (usa a IA do Lunna)"
            data-test="fotos-adicionar"
            @click="addPhoto"
          >
            {{ adding ? 'Pedindo…' : '+ Adicionar foto' }}
          </button>
          <AiBrands v-if="canAdd" use="image" />
          <button type="button" class="btn-link" :class="canAdd ? '' : 'ml-auto'" @click="newRequest">Novo pedido</button>
        </div>
        <p v-if="job.error" class="rounded-card bg-danger-soft p-2 text-[13px] text-danger">{{ job.error }}</p>
        <p v-if="job.publish_error" class="rounded-card bg-danger-soft p-2 text-[13px] text-danger">{{ job.publish_error }}</p>
        <div class="grid grid-cols-2 gap-3 md:grid-cols-3">
          <figure v-for="p in generated" :key="p.id" class="overflow-hidden rounded-card border-2" :class="p.approved ? 'border-success' : 'border-line'" data-test="foto-gerada">
            <img v-if="images[p.id]" :src="images[p.id]" alt="" class="aspect-square w-full object-cover" />
            <div v-else class="aspect-square w-full animate-pulse bg-surface-2" />
            <figcaption class="flex items-center gap-2 p-2 text-[12px]">
              <span v-if="isPublished(p)" class="font-semibold text-success">Publicada</span>
              <template v-else-if="session.isAdmin">
                <button type="button" :class="p.approved ? 'btn-primary' : 'btn-secondary'" class="h-7 px-2 text-[12px]" data-test="foto-aprovar" @click="approve(p)">
                  {{ p.approved ? '✓ Selecionada' : 'Selecionar' }}
                </button>
                <button type="button" class="btn-secondary h-7 px-2 text-[12px] text-danger" data-test="foto-reprovar" @click="rejecting = p">Excluir</button>
                <button type="button" class="btn-secondary h-7 px-2 text-[12px]" :disabled="replacing === p.id || job?.status === 'gerando'" title="Tira esta e gera outra com proposta diferente (usa a IA do Lunna)" data-test="foto-excluir-gerar" @click="replaceNew(p)">{{ replacing === p.id ? 'Pedindo…' : 'Excluir e gerar nova' }}</button>
                <AiBrands use="image" small />
              </template>
              <span v-if="p.cost_usd !== null" class="text-ink-3" :title="moneyTitle(p.cost_usd, p.model)" data-test="foto-custo">{{ money(p.cost_brl, p.cost_usd) }}</span>
              <a v-if="images[p.id]" :href="images[p.id]" :download="`${itemId}-${p.position + 1}.png`" class="btn-link ml-auto">Baixar</a>
            </figcaption>
          </figure>
        </div>
        <p v-if="catalogListing" class="rounded-card border border-warning bg-warning-soft p-2 text-[13px] text-ink" data-test="fotos-catalogo">
          {{ itemId }} é <strong>anúncio de catálogo</strong>: o Mercado Livre mostra as fotos do produto do catálogo e não deixa trocá-las.
          <template v-if="alternatives.length">As fotos vão para o anúncio tradicional do mesmo produto, escolhido abaixo.</template>
          <template v-else>Não há anúncio tradicional deste produto para receber as fotos; você pode baixá-las.</template>
        </p>
        <div v-if="session.isAdmin && job.status !== 'gerando' && job.status !== 'publicado' && approved.length && (!catalogListing || alternatives.length)" class="space-y-2 border-t border-line pt-3" data-test="fotos-ordem">
          <p class="text-[13px] font-semibold text-ink">
            Ordem das fotos no anúncio {{ publishTarget }}
            <span class="font-normal text-ink-3">· a 1ª é a capa; arraste as fotos, use as setas ou "Tornar capa" ({{ order.length }} de 10)</span>
          </p>
          <ol class="flex gap-2 overflow-x-auto pb-1">
            <li
              v-for="(t, i) in order"
              :key="t"
              draggable="true"
              class="w-28 shrink-0 cursor-grab overflow-hidden rounded-card border-2 transition active:cursor-grabbing"
              :class="[i === 0 ? 'border-primary' : 'border-line', dragFrom === i ? 'opacity-40' : '', dragOver === i && dragFrom !== null && dragFrom !== i ? 'ring-2 ring-primary ring-offset-2' : '']"
              data-test="fotos-ordem-item"
              @dragstart="onDragStart(i, $event)"
              @dragover.prevent="dragOver = i"
              @drop.prevent="onDrop(i)"
              @dragend="onDragEnd"
            >
              <div class="relative">
                <img v-if="thumb(t)" :src="thumb(t)" alt="" draggable="false" class="pointer-events-none aspect-square w-full object-cover" />
                <div v-else class="aspect-square w-full animate-pulse bg-surface-2" />
                <span class="absolute left-1 top-1 rounded-full bg-black/60 px-1.5 text-[11px] font-bold text-white">{{ i + 1 }}</span>
                <span v-if="i === 0" class="absolute right-1 top-1 rounded-full bg-primary px-1.5 text-[10px] font-bold text-white">CAPA</span>
                <span v-if="t.startsWith('new:')" class="absolute bottom-1 left-1 rounded-full bg-success px-1.5 text-[10px] font-bold text-white">NOVA</span>
              </div>
              <div class="flex items-center justify-between p-1">
                <button type="button" class="btn-link p-0.5" :disabled="i === 0" aria-label="Mover para a esquerda" @click="move(i, -1)"><ChevronLeftIcon class="h-4 w-4" /></button>
                <button v-if="i !== 0" type="button" class="btn-link p-0.5 text-[11px]" data-test="fotos-tornar-capa" @click="makeCover(i)"><StarIcon class="inline h-3.5 w-3.5" /> Capa</button>
                <button type="button" class="btn-link p-0.5 text-[11px] text-danger" :aria-label="t.startsWith('ml:') ? 'Excluir esta foto do anúncio' : 'Tirar esta imagem nova'" data-test="fotos-ordem-excluir" @click="removeFromGallery(t)">Excluir</button>
                <button type="button" class="btn-link p-0.5" :disabled="i === order.length - 1" aria-label="Mover para a direita" @click="move(i, 1)"><ChevronRightIcon class="h-4 w-4" /></button>
              </div>
            </li>
          </ol>
          <p v-if="checkingCover" class="flex items-center gap-1 text-[12px] text-ink-3"><ArrowPathIcon class="h-4 w-4 animate-spin" /> Conferindo se a nova capa segue o padrão do Mercado Livre…</p>
          <p v-else-if="coverOk && order[0] === coverOk" class="text-[12px] font-semibold text-success">A nova capa segue o padrão do Mercado Livre (fundo branco, sem texto).</p>
          <p v-if="order.length > 10" class="text-[12px] text-danger">O Mercado Livre aceita até 10 fotos: as que passarem do limite ficam de fora.</p>
        </div>
        <div v-if="rejecting" class="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true" data-test="reprovar-aviso" @click.self="rejectBusy || (rejecting = null)">
          <div class="card max-w-md space-y-3 p-5">
            <p class="text-[16px] font-semibold text-danger">Excluir esta imagem?</p>
            <img v-if="images[rejecting.id]" :src="images[rejecting.id]" alt="" class="mx-auto h-40 w-40 rounded object-cover" />
            <p class="text-[13px] text-ink">
              A exclusão da imagem não exime do pagamento de sua geração<template v-if="rejecting.cost_usd !== null"> ({{ money(rejecting.cost_brl, rejecting.cost_usd) }})</template>:
              o custo já foi contado e continua no total do pedido.
            </p>
            <div class="flex flex-wrap justify-end gap-2">
              <button type="button" class="btn-secondary h-9" :disabled="rejectBusy" data-test="reprovar-manter" @click="keepAndApprove">Manter imagem e Selecionar</button>
              <button type="button" class="btn-danger h-9" :disabled="rejectBusy" data-test="reprovar-excluir" @click="confirmReject">{{ rejectBusy ? 'Excluindo…' : 'Excluir mesmo assim' }}</button>
            </div>
          </div>
        </div>
        <div v-if="coverWarning" class="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="alertdialog" aria-modal="true" data-test="capa-aviso">
          <div class="card max-w-md space-y-3 p-5">
            <p class="text-[16px] font-semibold text-danger">Capa fora dos padrões do Mercado Livre</p>
            <img v-if="thumb(coverWarning.token)" :src="thumb(coverWarning.token)" alt="" class="mx-auto h-40 w-40 rounded object-cover" />
            <p class="text-[13px] text-ink">A imagem escolhida para capa está fora dos padrões do Mercado Livre e o anúncio pode ser barrado:</p>
            <ul class="list-disc pl-5 text-[13px] text-ink-2">
              <li v-for="(r, k) in coverWarning.reasons" :key="k">{{ r }}</li>
            </ul>
            <div class="flex justify-end gap-2">
              <button type="button" class="btn-secondary h-9" data-test="capa-cancelar" @click="cancelCover">Cancelar</button>
              <button type="button" class="btn-danger h-9" :disabled="publishing" data-test="capa-publicar-mesmo-assim" @click="publishAnyway">Publicar mesmo assim</button>
            </div>
          </div>
        </div>
        <div v-if="session.isAdmin && job.status !== 'gerando' && (!catalogListing || alternatives.length)" class="flex flex-wrap items-center gap-2 border-t border-line pt-3">
          <label v-if="alternatives.length" class="flex items-center gap-2 text-[13px]">
            <span class="text-ink-2">Publicar em</span>
            <select v-model="publishTarget" class="input h-9 w-auto" data-test="fotos-destino" @change="confirmPublish = false">
              <option v-for="a in alternatives" :key="a.item_id" :value="a.item_id">{{ a.item_id }} (tradicional, {{ a.pictures }} fotos)</option>
            </select>
          </label>
          <button type="button" :class="confirmPublish ? 'btn-danger' : 'btn-primary'" class="h-9" :disabled="publishing || !approved.length" data-test="fotos-publicar" @click="publish">
            {{ publishing ? 'Publicando…' : confirmPublish ? `Confirmar: publicar ${approved.length} em ${publishTarget}` : `Publicar ${approved.length} imagem(ns) no anúncio ${publishTarget}` }}<template v-if="alsoItemIds?.length && !publishing"> e em mais {{ alsoItemIds.length }}</template>
          </button>
          <span v-if="alsoItemIds?.length" class="w-full text-[12px] text-ink-2" data-test="fotos-outros">Também em: {{ alsoItemIds.join(', ') }} (mesmo SKU).</span>
          <span v-if="confirmPublish" class="text-[12px] text-danger">A galeria do anúncio no Mercado Livre muda na hora, na ordem acima. Clique de novo para confirmar.</span>
          <span v-else class="text-[12px] text-ink-3">{{ removed.length ? `${removed.length} foto(s) atual(is) sai(em) do anúncio; ` : 'As fotos atuais do anúncio continuam; ' }}a ordem e a capa são as que estão acima.</span>
        </div>
      </template>
    </div>
  
    <!-- "Excluir e gerar nova" (14/12/2026): orientação opcional para a IA -->
    <div v-if="replaceTarget" class="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Excluir e gerar nova" data-test="gerar-nova-dialogo" @click.self="replaceTarget = null">
      <div class="card w-full max-w-md space-y-3 p-5">
        <p class="text-[16px] font-semibold text-ink">Excluir e gerar nova</p>
        <p class="text-[13px] text-ink-2">A imagem sai e a IA faz outra, fugindo da proposta desta. Se quiser, diga o que ficou ruim, o que melhorar ou o que você quer na nova.</p>
        <textarea v-model="replaceNote" rows="4" maxlength="500" class="input h-auto py-2 text-[13px]" placeholder="Ex.: a modelo ficou parecida com a da foto; quero as presilhas espalhadas sobre uma penteadeira, luz natural" data-test="gerar-nova-texto" />
        <div class="flex justify-end gap-2">
          <button type="button" class="btn-secondary" @click="replaceTarget = null">Cancelar</button>
          <button type="button" class="btn-primary" data-test="gerar-nova-confirmar" @click="confirmReplace">Gerar nova</button>
          <AiBrands use="image" />
        </div>
      </div>
    </div>
  </div>
</template>
