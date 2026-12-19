<script setup lang="ts">
import { computed } from 'vue'

/**
 * Logotipos da IA usada no botão ao lado (19/12/2026, pedido do dono). A lista vem do servidor, pelos modelos
 * configurados no Painel do Lunna: trocando o modelo, o logotipo acompanha. Arquivos dos sites oficiais, sem alteração.
 */
const props = defineProps<{ brands?: string[] }>()
const LOGOS: Record<string, { name: string; src: string }> = {
  claude: { name: 'Claude', src: '/brands/claude.svg' },
  gemini: { name: 'Gemini', src: '/brands/gemini.svg' }
}
const list = computed(() => (props.brands ?? []).map((b) => LOGOS[b]).filter((l) => !!l))
</script>

<template>
  <span v-if="list.length" class="inline-flex items-center gap-2" :title="`Usa ${list.map((l) => l.name).join(' e ')}`" data-test="ia-logos">
    <img v-for="l in list" :key="l.name" :src="l.src" :alt="l.name" class="h-6 w-6" />
  </span>
</template>
