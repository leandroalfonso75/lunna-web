<script setup lang="ts">
import { ExclamationTriangleIcon } from '@heroicons/vue/24/outline'

/** Imagens diferentes por variação exigem ao menos uma foto em cada uma (19/12/2026): diz qual falta e leva até lá. */
defineProps<{ text: string | null }>()
const emit = defineEmits<{ show: [] }>()
</script>

<template>
  <div v-if="text" class="flex w-full flex-wrap items-center gap-2 rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink" role="alert" data-test="fotos-faltando">
    <ExclamationTriangleIcon class="h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
    <span class="min-w-0 flex-1">{{ text }}</span>
    <button type="button" class="btn-link p-0 text-[13px]" @click="emit('show')">Anexar fotos</button>
  </div>
</template>
