<script setup lang="ts">
/**
 * "Criar imagens diferentes por variação" (18/12/2026; antes das fotos de referência desde 19/12): desmarcada, um conjunto
 * de imagens vale para todas. A mesma escolha aparece em Referências e em Fotos do anúncio.
 */
defineProps<{ checked: boolean; disabled?: boolean; note?: string }>()
const emit = defineEmits<{ change: [boolean] }>()
</script>

<template>
  <label class="flex items-start gap-3 rounded-card border-2 border-primary bg-primary-soft px-4 py-3" :class="disabled ? 'opacity-70' : 'cursor-pointer'">
    <input type="checkbox" class="mt-0.5 h-5 w-5" :checked="checked" :disabled="disabled" data-test="por-variacao-caixa" @change="emit('change', ($event.target as HTMLInputElement).checked)" />
    <span>
      <span class="block text-[14px] font-semibold text-ink">Criar imagens diferentes por variação</span>
      <span class="block text-[12px] text-ink-2">Desmarcada, as mesmas imagens valem para todas as variações. Marque para escolher quais imagens mudam em cada uma, como o tom de pele da modelo, em caso de maquiagens, por exemplo.</span>
      <span v-if="note" class="mt-1 block text-[12px] font-semibold text-ink">{{ note }}</span>
    </span>
  </label>
</template>
