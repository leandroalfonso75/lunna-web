<script setup lang="ts">
import AiBrands from '../../ui/AiBrands.vue'
import { ArrowDownTrayIcon, ArrowUpTrayIcon, ExclamationTriangleIcon, SparklesIcon, TrashIcon } from '@heroicons/vue/24/outline'
import { computed, reactive, ref } from 'vue'
import { LISTING_TYPE_LABELS, resizeListings, rowIssues, type Listing, type SheetPreview, type Slot } from '../../../lib/catalogPublications'

/**
 * "Anunciar / Publicar" (30/11/2026): quantidade de anúncios e a tabela — um anúncio por linha, com título (contador ao
 * vivo), preço, tipo (Clássico/Premium) e EAN de cada variação. "Sugerir títulos" fica acima da coluna dos títulos.
 * Planilha: "Baixar modelo de planilha de anúncios" (à esquerda) e "Fazer upload da planilha de anúncios" (à direita),
 * com a prévia linha a linha antes de preencher a tabela.
 */
const props = defineProps<{
  listings: Listing[]; slots: Slot[]; max: number; maxListings: number; canEdit: boolean
  suggesting?: boolean; downloading?: boolean; uploading?: boolean; preview?: SheetPreview | null
}>()
const emit = defineEmits<{
  'update:listings': [Listing[]]; suggest: [boolean]; download: [number]; upload: [File]; applyPreview: []; closePreview: []
}>()

const variations = computed(() => props.slots.length > 1 || (props.slots[0]?.name ?? null) !== null)
const issues = computed(() => rowIssues(props.listings, props.slots, props.max))
const qty = computed({
  get: () => props.listings.length,
  set: (n: number) => emit('update:listings', resizeListings(props.listings, Math.min(Math.max(Number(n) || 1, 1), props.maxListings), props.slots))
})
const SHOW = 6
const expanded = reactive<Record<string, boolean>>({})
const suggestMode = ref<'vazios' | 'todos'>('vazios')
const emptyCount = computed(() => props.listings.filter((l) => !l.title?.trim()).length)
const fileInput = ref<HTMLInputElement | null>(null)

function patch(i: number, change: Partial<Listing>) {
  const list = props.listings.map((l, j) => (j === i ? { ...l, ...change } : l))
  emit('update:listings', list)
}
function setEan(i: number, slotKey: string, value: string) {
  const l = props.listings[i]!
  patch(i, { eans: { ...l.eans, [slotKey]: value.replace(/\s/g, '') } })
}
function setPrice(i: number, value: string) {
  const raw = String(value).replace(/[R$\s]/g, '')
  const n = Number(raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw) // 1.299,90 ou 279.90
  patch(i, { price: value === '' || Number.isNaN(n) ? null : Math.round(n * 100) / 100 })
}
function remove(i: number) {
  if (props.listings.length <= 1) return
  emit('update:listings', props.listings.filter((_, j) => j !== i))
}
function priceText(p: number | null) { return p === null || p === undefined ? '' : Number(p).toFixed(2).replace('.', ',') }
function counterClass(t: string) {
  const n = (t ?? '').trim().length
  return n > props.max ? 'text-danger font-semibold' : n >= props.max - 5 ? 'text-warning' : 'text-ink-3'
}
function visibleSlots(l: Listing) { return expanded[l.key] ? props.slots : props.slots.slice(0, SHOW) }
function onFile(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]
  if (f) emit('upload', f)
  if (fileInput.value) fileInput.value.value = ''
}
const previewErrors = computed(() => props.preview?.rows.filter((r) => r.errors.length) ?? [])
</script>

<template>
  <section id="sec-anuncios" class="card space-y-4 p-5" data-test="anunciar-anuncios">
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 class="text-[16px] font-semibold text-ink">Anúncios</h2>
        <p class="text-[12px] text-ink-3">Um anúncio por linha. Cada anúncio leva todas as variações do produto{{ variations ? ` (${slots.length})` : '' }}, com o EAN de cada uma.</p>
      </div>
      <label class="flex items-center gap-2 text-[13px] font-semibold text-ink">
        Quantidade de anúncios a publicar
        <input v-model.number="qty" type="number" min="1" :max="maxListings" class="input h-9 w-20 text-center" :disabled="!canEdit" data-test="anuncios-quantidade" />
      </label>
    </div>

    <div class="space-y-2 rounded-card border border-line bg-surface-2 px-3 py-3" data-test="anuncios-planilha">
      <p class="text-[12px] text-ink-2">Muitos anúncios ou muitas variações? Preencha pela planilha: uma linha por anúncio e variação, com o EAN de cada variação (não obrigatório).</p>
      <div class="flex flex-wrap items-center gap-2">
      <button type="button" class="btn-secondary h-9 gap-1" :disabled="downloading" data-test="planilha-baixar" @click="emit('download', listings.length)">
        <ArrowDownTrayIcon class="h-4 w-4" aria-hidden="true" /> {{ downloading ? 'Gerando…' : 'Baixar modelo de planilha de anúncios' }}
      </button>
      <button type="button" class="btn-secondary h-9 gap-1" :disabled="!canEdit || uploading" data-test="planilha-upload" @click="fileInput?.click()">
        <ArrowUpTrayIcon class="h-4 w-4" aria-hidden="true" /> {{ uploading ? 'Lendo…' : 'Fazer upload da planilha de anúncios' }}
      </button>
      </div>
      <input ref="fileInput" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" class="hidden" data-test="planilha-arquivo" @change="onFile" />
    </div>

    <!-- prévia da planilha -->
    <div v-if="preview" class="space-y-3 rounded-card border p-3" :class="preview.errors ? 'border-warning bg-warning-soft' : 'border-success bg-success-soft'" data-test="planilha-previa">
      <p class="text-[13px] font-semibold text-ink">
        Planilha lida: {{ preview.listings.length }} {{ preview.listings.length === 1 ? 'anúncio' : 'anúncios' }}, {{ preview.rows.length }} linhas
        <span v-if="preview.errors"> · {{ previewErrors.length }} {{ previewErrors.length === 1 ? 'linha com erro' : 'linhas com erro' }}</span>
        <span v-else> · sem erros</span>
      </p>
      <p v-for="g in preview.global" :key="g" class="text-[13px] text-danger">{{ g }}</p>
      <div v-if="preview.rows.length" class="max-h-72 overflow-auto rounded border border-line bg-surface">
        <table class="w-full text-[12px]">
          <thead class="sticky top-0 bg-surface-2 text-left text-ink-3">
            <tr><th class="px-2 py-1">Linha</th><th class="px-2 py-1">Anúncio</th><th class="px-2 py-1">Título</th><th class="px-2 py-1">Preço</th><th class="px-2 py-1">Tipo</th><th class="px-2 py-1">Variação</th><th class="px-2 py-1">SKU</th><th class="px-2 py-1">EAN</th><th class="px-2 py-1">Erros</th></tr>
          </thead>
          <tbody>
            <tr v-for="r in preview.rows" :key="r.line" class="border-t border-line" :class="r.errors.length ? 'bg-danger-soft' : ''" :data-test="`previa-linha-${r.line}`">
              <td class="px-2 py-1">{{ r.line }}</td><td class="px-2 py-1">{{ r.listing }}</td><td class="max-w-[280px] truncate px-2 py-1" :title="r.title">{{ r.title }}</td>
              <td class="px-2 py-1">{{ r.price }}</td><td class="px-2 py-1">{{ r.type }}</td><td class="px-2 py-1">{{ r.variation }}</td><td class="px-2 py-1">{{ r.sku }}</td>
              <td class="px-2 py-1 font-mono">{{ r.ean }}</td><td class="px-2 py-1 text-danger">{{ r.errors.join(' · ') }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn-primary h-9" :disabled="!preview.listings.length" data-test="planilha-aplicar" @click="emit('applyPreview')">Preencher a tabela com a planilha</button>
        <button type="button" class="btn-secondary h-9" data-test="planilha-fechar" @click="emit('closePreview')">Descartar</button>
        <span v-if="preview.errors" class="text-[12px] text-ink-2">As linhas com erro também entram; a conferência abaixo continua apontando o que falta corrigir.</span>
      </div>
    </div>

    <p v-if="canEdit && emptyCount" class="rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink" data-test="titulos-vazios">
      {{ emptyCount === 1 ? '1 anúncio está' : `${emptyCount} anúncios estão` }} sem título: os títulos sugeridos na criação do produto acabaram.
      Use "Sugerir títulos" com "Só os vazios e os acima do limite" para preencher.
    </p>
    <div class="overflow-x-auto">
      <table class="w-full min-w-[1000px] text-[13px]" data-test="anuncios-tabela">
        <thead>
          <tr class="border-b border-line text-left align-bottom text-ink-3">
            <th class="w-10 px-2 py-2">#</th>
            <th class="min-w-[440px] px-2 py-2">
              <div class="mb-1 flex flex-wrap items-center gap-2">
                <button type="button" class="btn-primary h-8 gap-1 px-3 text-[13px]" :disabled="!canEdit || suggesting" data-test="sugerir-titulos" @click="emit('suggest', suggestMode === 'vazios')">
                  <SparklesIcon class="h-4 w-4" aria-hidden="true" /> {{ suggesting ? 'Sugerindo…' : 'Sugerir títulos' }}
                </button>
                <AiBrands use="text" />
                <select v-model="suggestMode" class="input h-8 w-auto py-0 text-[12px]" :disabled="!canEdit || suggesting" aria-label="Quais títulos sugerir" data-test="sugerir-modo">
                  <option value="vazios">Só os vazios e os acima do limite</option>
                  <option value="todos">Todos de novo</option>
                </select>
              </div>
              Título <span class="font-normal">(até {{ max }} caracteres)</span>
            </th>
            <th class="w-32 px-2 py-2">Preço (R$)</th>
            <th class="w-36 px-2 py-2">Tipo de anúncio</th>
            <th class="w-[300px] px-2 py-2">EAN{{ variations ? ' por variação' : '' }} <span class="font-normal">(não obrigatório)</span></th>
            <th class="w-10 px-2 py-2" />
          </tr>
        </thead>
        <tbody>
          <tr v-for="(l, i) in listings" :key="l.key" class="border-b border-line align-top" :data-test="`anuncio-linha-${i + 1}`">
            <td class="px-2 py-2 font-semibold text-ink-2">{{ i + 1 }}</td>
            <td class="px-2 py-2">
              <input :value="l.title" class="input h-9" :class="(l.title ?? '').trim().length > max ? 'border-danger' : ''" :disabled="!canEdit" :aria-label="`Título do anúncio ${i + 1}`" :data-test="`titulo-${i + 1}`" @input="patch(i, { title: ($event.target as HTMLInputElement).value })" />
              <div class="mt-1 flex items-start justify-between gap-2 text-[11px]">
                <span class="text-danger">{{ (issues[l.key] ?? []).filter((x) => x.startsWith('título')).join(' · ') }}</span>
                <span :class="counterClass(l.title)" :data-test="`contador-${i + 1}`">{{ (l.title ?? '').trim().length }}/{{ max }}</span>
              </div>
            </td>
            <td class="px-2 py-2">
              <input :value="priceText(l.price)" inputmode="decimal" class="input h-9 text-right" :disabled="!canEdit" :aria-label="`Preço do anúncio ${i + 1}`" :data-test="`preco-${i + 1}`" @change="setPrice(i, ($event.target as HTMLInputElement).value)" />
            </td>
            <td class="px-2 py-2">
              <select :value="l.type" class="input h-9" :disabled="!canEdit" :aria-label="`Tipo do anúncio ${i + 1}`" :data-test="`tipo-${i + 1}`" @change="patch(i, { type: ($event.target as HTMLSelectElement).value as Listing['type'] })">
                <option v-for="(label, key) in LISTING_TYPE_LABELS" :key="key" :value="key">{{ label }}</option>
              </select>
            </td>
            <td class="px-2 py-2">
              <div class="space-y-1">
                <label v-for="s in visibleSlots(l)" :key="s.key" class="flex items-center gap-2">
                  <span v-if="variations" class="w-20 shrink-0 truncate text-[12px] font-semibold text-ink-2" :title="`${s.name} · SKU ${s.sku ?? '—'}`">{{ s.name }}</span>
                  <input
                    :value="l.eans[s.key] ?? ''"
                    inputmode="numeric"
                    class="input h-8 font-mono text-[12px]"
                    :class="(issues[l.key] ?? []).some((x) => x.includes(`EAN ${l.eans[s.key]} `)) ? 'border-danger' : ''"
                    :disabled="!canEdit"
                    :placeholder="s.gtin ? `EAN (cadastro: ${s.gtin})` : 'EAN (não obrigatório)'"
                    :aria-label="variations ? `EAN da variação ${s.name} no anúncio ${i + 1}` : `EAN do anúncio ${i + 1}`"
                    :data-test="`ean-${i + 1}-${s.key}`"
                    @input="setEan(i, s.key, ($event.target as HTMLInputElement).value)"
                  />
                </label>
                <button v-if="slots.length > SHOW" type="button" class="btn-link text-[12px]" @click="expanded[l.key] = !expanded[l.key]">
                  {{ expanded[l.key] ? 'Mostrar menos' : `Mostrar as outras ${slots.length - SHOW} variações` }}
                </button>
                <p v-for="x in (issues[l.key] ?? []).filter((x) => x.startsWith('EAN'))" :key="x" class="flex items-center gap-1 text-[11px] text-danger">
                  <ExclamationTriangleIcon class="h-3.5 w-3.5" aria-hidden="true" /> {{ x }}
                </p>
              </div>
            </td>
            <td class="px-2 py-2">
              <button v-if="canEdit && listings.length > 1" type="button" class="rounded p-1 text-ink-3 hover:text-danger" :aria-label="`Tirar o anúncio ${i + 1}`" @click="remove(i)"><TrashIcon class="h-4 w-4" /></button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
