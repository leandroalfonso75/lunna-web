<script setup lang="ts">
import { computed, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { catalogClient, type CatalogProduct } from '../../lib/catalogProducts'
import { shrinkImage } from '../../lib/imageUpload'
import { MAX_REFS_TOTAL, REFS_PER_VARIATION, matchVariation, referenceBlocks, referenceLimit } from '../../lib/variationImages'
import RefPhoto from './RefPhoto.vue'

/**
 * Fotos de referência em produto com variações (18/12/2026, pedido do dono): basta informar QUANTAS variações o anúncio
 * tem; cada uma ganha um bloco de até 6 fotos (80 no total). Quando as variações são cadastradas, os blocos passam para
 * elas na mesma ordem, e dá para trocar.
 */
const props = defineProps<{ product: CatalogProduct; canEdit: boolean; thumbs: Record<number, string> }>()
const emit = defineEmits<{ update: [CatalogProduct] }>()

const { $api } = useNuxtApp()
const client = catalogClient($api as never)
const toast = useToast()

const MAX_VARIATIONS = 50
const busy = ref(false)
const blocks = computed(() => referenceBlocks(props.product))
const photos = computed(() => props.product.assets.filter((a) => a.kind === 'referencia'))
const of = (key: string) => photos.value.filter((a) => a.variation_key === key)
const limit = computed(() => referenceLimit(props.product))
const full = computed(() => photos.value.length >= limit.value)

async function run(fn: () => Promise<CatalogProduct>, fail: string) {
  if (busy.value) return
  busy.value = true
  try { emit('update', await fn()) } catch (e) { toast.error(apiErrorMessage(e, fail)) } finally { busy.value = false }
}
function setCount(ev: Event) {
  const input = ev.target as HTMLInputElement
  const n = Math.min(MAX_VARIATIONS, Math.max(0, Math.floor(Number(input.value) || 0)))
  input.value = String(n)
  void run(() => client.update(props.product.id, { reference_variations: n }), 'Não foi possível salvar a quantidade de variações.')
}

// grade montada e ainda não salva: o servidor precisa saber quantos blocos existem
async function ensureBlocks() {
  if (props.product.variations.some((v) => !v.key) && blocks.value.length > (props.product.reference_variations ?? 0)) {
    await client.update(props.product.id, { reference_variations: blocks.value.length })
  }
}

/** key null: distribui pelo nome do arquivo; sem achar a variação, a foto fica nas gerais */
async function upload(files: File[], key: string | null) {
  if (!files.length || busy.value) return
  busy.value = true
  const general: string[] = []
  const errors: string[] = []
  const names = blocks.value.map((b) => ({ key: b.key, sku: b.sku, attrs: { ...b.attrs, bloco: `variacao ${b.n}` } }))
  try {
    await ensureBlocks()
    for (const f of files) {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(f.type)) { errors.push(`${f.name}: use PNG, JPG ou WEBP.`); continue }
      const to = key ?? matchVariation(f.name, names)
      try {
        await client.addAsset(props.product.id, await shrinkImage(f), f.name, to)
        if (!to) general.push(f.name)
      } catch (e) { errors.push(`${f.name}: ${apiErrorMessage(e, 'não foi possível anexar.')}`) }
    }
    emit('update', await client.get(props.product.id))
  } catch (e) { errors.push(apiErrorMessage(e, 'Não foi possível atualizar as fotos.')) } finally { busy.value = false }
  if (errors.length) toast.error(`${errors.slice(0, 3).join(' ')}${errors.length > 3 ? ` E mais ${errors.length - 3}.` : ''}`)
  else if (general.length) toast.success(`${general.length} ${general.length === 1 ? 'foto ficou' : 'fotos ficaram'} em "Fotos gerais", sem variação no nome do arquivo. Escolha a variação embaixo de cada uma.`)
}
function onFiles(ev: Event, key: string | null) {
  const input = ev.target as HTMLInputElement
  const files = Array.from(input.files ?? [])
  input.value = ''
  void upload(files, key)
}
function onPaste(ev: ClipboardEvent, key: string) {
  const files = Array.from(ev.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'))
  if (!files.length || !props.canEdit) return
  ev.preventDefault()
  ev.stopPropagation()
  void upload(files, key)
}
const remove = (id: number) => run(async () => { await client.removeAsset(id); return client.get(props.product.id) }, 'Não foi possível tirar a foto.')
const move = (id: number, key: string) => run(async () => { await ensureBlocks(); return client.moveReference(id, key) }, 'Não foi possível mudar a foto de variação.')
const swap = (from: string, to: string) => { if (from !== to) void run(() => client.swapReferences(props.product.id, from, to), 'Não foi possível trocar as fotos.') }
</script>

<template>
  <div class="space-y-3 rounded-card border border-line p-3" data-test="refs-variacoes">
    <div class="flex flex-wrap items-end gap-x-4 gap-y-2">
      <label class="text-[13px]">
        <span class="mb-1 block font-semibold text-ink">Quantas variações o anúncio tem?</span>
        <input type="number" min="0" :max="MAX_VARIATIONS" class="input h-9 w-28" :value="product.reference_variations || product.variations.length || ''" :disabled="!canEdit || busy" placeholder="Ex.: 3" data-test="refs-quantidade" @change="setCount" />
      </label>
      <p class="min-w-[240px] flex-1 text-[12px] text-ink-3">Só a quantidade; os dados de cada variação podem ser preenchidos depois. Cada variação precisa de ao menos 1 foto e aceita até {{ REFS_PER_VARIATION }}, com o máximo de {{ MAX_REFS_TOTAL }} no total.</p>
      <p v-if="blocks.length" class="text-[13px] font-semibold" :class="full ? 'text-warning' : 'text-ink'" data-test="refs-contador">{{ photos.length }} de {{ limit }} fotos</p>
    </div>

    <template v-if="blocks.length">
      <div v-if="canEdit" class="flex flex-wrap items-center gap-3">
        <label class="btn-secondary h-9 cursor-pointer" :class="{ 'pointer-events-none opacity-50': busy || full }">{{ busy ? 'Aguarde…' : 'Anexar várias fotos' }}
          <input type="file" accept="image/png,image/jpeg,image/webp" multiple class="hidden" :disabled="busy || full" data-test="refs-anexar-varias" @change="onFiles($event, null)" /></label>
        <span class="text-[12px] text-ink-3">Dá para anexar várias fotos de uma vez, e a IA acha a variação pelo SKU ou pelo nome do arquivo.</span>
      </div>
      <div class="grid max-h-[560px] gap-2 overflow-y-auto md:grid-cols-2 xl:grid-cols-3">
        <div v-for="b in blocks" :key="b.key" :tabindex="canEdit ? 0 : -1" class="rounded-card border p-2 outline-none focus:border-primary" :class="of(b.key).length ? 'border-line' : 'border-warning bg-warning-soft'" :data-falta-foto="of(b.key).length ? undefined : ''" :title="canEdit ? 'Clique aqui e cole (Ctrl+V) uma imagem' : undefined" :data-test="`refs-bloco-${b.n}`" @paste="onPaste($event, b.key)">
          <div class="mb-1.5 flex items-center justify-between gap-2">
            <p class="truncate text-[13px] font-semibold text-ink" :title="b.label">{{ b.label }} <span class="font-normal text-ink-3">{{ of(b.key).length }}/{{ REFS_PER_VARIATION }}</span><span v-if="!of(b.key).length" class="ml-1 text-[12px] font-semibold text-warning">falta foto</span></p>
            <select v-if="canEdit && b.named && of(b.key).length" class="h-6 w-28 rounded border border-line bg-surface px-0.5 text-[11px] text-ink-2" :value="b.key" :disabled="busy" :aria-label="`Estas fotos são de outra variação? Trocar ${b.label}`" title="Se estas fotos são de outra variação, escolha qual: as duas trocam de lugar" @change="swap(b.key, ($event.target as HTMLSelectElement).value)">
              <option v-for="x in blocks" :key="x.key" :value="x.key">{{ x.key === b.key ? 'Trocar com…' : x.label }}</option>
            </select>
          </div>
          <div class="flex flex-wrap gap-1.5">
            <RefPhoto v-for="a in of(b.key)" :key="a.id" :asset="a" :thumb="thumbs[a.id]" :can-edit="canEdit" :blocks="blocks" @remove="remove(a.id)" @move="move(a.id, $event)" />
            <label v-if="canEdit && of(b.key).length < REFS_PER_VARIATION && !full" class="flex h-20 w-20 cursor-pointer items-center justify-center rounded border-2 border-dashed border-line text-center text-[12px] text-ink-3 hover:border-primary hover:text-primary" :class="{ 'pointer-events-none opacity-50': busy }">+ Fotos
              <input type="file" accept="image/png,image/jpeg,image/webp" multiple class="hidden" :disabled="busy" :aria-label="`Anexar fotos de ${b.label}`" @change="onFiles($event, b.key)" /></label>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>
