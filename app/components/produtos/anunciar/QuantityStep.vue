<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { resizeListings, type Listing, type Slot } from '../../../lib/catalogPublications'

/**
 * "Anunciar / Publicar" › "Quantos anúncios você vai publicar?" (passo obrigatório depois do canal, 01/12/2026).
 * Vem com a quantidade do rascunho. O mesmo número mantém tudo; mais acrescenta linhas vazias; menos pede confirmação
 * antes de tirar linhas já preenchidas.
 */
const props = defineProps<{ listings: Listing[]; slots: Slot[]; max: number; titlePool?: string[] }>()
const emit = defineEmits<{ confirm: [Listing[]] }>()

const qty = ref(Math.max(props.listings.length, 1))
watch(() => props.listings.length, (n) => { qty.value = Math.max(n, 1) })
const confirmingCut = ref(false)
const n = computed(() => Math.min(Math.max(Math.floor(Number(qty.value) || 1), 1), props.max))
const filled = (l: Listing) => !!(l.title?.trim() || Object.values(l.eans ?? {}).some((e) => e?.trim()))
const cutFilled = computed(() => props.listings.slice(n.value).filter(filled).length)

function submit() {
  if (n.value < props.listings.length && cutFilled.value && !confirmingCut.value) { confirmingCut.value = true; return }
  confirmingCut.value = false
  emit('confirm', resizeListings(props.listings, n.value, props.slots, props.titlePool ?? []))
}
</script>

<template>
  <section class="card space-y-3 p-5" data-test="anunciar-quantidade-passo">
    <h2 class="text-[17px] font-semibold text-ink">Quantos anúncios você vai publicar?</h2>
    <p class="text-[13px] text-ink-3">
      Cada anúncio leva todas as variações do produto{{ slots.length > 1 ? ` (${slots.length})` : '' }}.
      <template v-if="listings.some(filled)">O rascunho tem {{ listings.length }} {{ listings.length === 1 ? 'anúncio' : 'anúncios' }}; o que já foi preenchido fica.</template>
      <template v-if="titlePool?.length"> Os títulos sugeridos na criação do produto ({{ titlePool.length }}) preenchem os anúncios, um em cada; os que sobrarem ficam para os próximos anúncios.</template>
    </p>
    <form class="flex flex-wrap items-center gap-2" @submit.prevent="submit">
      <input v-model.number="qty" type="number" min="1" :max="max" class="input h-10 w-24 text-center text-[16px]" aria-label="Quantidade de anúncios" data-test="quantidade-passo-input" @input="confirmingCut = false" />
      <button type="submit" class="btn-primary h-10" data-test="quantidade-passo-continuar">{{ confirmingCut ? 'Tirar e continuar' : 'Continuar' }}</button>
    </form>
    <p v-if="confirmingCut" class="rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink" data-test="quantidade-passo-aviso">
      Com {{ n }} {{ n === 1 ? 'anúncio' : 'anúncios' }}, {{ cutFilled }} {{ cutFilled === 1 ? 'anúncio já preenchido sai' : 'anúncios já preenchidos saem' }} do rascunho. Clique em "Tirar e continuar" para confirmar ou mude o número.
    </p>
  </section>
</template>
