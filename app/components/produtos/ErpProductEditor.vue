<script setup lang="ts">
import { useSessionStore } from '../../stores/session'
import { shrinkImage } from '../../lib/imageUpload'
import { ArrowLeftIcon, ArrowRightIcon, CheckCircleIcon, ExclamationTriangleIcon, NoSymbolIcon, PhotoIcon, PlusIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, reactive, ref } from 'vue'
import { useErpName } from '../../composables/useErpName'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { buildErpEditBody, isEmptyEditBody, type Asset, type ErpCatalogProduct, type ErpEditChange, type ErpEditResult, catalogClient } from '../../lib/catalogProducts'
import SkuPicker from './SkuPicker.vue'

/**
 * Edição da ficha vinda do ERP (28/11/2026). Dois jeitos de salvar:
 * - "Salvar apenas no Lunna": grava aqui e marca os campos como ajustados no Lunna (a atualização automática e o
 *   "Reimportar" não os sobrescrevem; a ficha mostra a diferença com a opção de voltar ao valor do ERP);
 * - "Salvar no Lunna e {ERP}": antes mostra o que vai e o que não pode ir ao ERP; só envia depois da confirmação. Se o
 *   ERP recusar, fica salvo no Lunna e a tela diz o que não foi.
 * Custo PEPS, histórico de entradas e estoque do kit não são editáveis.
 */
const props = defineProps<{ product: ErpCatalogProduct; thumbs: Record<number, string> }>()
const emit = defineEmits<{ saved: [ErpCatalogProduct]; cancel: []; thumb: [id: number, url: string] }>()

const { $api } = useNuxtApp()
const client = catalogClient($api as never)
const toast = useToast()
const { name: erp } = useErpName()

const draft = reactive<ErpCatalogProduct>(JSON.parse(JSON.stringify(props.product)))
const fotos = ref<Asset[]>(props.product.assets.filter((a) => a.kind === 'foto').sort((a, b) => a.position - b.position || a.id - b.id))
const added = ref<number[]>([])
const busy = ref(false)
const uploading = ref(0)
const preview = ref<ErpEditChange[] | null>(null)
const outcome = ref<ErpEditResult['erp'] | null>(null)

type Input = { key: string; label: string; type?: 'text' | 'number' | 'textarea' | 'bool' | 'origin'; step?: string; hint?: string; wide?: boolean }
/** Produto criado no Lunna (ainda fora do ERP): salva só no Lunna e o estoque/custo são editáveis aqui (11/12/2026). */
const lunnaOnly = computed(() => (props.product as unknown as { source?: string }).source === 'lunna')
const BASE_GROUPS: { title: string; fields: Input[] }[] = [
  { title: 'Identificação', fields: [
    { key: 'name', label: 'Nome', wide: true }, { key: 'sku', label: 'SKU' }, { key: 'gtin', label: 'GTIN / EAN' }, { key: 'unit', label: 'Unidade' },
    { key: 'brand', label: 'Marca' }, { key: 'category', label: 'Categoria' }, { key: 'supplier', label: 'Fornecedor' }, { key: 'warranty', label: 'Garantia' }
  ] },
  { title: 'Preço e estoque', fields: [
    { key: 'price', label: 'Preço de venda (R$)', type: 'number', step: '0.01' }, { key: 'stock_control', label: 'Controla estoque', type: 'bool' },
    { key: 'min_stock', label: 'Estoque mínimo', type: 'number', step: 'any' }, { key: 'max_stock', label: 'Estoque máximo', type: 'number', step: 'any' },
    { key: 'location', label: 'Localização' }, { key: 'preparation_days', label: 'Dias para preparar', type: 'number', step: '1' }
  ] },
  { title: 'Fiscal', fields: [{ key: 'ncm', label: 'NCM' }, { key: 'cest', label: 'CEST' }, { key: 'icms_origin', label: 'Origem', type: 'origin' }] },
  { title: 'Peso e embalagem', fields: [
    { key: 'weight_net', label: 'Peso líquido (kg)', type: 'number', step: 'any' }, { key: 'weight_gross', label: 'Peso bruto (kg)', type: 'number', step: 'any' },
    { key: 'package_width', label: 'Largura (cm)', type: 'number', step: '1' }, { key: 'package_height', label: 'Altura (cm)', type: 'number', step: '1' },
    { key: 'package_length', label: 'Comprimento (cm)', type: 'number', step: '1' }
  ] },
  { title: 'SEO e vídeo', fields: [
    { key: 'seo_title', label: 'Título SEO', wide: true }, { key: 'seo_description', label: 'Descrição SEO', type: 'textarea', wide: true },
    { key: 'keywords', label: 'Palavras-chave', hint: 'separadas por vírgula', wide: true }, { key: 'video_url', label: 'Vídeo (link)', wide: true }
  ] },
  { title: 'Descrição e observações', fields: [{ key: 'description', label: 'Descrição', type: 'textarea', wide: true }, { key: 'notes', label: 'Observações', type: 'textarea', wide: true }] }
]
// custo e estoque controlados no Lunna (14/12/2026): mudam só por "Lançar estoque" (histórico e PEPS), não aqui
const ledgerMode = computed(() => useSessionStore().mlAccounts.some((a) => a.cost_source === 'lunna'))
const GROUPS = computed(() => lunnaOnly.value && !ledgerMode.value
  ? [{ title: 'Estoque e custo no Lunna', fields: [{ key: 'initial_stock', label: 'Estoque (unidades)', type: 'number', step: '1', hint: 'Usado no Anunciar enquanto o produto não está no ERP.' }, { key: 'cost_price', label: 'Custo (R$)', type: 'number', step: '0.01' }] as Input[] }, ...BASE_GROUPS]
  : BASE_GROUPS)
const ORIGINS = [
  [0, '0 · Nacional'], [1, '1 · Estrangeira (importação direta)'], [2, '2 · Estrangeira (mercado interno)'], [3, '3 · Nacional, conteúdo importado > 40%'],
  [4, '4 · Nacional (processos básicos)'], [5, '5 · Nacional, conteúdo importado ≤ 40%'], [6, '6 · Estrangeira sem similar (importação direta)'],
  [7, '7 · Estrangeira sem similar (mercado interno)'], [8, '8 · Nacional, conteúdo importado > 70%']
] as const
const model = draft as unknown as Record<string, unknown>
const overridden = (key: string) => key in (props.product.local_overrides ?? {})

const body = computed(() => buildErpEditBody(props.product, draft, fotos.value.map((a) => a.id), added.value))
const dirty = computed(() => !isEmptyEditBody(body.value))
const varSku = (key: string | null) => draft.variations.find((v) => v.key === key)?.sku

function move(i: number, d: number) {
  const j = i + d
  if (j < 0 || j >= fotos.value.length) return
  const list = [...fotos.value]
  ;[list[i], list[j]] = [list[j]!, list[i]!]
  fotos.value = list
}
const removePhoto = (id: number) => { fotos.value = fotos.value.filter((a) => a.id !== id) }

// fotos reduzidas antes de enviar (13/12/2026: foto grande de celular era barrada pelo servidor)
const readAsDataUrl = (f: File) => shrinkImage(f)
async function addFiles(ev: Event) {
  const input = ev.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  for (const f of files) {
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) { toast.error(`${f.name}: envie PNG, JPG ou WEBP.`); continue }
    uploading.value++
    try {
      const asset = await client.addPhoto(draft.id, await readAsDataUrl(f), f.name)
      added.value.push(asset.id)
      fotos.value = [...fotos.value, asset]
      client.assetBlob(asset.id).then((b) => emit('thumb', asset.id, URL.createObjectURL(b))).catch(() => {})
    } catch (e) {
      toast.error(apiErrorMessage(e, `Não foi possível adicionar ${f.name}.`))
    } finally {
      uploading.value--
    }
  }
}

/** Cancelar: as fotos novas já subiram (para mostrar a prévia otimizada) e são apagadas; nada mais muda. */
async function cancel() {
  if (busy.value) return
  await Promise.allSettled(added.value.map((id) => client.removeAsset(id)))
  emit('cancel')
}

async function saveLunna() {
  if (!dirty.value || busy.value) return
  busy.value = true
  try {
    const r = await client.erpEdit(draft.id, body.value, 'lunna')
    toast.success(lunnaOnly.value
      ? `Salvo no Lunna (${r.changes.length} ${r.changes.length === 1 ? 'alteração' : 'alterações'}).`
      : `Salvo apenas no Lunna (${r.changes.length} ${r.changes.length === 1 ? 'alteração' : 'alterações'}). Fica marcado como ajustado no Lunna; o ${erp.value} não muda.`)
    emit('saved', r.product)
  } catch (e) {
    toast.error(apiErrorMessage(e, 'Não foi possível salvar.'))
  } finally {
    busy.value = false
  }
}

/** "Salvar no Lunna e ERP": primeiro a prévia (nada é gravado), depois a confirmação envia. */
async function askErp() {
  if (!dirty.value || busy.value) return
  busy.value = true
  try {
    preview.value = (await client.erpEdit(draft.id, body.value, 'erp', true)).changes
    outcome.value = null
  } catch (e) {
    toast.error(apiErrorMessage(e, 'Não foi possível preparar o envio.'))
  } finally {
    busy.value = false
  }
}
const sendable = computed(() => (preview.value ?? []).filter((c) => c.erp))
const notSendable = computed(() => (preview.value ?? []).filter((c) => !c.erp))
const failed = computed(() => (outcome.value?.results ?? []).filter((r) => !r.ok))
const savedProduct = ref<ErpCatalogProduct | null>(null)

async function confirmErp() {
  if (busy.value) return
  busy.value = true
  try {
    const r = await client.erpEdit(draft.id, body.value, 'erp')
    savedProduct.value = r.product
    outcome.value = r.erp
    if (!failed.value.length && !(r.erp?.not_sent.length)) {
      toast.success(`Salvo no Lunna e no ${erp.value}.`)
      preview.value = null
      emit('saved', r.product)
    }
  } catch (e) {
    toast.error(apiErrorMessage(e, 'Não foi possível salvar.'))
  } finally {
    busy.value = false
  }
}
function closeOutcome() {
  preview.value = null
  if (savedProduct.value) emit('saved', savedProduct.value)
}
const show = (v: unknown) => {
  if (v === null || v === undefined || v === '') return '—'
  if (Array.isArray(v)) return v.map((c) => (typeof c === 'object' && c ? `${(c as { quantity?: number }).quantity ?? 1}× ${(c as { sku?: string }).sku}` : String(c))).join(' + ') || '—'
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  const s = String(v)
  return s.length > 120 ? `${s.slice(0, 120)}…` : s
}
</script>

<template>
  <div class="space-y-5" data-test="ficha-editar">
    <div class="flex gap-3 rounded-panel border border-line bg-surface-2 px-4 py-3 text-[14px] text-ink-2">
      <NoSymbolIcon class="h-5 w-5 shrink-0 text-ink-3" aria-hidden="true" />
      <p>Custo (PEPS), histórico de entradas e estoque do kit não são editáveis: vêm das entradas de estoque do {{ erp }}. Nada daqui vai aos canais de venda.</p>
    </div>

    <!-- fotos -->
    <section class="card p-5" data-test="editar-fotos">
      <div class="mb-3 flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="section-title">Fotos ({{ fotos.length }})</h2>
        <label class="btn-secondary cursor-pointer" :class="{ 'pointer-events-none opacity-60': uploading > 0 }">
          <PlusIcon class="h-4 w-4" aria-hidden="true" /> {{ uploading ? 'Otimizando…' : 'Adicionar fotos' }}
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple class="sr-only" data-test="editar-fotos-input" @change="addFiles" />
        </label>
      </div>
      <p class="mb-3 text-[13px] text-ink-3">A primeira é a capa. As novas são otimizadas como as importadas (até 1.600 px). Use as setas para mudar a ordem.</p>
      <div v-if="fotos.length" class="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-8">
        <div v-for="(a, i) in fotos" :key="a.id" class="group relative aspect-square overflow-hidden rounded-[10px] border bg-surface-2" :class="added.includes(a.id) ? 'border-primary' : 'border-line'" :data-test="`editar-foto-${a.id}`">
          <img v-if="thumbs[a.id]" :src="thumbs[a.id]" :alt="`Foto ${i + 1}`" class="h-full w-full object-contain" />
          <PhotoIcon v-else class="m-auto mt-8 h-8 w-8 text-ink-3" aria-hidden="true" />
          <span class="absolute left-1 top-1 rounded px-1.5 text-[11px] font-semibold" :class="i === 0 ? 'bg-primary text-white' : 'bg-surface text-ink-2'">{{ i === 0 ? 'capa' : i + 1 }}</span>
          <span v-if="added.includes(a.id)" class="absolute bottom-8 left-1 rounded bg-primary px-1.5 text-[11px] font-semibold text-white">nova</span>
          <span v-else-if="a.variation_key" class="absolute bottom-8 left-1 max-w-[calc(100%-8px)] truncate rounded bg-surface/90 px-1 text-[10px] text-ink-2" :title="`Foto da variação ${varSku(a.variation_key)}`">{{ varSku(a.variation_key) }}</span>
          <button type="button" class="absolute right-1 top-1 rounded-full bg-surface p-1 text-ink-2 shadow hover:text-danger" :aria-label="`Remover foto ${i + 1}`" @click="removePhoto(a.id)"><XMarkIcon class="h-4 w-4" /></button>
          <div class="absolute inset-x-0 bottom-0 flex justify-between bg-surface/90 px-1 py-0.5">
            <button type="button" class="rounded p-1 text-ink-2 hover:text-primary disabled:opacity-30" :disabled="i === 0" :aria-label="`Mover foto ${i + 1} para a esquerda`" @click="move(i, -1)"><ArrowLeftIcon class="h-4 w-4" /></button>
            <button type="button" class="rounded p-1 text-ink-2 hover:text-primary disabled:opacity-30" :disabled="i === fotos.length - 1" :aria-label="`Mover foto ${i + 1} para a direita`" @click="move(i, 1)"><ArrowRightIcon class="h-4 w-4" /></button>
          </div>
        </div>
      </div>
      <p v-else class="text-[14px] text-ink-3">Sem fotos. Adicione pelo botão acima.</p>
    </section>

    <!-- campos -->
    <section v-for="g in GROUPS" :key="g.title" class="card p-5">
      <h2 class="section-title mb-3">{{ g.title }}</h2>
      <div class="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label v-for="f in g.fields" :key="f.key" class="block" :class="f.wide ? 'sm:col-span-2 lg:col-span-4' : ''">
          <span class="field-label">{{ f.label }}<span v-if="f.hint" class="font-normal text-ink-3"> ({{ f.hint }})</span>
            <span v-if="overridden(f.key)" class="pill-warning ml-2 !py-0 text-[11px]">ajustado no Lunna</span>
          </span>
          <textarea v-if="f.type === 'textarea'" v-model="model[f.key] as string" class="input mt-1 min-h-[96px]" :rows="f.key === 'description' ? 10 : 3" :data-test="`editar-${f.key}`" />
          <select v-else-if="f.type === 'origin'" v-model.number="model[f.key]" class="input mt-1" :data-test="`editar-${f.key}`">
            <option :value="null">—</option>
            <option v-for="[v, l] in ORIGINS" :key="v" :value="v">{{ l }}</option>
          </select>
          <span v-else-if="f.type === 'bool'" class="mt-2 flex items-center gap-2 text-[14px]"><input v-model="model[f.key]" type="checkbox" :data-test="`editar-${f.key}`" /> Sim</span>
          <input v-else v-model="model[f.key]" :type="f.type === 'number' ? 'number' : 'text'" :step="f.step" class="input mt-1" :data-test="`editar-${f.key}`" />
        </label>
      </div>
    </section>

    <!-- kit -->
    <section v-if="draft.kind === 'kit'" class="card p-5" data-test="editar-kit">
      <h2 class="section-title mb-1">Componentes do kit <span v-if="overridden('kit_components')" class="pill-warning ml-2 !py-0 text-[11px]">ajustado no Lunna</span></h2>
      <p class="mb-3 text-[13px] text-ink-3">O estoque e o custo do kit são calculados pelos componentes (não editáveis).</p>
      <SkuPicker v-model="draft.kit_components" :info="draft.components_info" test-id="editar-kit-componentes" />
    </section>

    <!-- variações -->
    <section v-if="draft.kind === 'variations'" class="card overflow-hidden" data-test="editar-variacoes">
      <div class="px-5 pt-4">
        <h2 class="section-title">Variações ({{ draft.variations.length }}) <span v-if="overridden('variations')" class="pill-warning ml-2 !py-0 text-[11px]">ajustado no Lunna</span></h2>
        <p class="text-[13px] text-ink-3">SKU, GTIN e preço podem ir ao {{ erp }}. O valor da variação ({{ draft.variation_axes.join(', ') || 'cor, tom…' }}) fica só no Lunna.</p>
      </div>
      <table class="mt-3 w-full text-[13px]">
        <thead><tr class="border-b border-line text-left text-ink-2"><th v-for="ax in draft.variation_axes" :key="ax" class="px-4 py-2">{{ ax }}</th><th class="px-4 py-2">SKU</th><th class="px-4 py-2">GTIN</th><th class="px-4 py-2">Preço (R$)</th><th class="px-4 py-2">Componentes (kit)</th></tr></thead>
        <tbody>
          <tr v-for="v in draft.variations" :key="v.key" class="border-b border-line align-top">
            <td v-for="ax in draft.variation_axes" :key="ax" class="px-4 py-2"><input v-model="v.attrs[ax]" class="input" :aria-label="`${ax} da variação ${v.sku}`" /></td>
            <td class="px-4 py-2"><input v-model="v.sku" class="input font-mono" :aria-label="`SKU da variação ${v.sku}`" /></td>
            <td class="px-4 py-2"><input v-model="v.gtin" class="input" :aria-label="`GTIN da variação ${v.sku}`" /></td>
            <td class="px-4 py-2"><input v-model="v.price" type="number" step="0.01" class="input w-28" :aria-label="`Preço da variação ${v.sku}`" /></td>
            <td class="px-4 py-2"><SkuPicker v-if="v.kit" v-model="v.components" :info="draft.components_info" /><span v-else class="text-ink-3">—</span></td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- barra de ações -->
    <div class="sticky bottom-0 z-30 rounded-panel border border-line bg-surface/95 px-5 py-3 shadow-lg backdrop-blur" data-test="editar-acoes">
      <div class="flex flex-wrap items-center justify-end gap-2">
        <p class="mr-auto text-[13px] text-ink-2">{{ dirty ? 'Há alterações não salvas.' : 'Nenhuma alteração ainda.' }}</p>
        <button type="button" class="btn-secondary" :disabled="busy" data-test="editar-cancelar" @click="cancel">Cancelar</button>
        <button type="button" :class="lunnaOnly ? 'btn-primary' : 'btn-secondary'" :disabled="!dirty || busy || uploading > 0" data-test="salvar-lunna" @click="saveLunna">{{ lunnaOnly ? 'Salvar' : 'Salvar apenas no Lunna' }}</button>
        <button v-if="!lunnaOnly" type="button" class="btn-primary" :disabled="!dirty || busy || uploading > 0" data-test="salvar-lunna-erp" @click="askErp">Salvar no Lunna e {{ erp }}</button>
      </div>
    </div>

    <!-- confirmação do envio ao ERP -->
    <div v-if="preview" class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" @keydown.esc="!busy && (preview = null)" @click.self="!busy && !outcome && (preview = null)">
      <div class="card max-h-[90vh] w-full max-w-2xl overflow-y-auto p-5" role="dialog" aria-modal="true" aria-labelledby="erp-envio-titulo" data-test="erp-confirmacao">
        <template v-if="!outcome">
          <h2 id="erp-envio-titulo" class="text-[17px] font-semibold text-ink">Salvar no Lunna e no {{ erp }}</h2>
          <p class="mt-1 text-[13px] text-ink-2">Confira o que será enviado. Tudo fica salvo no Lunna; só o que está em "vai ao {{ erp }}" é gravado lá.</p>
          <h3 v-if="sendable.length" class="mt-4 text-[14px] font-semibold text-ink">Vai ao {{ erp }} ({{ sendable.length }})</h3>
          <ul v-if="sendable.length" class="mt-1 divide-y divide-line text-[13px]" data-test="erp-vai">
            <li v-for="c in sendable" :key="c.key" class="flex gap-2 py-1.5"><CheckCircleIcon class="h-4 w-4 shrink-0 text-success" aria-hidden="true" /><span><strong>{{ c.label }}</strong>: {{ show(c.from) }} → {{ show(c.to) }}</span></li>
          </ul>
          <h3 v-if="notSendable.length" class="mt-4 text-[14px] font-semibold text-ink">Fica só no Lunna ({{ notSendable.length }})</h3>
          <ul v-if="notSendable.length" class="mt-1 divide-y divide-line text-[13px]" data-test="erp-nao-vai">
            <li v-for="c in notSendable" :key="c.key" class="flex gap-2 py-1.5"><NoSymbolIcon class="h-4 w-4 shrink-0 text-warning" aria-hidden="true" /><span><strong>{{ c.label }}</strong>: {{ show(c.from) }} → {{ show(c.to) }}<span class="block text-ink-3">Não pode ir ao {{ erp }}: {{ c.reason }}. Fica marcado como ajustado no Lunna.</span></span></li>
          </ul>
          <p v-if="!sendable.length" class="mt-4 text-[14px] text-ink">Nenhuma destas alterações pode ir ao {{ erp }}. Use "Salvar apenas no Lunna".</p>
          <div class="mt-5 flex justify-end gap-2">
            <button type="button" class="btn-secondary" :disabled="busy" @click="preview = null">Voltar</button>
            <button v-if="sendable.length" type="button" class="btn-primary" :disabled="busy" data-test="erp-confirmar" @click="confirmErp">{{ busy ? `Enviando ao ${erp}…` : `Confirmar e enviar ao ${erp}` }}</button>
            <button v-else type="button" class="btn-primary" :disabled="busy" @click="preview = null; saveLunna()">Salvar apenas no Lunna</button>
          </div>
        </template>
        <template v-else>
          <h2 id="erp-envio-titulo" class="text-[17px] font-semibold text-ink">Salvo no Lunna</h2>
          <ul class="mt-3 space-y-2 text-[13px]" data-test="erp-resultado">
            <li v-for="(r, i) in outcome.results" :key="i" class="flex gap-2">
              <CheckCircleIcon v-if="r.ok" class="h-4 w-4 shrink-0 text-success" aria-hidden="true" />
              <ExclamationTriangleIcon v-else class="h-4 w-4 shrink-0 text-danger" aria-hidden="true" />
              <span>{{ r.what }}: {{ r.ok ? `gravado no ${erp}` : `não foi ao ${erp} — ${r.error}` }}</span>
            </li>
            <li v-for="c in outcome.not_sent" :key="c.key" class="flex gap-2"><NoSymbolIcon class="h-4 w-4 shrink-0 text-warning" aria-hidden="true" /><span>{{ c.label }}: só no Lunna ({{ c.reason }})</span></li>
          </ul>
          <p v-if="failed.length" class="mt-3 text-[13px] text-ink-2">O que não foi ao {{ erp }} ficou salvo no Lunna, marcado como ajustado. Tente de novo mais tarde ou ajuste no {{ erp }}.</p>
          <div class="mt-5 flex justify-end"><button type="button" class="btn-primary" data-test="erp-resultado-ok" @click="closeOutcome">Entendi</button></div>
        </template>
      </div>
    </div>
  </div>
</template>
