<script setup lang="ts">
import { PhotoIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import type { Asset } from '../../lib/catalogProducts'
import type { ReferenceBlock } from '../../lib/variationImages'

/** Miniatura de uma foto de referência; com variações, mostra (e muda) de qual variação ela é (18/12/2026). */
defineProps<{ asset: Asset; thumb?: string; canEdit: boolean; blocks?: ReferenceBlock[] }>()
const emit = defineEmits<{ remove: []; move: [string] }>()
</script>

<template>
  <div class="w-20" data-test="produto-foto-ref">
    <div class="relative flex h-20 w-20 items-center justify-center overflow-hidden rounded border border-line">
      <img v-if="thumb" :src="thumb" alt="" class="h-full w-full object-cover" />
      <PhotoIcon v-else class="h-8 w-8 text-ink-3" aria-hidden="true" />
      <button v-if="canEdit" type="button" class="absolute right-0.5 top-0.5 rounded-full bg-white/90 p-0.5" aria-label="Tirar foto" @click="emit('remove')"><XMarkIcon class="h-3.5 w-3.5" /></button>
    </div>
    <select v-if="canEdit && blocks?.length" class="mt-1 h-6 w-full rounded border border-line bg-surface px-0.5 text-[11px] text-ink-2" :value="asset.variation_key ?? ''" aria-label="De qual variação é esta foto" @change="emit('move', ($event.target as HTMLSelectElement).value)">
      <option value="">Geral</option>
      <option v-for="b in blocks" :key="b.key" :value="b.key">{{ b.label }}</option>
    </select>
  </div>
</template>
