<script setup lang="ts">
import { computed } from 'vue'
import { useSessionStore } from '../../stores/session'

/**
 * Logotipos da IA usada pelo botão ao lado (19/12/2026, pedido do dono): `text` = textos; `image` = gerar imagens (um
 * modelo gera, outro confere). As marcas vêm do servidor, pelos modelos do Painel do Lunna: trocando o modelo, o
 * logotipo acompanha. Arquivos dos sites oficiais, sem alteração. Todo botão novo que chama a IA leva este componente.
 */
const props = defineProps<{ use: 'text' | 'image'; small?: boolean }>()
const LOGOS: Record<string, { name: string; src: string }> = {
  claude: { name: 'Claude', src: '/brands/claude.svg' },
  gemini: { name: 'Gemini', src: '/brands/gemini.svg' }
}
const session = useSessionStore()
const list = computed(() => (session.company?.ai_brands?.[props.use] ?? []).flatMap((b) => LOGOS[b] ?? []))
</script>

<template>
  <span v-if="list.length" class="inline-flex shrink-0 items-center gap-1.5 align-middle" :title="`Usa ${list.map((l) => l.name).join(' e ')}`" data-test="ia-logos">
    <img v-for="l in list" :key="l.name" :src="l.src" :alt="l.name" :class="small ? 'h-4 w-4' : 'h-6 w-6'" />
  </span>
</template>
