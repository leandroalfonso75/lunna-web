<script setup lang="ts">
import AiBrands from '../../ui/AiBrands.vue'
import { ArrowLeftIcon, ArrowRightIcon, ArrowUturnLeftIcon, ExclamationTriangleIcon, PhotoIcon, StarIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { onBeforeUnmount, reactive, ref, watch } from 'vue'
import { catalogClient } from '../../../lib/catalogProducts'
import type { PhotoGroup, PhotoInfo, PhotoOrderReport } from '../../../lib/catalogPublications'

/**
 * "Anunciar / Publicar" › Fotos (30/11/2026, pedido do dono): todas as fotos do produto, por variação. A ordem é a da
 * publicação (a primeira é a capa): arrastar e soltar, ou os botões. "Tirar desta publicação" só deixa a foto de fora
 * deste anúncio — ela continua no produto e pode voltar.
 */
const props = defineProps<{ groups: PhotoGroup[]; max: number; canEdit: boolean; applying?: boolean; report?: PhotoOrderReport[] | null; customizedOthers?: boolean }>()
const emit = defineEmits<{
  change: [Record<string, { order: number[]; off: number[] }>]
  /** "Aplicar esta ordem em todas as variações" (a IA casa as fotos equivalentes de cada variação) */
  apply: [{ source: string; order: number[]; off: number[] }]
}>()
const confirming = ref(false)
const applyError = ref('')
function askApply() {
  applyError.value = ''
  // sem foto nesta variação não há ordem para copiar (15/12/2026: antes o botão não fazia nada)
  const g = props.groups[0]
  if (!g || !(lists[g.key]?.kept.length)) { applyError.value = 'Esta variação está sem fotos: recoloque as fotos dela (abaixo) antes de aplicar a ordem nas outras.'; return }
  if (props.customizedOthers) { confirming.value = true; return }
  doApply()
}
function doApply() {
  confirming.value = false
  const g = props.groups[0]
  if (!g) return
  emit('apply', { source: g.key, order: lists[g.key]!.kept.map((p) => p.id), off: lists[g.key]!.off.map((p) => p.id) })
}
const METHOD: Record<string, string> = { ia: 'casadas pela IA', papel: 'casadas pelo papel na galeria', arquivo: 'as mesmas fotos gerais' }

const { $api } = useNuxtApp()
const client = catalogClient($api as never)
const lists = reactive<Record<string, { kept: PhotoInfo[]; off: PhotoInfo[] }>>({})
const thumbs = reactive<Record<number, string>>({})
const dragging = ref<{ group: string; index: number } | null>(null)
// fotos fora da publicação: só aparecem quando pedidas (com muitas variações eram milhares de miniaturas na tela)
const showOff = reactive<Record<string, boolean>>({})

// 15/12/2026: com muitas variações (ex.: 50 com fotos próprias) eram centenas de pedidos de uma vez, repetidos a cada
// salvamento — o servidor barrava por excesso e os botões da tela ficavam sem resposta. Agora a foto vem pelo link
// assinado direto no <img> (carrega só quando aparece, com cache). Sem link: um pedido por foto, 4 por vez, sem repetir.
const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig() : null
const apiBase = String(config?.public?.apiUrl ?? '').replace(/\/$/, '')
const srcOf = (p: PhotoInfo) => (p.url ? `${apiBase}${p.url}` : thumbs[p.id])
const requested = new Set<number>()
const queue: number[] = []
let active = 0
function pump() {
  while (active < 4 && queue.length) {
    const id = queue.shift()!
    active++
    client.assetBlob(id).then((blob) => { if (blob) thumbs[id] = URL.createObjectURL(blob) }).catch(() => undefined).finally(() => { active--; pump() })
  }
}
function loadThumb(p: PhotoInfo) {
  if (p.url || requested.has(p.id)) return
  requested.add(p.id)
  queue.push(p.id)
  pump()
}

watch(() => props.groups, (groups) => {
  for (const g of groups) lists[g.key] = { kept: [...g.kept], off: [...g.off] }
  for (const g of groups) for (const p of [...g.kept, ...g.off]) loadThumb(p)
}, { immediate: true, deep: true })
onBeforeUnmount(() => Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u)))

function emitChange() {
  const out: Record<string, { order: number[]; off: number[] }> = {}
  for (const [k, l] of Object.entries(lists)) out[k] = { order: l.kept.map((p) => p.id), off: l.off.map((p) => p.id) }
  emit('change', out)
}
function move(group: string, from: number, to: number) {
  const kept = lists[group]!.kept
  if (to < 0 || to >= kept.length || from === to) return
  const [p] = kept.splice(from, 1)
  kept.splice(to, 0, p!)
  emitChange()
}
function takeOut(group: string, index: number) {
  const [p] = lists[group]!.kept.splice(index, 1)
  lists[group]!.off.push(p!)
  emitChange()
}
function putBackAll(group: string) {
  const l = lists[group]!
  l.kept.push(...l.off.splice(0))
  emitChange()
}
function putBack(group: string, index: number) {
  const [p] = lists[group]!.off.splice(index, 1)
  lists[group]!.kept.push(p!)
  emitChange()
}
function onDrop(group: string, index: number) {
  if (dragging.value && dragging.value.group === group) move(group, dragging.value.index, index)
  dragging.value = null
}
const ORIGIN_LABELS: Record<string, string> = { recorte: 'Fundo branco', ia: 'Cena (IA)', arte: 'Arte', real: 'Foto enviada' }
function label(p: PhotoInfo) {
  return p.scene_label || ORIGIN_LABELS[p.origin ?? ''] || 'Foto do produto'
}
</script>

<template>
  <section id="sec-fotos" class="card space-y-4 p-5" data-test="anunciar-fotos">
    <div>
      <h2 class="text-[16px] font-semibold text-ink">Fotos do anúncio</h2>
      <p class="text-[12px] text-ink-3">Todas as fotos do produto. Arraste para mudar a ordem de publicação (ou use as setas): a primeira é a capa. "Tirar" deixa a foto fora só desta publicação; ela continua no produto e pode voltar.</p>
    </div>
    <div v-for="(g, gi) in groups" :key="g.key" class="space-y-2" :data-test="`fotos-grupo-${g.key}`">
      <div class="flex flex-wrap items-center gap-2">
        <p v-if="g.name" class="text-[14px] font-semibold text-ink">Variação {{ g.name }}</p>
        <span class="rounded-full border px-2 py-0.5 text-[12px]" :class="(lists[g.key]?.kept.length ?? 0) > max ? 'border-warning text-warning' : 'border-line text-ink-2'" :data-test="`fotos-contador-${g.key}`">
          {{ Math.min(lists[g.key]?.kept.length ?? 0, max) }}/{{ max }} fotos (limite do Mercado Livre)
        </span>
      </div>
      <div v-if="gi === 0 && groups.length > 1 && canEdit" class="space-y-2 rounded-card border border-primary bg-primary-soft p-3" data-test="fotos-aplicar-todas">
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="btn-primary h-9" :disabled="applying" data-test="fotos-aplicar-botao" @click="askApply">
            {{ applying ? 'A IA está casando as fotos das variações…' : 'Aplicar esta ordem em todas as variações' }}
          </button>
          <AiBrands use="text" />
          <span class="text-[12px] text-ink-2">A IA acha, em cada variação, a foto equivalente (mesma cena ou arte, só muda a cor ou o tom) e põe na mesma posição; as tiradas aqui saem lá também.</span>
        </div>
        <div v-if="confirming" class="flex flex-wrap items-center gap-2 text-[13px]" data-test="fotos-aplicar-confirmar">
          <span class="text-ink">Outras variações já têm ordem própria. Substituir pela ordem desta variação?</span>
          <button type="button" class="btn-primary h-8" data-test="fotos-aplicar-sim" @click="doApply">Substituir</button>
          <button type="button" class="btn-secondary h-8" @click="confirming = false">Cancelar</button>
        </div>
        <p v-if="applyError" class="text-[13px] text-danger" role="alert" data-test="fotos-aplicar-erro">{{ applyError }}</p>
        <ul v-if="report?.length" class="space-y-0.5 text-[12px]" data-test="fotos-aplicar-relato">
          <li v-for="r in report" :key="r.slot" :class="r.unmatched ? 'text-warning' : 'text-success'">
            Variação {{ r.name }}: {{ r.matched }} {{ r.matched === 1 ? 'foto' : 'fotos' }} {{ METHOD[r.method] }}<template v-if="r.shared">, {{ r.shared }} {{ r.shared === 1 ? 'foto geral igual' : 'fotos gerais iguais' }}</template><template v-if="r.unmatched">; {{ r.unmatched }} sem equivalente {{ r.unmatched === 1 ? 'foi' : 'foram' }} para o fim</template>.
            <template v-if="r.note"> {{ r.note }}</template>
          </li>
          <li class="text-ink-3">Confira e ajuste abaixo, se precisar.</li>
        </ul>
      </div>
      <p v-if="!(lists[g.key]?.kept.length)" class="flex items-center gap-1 text-[13px] text-danger"><ExclamationTriangleIcon class="h-4 w-4" aria-hidden="true" /> Nenhuma foto para publicar: recoloque ao menos a capa.</p>
      <p v-else-if="lists[g.key]!.kept[0] && !lists[g.key]!.kept[0]!.clean && ['ia', 'arte'].includes(lists[g.key]!.kept[0]!.origin ?? '')" class="flex items-center gap-1 text-[13px] text-warning" :data-test="`fotos-capa-aviso-${g.key}`">
        <ExclamationTriangleIcon class="h-4 w-4" aria-hidden="true" /> A capa é uma cena ou arte; o Mercado Livre pede a capa com fundo limpo (branco).
      </p>
      <p v-else-if="lists[g.key]!.kept[0] && !lists[g.key]!.kept[0]!.clean" class="text-[12px] text-ink-3">Confira se a capa tem fundo limpo (branco), como pede o Mercado Livre.</p>
      <p v-if="(lists[g.key]?.kept.length ?? 0) > max" class="text-[12px] text-warning">Vão as {{ max }} primeiras; as demais ficam de fora.</p>

      <ol class="flex flex-wrap gap-3" :aria-label="g.name ? `Fotos da variação ${g.name}, na ordem de publicação` : 'Fotos na ordem de publicação'">
        <li
          v-for="(p, i) in lists[g.key]?.kept ?? []"
          :key="p.id"
          class="relative w-36 rounded-card border bg-surface p-1.5"
          :class="[i === 0 ? 'border-primary ring-2 ring-primary/30' : 'border-line', i >= max ? 'opacity-50' : '', canEdit ? 'cursor-grab' : '']"
          :draggable="canEdit"
          :data-test="`foto-${g.key}-${p.id}`"
          @dragstart="dragging = { group: g.key, index: i }"
          @dragover.prevent
          @drop.prevent="onDrop(g.key, i)"
        >
          <div class="relative h-32 w-full overflow-hidden rounded bg-surface-2">
            <img v-if="srcOf(p)" :src="srcOf(p)" loading="lazy" decoding="async" :alt="label(p)" class="h-full w-full object-contain" draggable="false" />
            <PhotoIcon v-else class="m-auto mt-10 h-10 w-10 text-ink-3" />
            <span v-if="i === 0" class="absolute left-1 top-1 inline-flex items-center gap-0.5 rounded bg-primary px-1.5 py-0.5 text-[11px] font-semibold text-white"><StarIcon class="h-3 w-3" aria-hidden="true" /> Capa</span>
            <span v-else class="absolute left-1 top-1 rounded bg-white/90 px-1.5 py-0.5 text-[11px] font-semibold text-ink">{{ i + 1 }}</span>
          </div>
          <p class="mt-1 truncate text-[11px] text-ink-2" :title="label(p)">{{ label(p) }}<template v-if="p.variation_key === null && g.name"> · geral</template></p>
          <p v-if="!p.approved" class="text-[11px] text-warning">não aprovada</p>
          <div v-if="canEdit" class="mt-1 flex items-center justify-between">
            <div class="flex">
              <button type="button" class="rounded p-1 text-ink-3 hover:text-ink disabled:opacity-30" :disabled="i === 0" :aria-label="`Mover ${label(p)} para antes`" @click="move(g.key, i, i - 1)"><ArrowLeftIcon class="h-4 w-4" /></button>
              <button type="button" class="rounded p-1 text-ink-3 hover:text-ink disabled:opacity-30" :disabled="i === (lists[g.key]?.kept.length ?? 0) - 1" :aria-label="`Mover ${label(p)} para depois`" @click="move(g.key, i, i + 1)"><ArrowRightIcon class="h-4 w-4" /></button>
              <button v-if="i > 0" type="button" class="rounded p-1 text-ink-3 hover:text-primary" :aria-label="`Usar ${label(p)} como capa`" :data-test="`foto-capa-${g.key}-${p.id}`" @click="move(g.key, i, 0)"><StarIcon class="h-4 w-4" /></button>
            </div>
            <button type="button" class="inline-flex items-center gap-0.5 rounded px-1 text-[11px] text-ink-3 hover:text-danger" :aria-label="`Tirar ${label(p)} desta publicação`" :data-test="`foto-tirar-${g.key}-${p.id}`" @click="takeOut(g.key, i)"><XMarkIcon class="h-3.5 w-3.5" /> Tirar</button>
          </div>
        </li>
      </ol>

      <div v-if="lists[g.key]?.off.length" class="rounded-card border border-dashed border-line p-2">
        <button type="button" class="btn-link text-[12px]" :aria-expanded="!!showOff[g.key]" :data-test="`fotos-fora-mostrar-${g.key}`" @click="showOff[g.key] = !showOff[g.key]">
          {{ showOff[g.key] ? 'Esconder' : 'Mostrar' }} as fotos fora desta publicação ({{ lists[g.key]!.off.length }}) — continuam no produto
        </button>
        <button v-if="canEdit" type="button" class="btn-link ml-3 text-[12px]" :data-test="`fotos-recolocar-todas-${g.key}`" @click="putBackAll(g.key)">Recolocar todas</button>
        <div v-if="showOff[g.key]" class="mt-1 flex flex-wrap gap-2">
          <div v-for="(p, i) in lists[g.key]!.off" :key="p.id" class="w-24 rounded border border-line p-1 opacity-70" :data-test="`foto-fora-${g.key}-${p.id}`">
            <div class="h-16 overflow-hidden rounded bg-surface-2"><img v-if="srcOf(p)" :src="srcOf(p)" loading="lazy" decoding="async" :alt="label(p)" class="h-full w-full object-contain" /></div>
            <p class="truncate text-[10px] text-ink-3">{{ label(p) }}{{ p.approved ? '' : ' · não aprovada' }}</p>
            <button v-if="canEdit" type="button" class="btn-link inline-flex items-center gap-0.5 text-[11px]" :data-test="`foto-recolocar-${g.key}-${p.id}`" @click="putBack(g.key, i)"><ArrowUturnLeftIcon class="h-3 w-3" /> Recolocar</button>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
