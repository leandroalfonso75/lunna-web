<script setup lang="ts">
import AiBrands from '../ui/AiBrands.vue'
import { ArrowPathIcon, PhotoIcon, PlusIcon, SparklesIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { catalogClient, type CatalogProduct, type PlanEstimate } from '../../lib/catalogProducts'
import { shrinkImage } from '../../lib/imageUpload'
import { ART, MAX_SLOTS, baseScene, matchVariation, readyPhotos, withOwnCount, type ImagesPlan, type PlanSlot } from '../../lib/variationImages'
import ImagesConfirmDialog from './ImagesConfirmDialog.vue'

/**
 * Imagens próprias por variação (18/12/2026, pedido do dono): o usuário escolhe quantas das 10 posições são próprias de
 * cada variação (ex.: modelo com a pele compatível com o tom) e o resto é gerado uma vez e reaproveitado em todas.
 * Cada variação tem a foto real dela e uma orientação para a IA. O total e o custo aparecem antes; só gera confirmado.
 */
const props = defineProps<{ product: CatalogProduct; canEdit: boolean; running: boolean; thumbs: Record<number, string>; guidance: string; plan?: ImagesPlan }>()
const emit = defineEmits<{ update: [CatalogProduct]; open: [string | null]; plan: [ImagesPlan]; started: [] }>()

const { $api } = useNuxtApp()
const client = catalogClient($api as never)
const toast = useToast()

const info = computed(() => props.product.images_info!)
const saved = props.plan ?? info.value.plan ?? {}
const slots = ref<PlanSlot[]>(saved.slots?.length ? saved.slots.map((s) => ({ scene: baseScene(s.scene), own: s.own })) : withOwnCount([], 3, info.value.color_product))
const vars = computed(() => props.product.variations.filter((v) => v.key).map((v) => ({ key: v.key as string, label: Object.values(v.attrs).join(' / ') || v.sku || 'Variação' })))
const off = ref<string[]>(saved.targets ? vars.value.map((v) => v.key).filter((k) => !saved.targets!.includes(k)) : [])
const notes = ref<Record<string, string>>({ ...(saved.notes ?? {}) })

const own = computed(() => slots.value.filter((s) => s.own))
const common = computed(() => slots.value.filter((s) => !s.own))
const groups = computed(() => [{ own: true, list: own.value, from: 0 }, { own: false, list: common.value, from: own.value.length }])
const types = computed(() => [...info.value.scenes.map((s) => ({ key: s.key, label: s.label })), { key: ART, label: 'Arte com texto' }])
const refOf = (key: string) => props.product.assets.find((a) => a.kind === 'referencia' && a.variation_key === key)
const refThumb = (key: string) => props.thumbs[refOf(key)?.id ?? 0]
const hasPhoto = (key: string) => !!refOf(key) || !!info.value.kit
const chosen = computed(() => vars.value.filter((v) => !off.value.includes(v.key)))
const ready = computed(() => chosen.value.filter((v) => hasPhoto(v.key)))
const noPhoto = computed(() => chosen.value.length - ready.value.length)
const total = computed(() => own.value.length * ready.value.length + common.value.length)
const hasSome = computed(() => props.product.assets.some((a) => a.kind === 'foto' && a.variation_key && a.scene && a.review_status !== 'reprovada'))

const setOwn = (n: number) => { slots.value = withOwnCount(slots.value, n, info.value.color_product) }
const setScene = (s: PlanSlot, scene: string) => { slots.value = slots.value.map((x) => (x === s ? { ...x, scene } : x)) }
const removeCommon = (s: PlanSlot) => { slots.value = slots.value.filter((x) => x !== s) }
const addCommon = () => { slots.value = [...slots.value, { scene: ART, own: false }] }
const toggle = (key: string) => { off.value = off.value.includes(key) ? off.value.filter((k) => k !== key) : [...off.value, key] }

const plan = computed(() => ({ enabled: true, slots: slots.value, ...(off.value.length ? { targets: chosen.value.map((v) => v.key) } : {}), notes: { ...notes.value } }))

// guarda as escolhas no produto pouco depois de mudar
let timer: ReturnType<typeof setTimeout> | null = null
const save = () => { timer = null; client.estimatePlan(props.product.id, plan.value).catch(() => {}) }
if (props.canEdit && !saved.enabled) timer = setTimeout(save, 1200) // caixa acabou de ser marcada
watch(plan, (p) => {
  emit('plan', p)
  if (!props.canEdit) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(save, 1200)
})
emit('plan', plan.value) // a tela de fora mostra o resumo
onBeforeUnmount(() => { if (timer) { clearTimeout(timer); save() } })

// orientações sugeridas pela IA (só completa as vazias), em grupos de 10
const suggesting = ref(false)
async function suggest() {
  const keys = chosen.value.map((v) => v.key).filter((k) => !notes.value[k]?.trim())
  if (!keys.length) { toast.success('Todas as variações já têm orientação.'); return }
  suggesting.value = true
  try {
    for (let i = 0; i < keys.length; i += 10) {
      const got = await client.suggestImageNotes(props.product.id, keys.slice(i, i + 10))
      notes.value = { ...notes.value, ...Object.fromEntries(Object.entries(got.notes).filter(([k]) => !notes.value[k]?.trim())) }
    }
  } catch (e) { toast.error(apiErrorMessage(e, 'Não foi possível sugerir as orientações.')) } finally { suggesting.value = false }
}

// foto real de cada variação: uma a uma ou várias de uma vez, achando a variação pelo nome do arquivo
const attaching = ref(false)
async function attach(ev: Event, key: string | null) {
  const input = ev.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  if (!files.length) return
  attaching.value = true
  const lost: string[] = []
  try {
    for (const f of files) {
      const target = key ?? matchVariation(f.name, props.product.variations)
      if (!target || !['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) { lost.push(f.name); continue }
      try { await client.addAsset(props.product.id, await shrinkImage(f), f.name, target) } catch { lost.push(f.name) }
    }
    emit('update', await client.get(props.product.id))
  } catch (e) { toast.error(apiErrorMessage(e, 'Não foi possível atualizar as fotos.')) } finally { attaching.value = false }
  if (lost.length) toast.error(`Não anexadas: ${lost.slice(0, 5).join(', ')}${lost.length > 5 ? ` e mais ${lost.length - 5}` : ''}. Use PNG, JPG ou WEBP com o SKU ou o nome da variação no nome do arquivo.`)
}

// confirmação com total e custo
const asking = ref<{ sample: string | null } | null>(null)
const estimate = ref<PlanEstimate | null>(null)
const busy = ref(false)
async function ask(sample: string | null) {
  if (timer) { clearTimeout(timer); timer = null }
  asking.value = { sample }
  estimate.value = null
  try { estimate.value = await client.estimatePlan(props.product.id, plan.value, sample) } catch (e) {
    asking.value = null
    toast.error(apiErrorMessage(e, 'Não foi possível calcular o custo.'))
  }
}
const lines = computed(() => {
  const e = estimate.value
  if (!e || !asking.value) return []
  const sample = asking.value.sample
  if (sample) return [`Amostra: só as imagens próprias de ${vars.value.find((v) => v.key === sample)?.label}. Se gostar do estilo, gere o restante.`]
  return [`${e.own} próprias × ${e.variations} ${e.variations === 1 ? 'variação' : 'variações'} = ${e.own * e.variations}`,
    `${e.common} em comum, geradas uma vez e usadas em todas`,
    ...(e.done ? [`${e.done} já prontas, que não serão refeitas`] : [])]
})
const alerts = computed(() => {
  const list = estimate.value?.without_photo ?? []
  const out = list.length && !asking.value?.sample ? [`Sem foto real, ficam de fora: ${list.slice(0, 8).join(', ')}${list.length > 8 ? ` e mais ${list.length - 8}` : ''}.`] : []
  const e = estimate.value?.estimate
  if (e && e.fits_today < e.images) out.push('Amanhã, use "Gerar o que falta": o que já ficou pronto não é refeito nem cobrado de novo.')
  return out
})
async function confirm() {
  const sample = asking.value?.sample ?? null
  if (!estimate.value || busy.value) return
  busy.value = true
  try {
    emit('update', await client.generatePlan(props.product.id, { plan: plan.value, confirmed_images: estimate.value.estimate.images, images_guidance: props.guidance.trim(), ...(sample ? { sample_key: sample } : {}) }))
    emit('started')
  } catch (e) { toast.error(apiErrorMessage(e, 'Não foi possível iniciar a geração.')) } finally { busy.value = false; asking.value = null }
}

const rows = computed(() => [{ key: null as string | null, label: 'Em comum', size: common.value.length }, ...chosen.value.map((v) => ({ ...v, size: own.value.length }))]
  .map((r) => ({ ...r, photos: readyPhotos(props.product.assets, r.key) })))
</script>

<template>
  <div class="space-y-4" data-test="plano-variacoes">
    <div>
      <p class="text-[13px] font-semibold text-ink">Quantas imagens são próprias de cada variação?</p>
      <div class="mt-1.5 flex flex-wrap items-center gap-1" role="radiogroup" aria-label="Imagens próprias de cada variação">
        <button v-for="n in MAX_SLOTS" :key="n" type="button" role="radio" :aria-checked="own.length === n" :disabled="!canEdit" class="h-9 w-9 rounded border text-[13px]"
                :class="own.length === n ? 'border-primary bg-primary-soft font-semibold text-primary' : 'border-line text-ink-2'" :data-test="`plano-n-${n}`" @click="setOwn(n)">{{ n }}</button>
        <span class="ml-2 text-[13px] text-ink-2">{{ own.length }} próprias + {{ common.length }} em comum = {{ slots.length }} por variação</span>
      </div>
    </div>

    <div class="grid gap-3 lg:grid-cols-2">
      <div v-for="g in groups" :key="String(g.own)" class="rounded-card border p-3" :class="g.own ? 'border-primary' : 'border-line'" :data-test="g.own ? 'plano-proprias' : 'plano-comum'">
        <p class="text-[13px] font-semibold text-ink">{{ g.own ? 'Próprias de cada variação' : 'Em comum (usadas em todas)' }}</p>
        <p class="mb-2 text-[12px] text-ink-3">{{ g.own ? 'Vêm primeiro na galeria; a primeira é a capa.' : 'Geradas uma única vez e colocadas depois das próprias.' }}</p>
        <ol class="space-y-1.5">
          <li v-for="(s, i) in g.list" :key="i" class="flex items-center gap-2 text-[13px]">
            <span class="w-5 text-right text-ink-3">{{ g.from + i + 1 }}</span>
            <select class="input h-8 flex-1 py-0 text-[13px]" :value="s.scene" :disabled="!canEdit" :aria-label="`Tipo da imagem ${g.from + i + 1}`" @change="setScene(s, ($event.target as HTMLSelectElement).value)">
              <option v-for="t in types.filter((x) => !g.own || x.key !== ART)" :key="t.key" :value="t.key">{{ t.label }}</option>
            </select>
            <button v-if="!g.own && canEdit" type="button" class="rounded p-1 text-ink-3 hover:text-danger" :aria-label="`Tirar a imagem ${g.from + i + 1}`" @click="removeCommon(s)"><XMarkIcon class="h-4 w-4" /></button>
          </li>
        </ol>
        <button v-if="!g.own && canEdit && slots.length < MAX_SLOTS" type="button" class="btn-link mt-2 p-0 text-[13px]" @click="addCommon"><PlusIcon class="mr-1 inline h-4 w-4" aria-hidden="true" />Adicionar imagem em comum</button>
      </div>
    </div>

    <div class="rounded-card border border-line">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line p-3">
        <div>
          <p class="text-[13px] font-semibold text-ink">Variações</p>
          <p class="text-[12px] text-ink-3">A cor do produto vem da foto real. A orientação diz à IA o que muda, como o tom de pele da modelo.</p>
          <p v-if="canEdit" class="text-[12px] text-ink-3" data-test="plano-dica-anexar">Dá para anexar várias fotos de uma vez, e a IA acha a variação pelo SKU ou pelo nome do arquivo.</p>
        </div>
        <div v-if="canEdit" class="flex flex-wrap gap-2">
          <label class="btn-secondary h-8 cursor-pointer px-3 text-[13px]">{{ attaching ? 'Anexando…' : 'Anexar várias fotos' }}
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple class="hidden" :disabled="attaching" data-test="plano-anexar-varias" @change="attach($event, null)" /></label>
          <button type="button" class="btn-secondary h-8 px-3 text-[13px]" :disabled="suggesting" title="A IA olha a foto e o nome de cada variação; confira e ajuste" data-test="plano-sugerir" @click="suggest">
            <component :is="suggesting ? ArrowPathIcon : SparklesIcon" class="h-4 w-4" :class="{ 'animate-spin': suggesting }" aria-hidden="true" /> {{ suggesting ? 'Sugerindo…' : 'Sugerir orientações com IA' }}</button>
          <AiBrands use="text" />
        </div>
      </div>
      <ul class="max-h-[420px] divide-y divide-line overflow-y-auto">
        <li v-for="v in vars" :key="v.key" class="flex flex-wrap items-center gap-3 px-3 py-2" :class="{ 'opacity-50': off.includes(v.key) }" :data-test="`plano-var-${v.key}`">
          <input type="checkbox" :checked="!off.includes(v.key)" :disabled="!canEdit" :aria-label="`Gerar imagens próprias de ${v.label}`" @change="toggle(v.key)" />
          <span class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded border border-line bg-surface-2">
            <img v-if="refThumb(v.key)" :src="refThumb(v.key)" alt="" class="h-full w-full object-cover" />
            <PhotoIcon v-else class="h-5 w-5 text-ink-3" aria-hidden="true" />
          </span>
          <span class="w-36 truncate text-[13px] font-semibold text-ink" :title="v.label">{{ v.label }}</span>
          <label v-if="canEdit && !hasPhoto(v.key)" class="btn-secondary h-8 cursor-pointer px-2 text-[12px]">Anexar foto real
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple class="hidden" @change="attach($event, v.key)" /></label>
          <input v-model="notes[v.key]" class="input h-8 min-w-[220px] flex-1 text-[13px]" maxlength="300" :disabled="!canEdit" :aria-label="`Orientação de ${v.label}`" placeholder="Ex.: modelo de pele clara, subtom rosado" />
          <button v-if="canEdit && hasPhoto(v.key)" type="button" class="btn-link p-0 text-[12px]" :disabled="running || off.includes(v.key)" :data-test="`plano-amostra-${v.key}`" @click="ask(v.key)">Gerar amostra</button>
          <AiBrands v-if="canEdit && hasPhoto(v.key)" use="image" small />
        </li>
      </ul>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <p class="text-[13px] text-ink-2" data-test="plano-total"><strong class="text-ink">{{ total }} imagens</strong>: {{ own.length }} próprias × {{ ready.length }} {{ ready.length === 1 ? 'variação' : 'variações' }} + {{ common.length }} em comum.
        <span v-if="noPhoto" class="text-warning">{{ noPhoto }} sem foto real {{ noPhoto === 1 ? 'fica' : 'ficam' }} de fora.</span></p>
      <button v-if="canEdit" type="button" class="btn-primary h-10 px-5" :disabled="running || !ready.length" data-test="plano-gerar" @click="ask(null)">
        <SparklesIcon class="h-4 w-4" aria-hidden="true" /> {{ running ? 'Gerando…' : hasSome ? 'Gerar o que falta' : 'Ver total e custo' }}</button>
      <AiBrands v-if="canEdit" use="image" />
      <span v-if="!hasSome && ready.length > 1" class="text-[12px] text-ink-3">Dica: gere antes a amostra de uma variação, para aprovar o estilo gastando pouco.</span>
    </div>

    <div v-if="rows.some((r) => r.photos.length)" class="overflow-x-auto rounded-card border border-line" data-test="plano-grade">
      <table class="w-full text-[13px]">
        <tbody class="divide-y divide-line">
          <tr v-for="r in rows" :key="r.key ?? 'comum'">
            <th scope="row" class="w-40 px-3 py-2 text-left font-semibold text-ink">
              <button type="button" class="btn-link p-0 text-left text-[13px]" title="Abrir para selecionar, excluir ou gerar nova" @click="emit('open', r.key)">{{ r.label }}</button>
              <span class="block text-[12px] font-normal text-ink-3">{{ r.photos.length }} de {{ r.size }}</span>
            </th>
            <td class="px-2 py-2">
              <div class="flex gap-1.5">
                <button v-for="a in r.photos" :key="a.id" type="button" class="h-16 w-16 shrink-0 overflow-hidden rounded border" :class="a.review_status === 'pendente' ? 'border-warning' : 'border-line'" :title="`${a.scene_label ?? 'Foto'}${a.review_status === 'pendente' ? ' · aguardando sua escolha' : ''}`" @click="emit('open', r.key)">
                  <img v-if="thumbs[a.id]" :src="thumbs[a.id]" :alt="a.scene_label ?? 'Foto'" class="h-full w-full object-cover" />
                </button>
                <span v-for="i in Math.max(0, r.size - r.photos.length)" :key="`f${i}`" class="h-16 w-16 shrink-0 rounded border border-dashed border-line" aria-hidden="true" />
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <ImagesConfirmDialog v-if="asking" :title="asking.sample ? 'Gerar amostra' : 'Gerar imagens'" :estimate="estimate?.estimate ?? null" :lines="lines" :warnings="alerts" :busy="busy" @confirm="confirm" @close="asking = null" />
  </div>
</template>
