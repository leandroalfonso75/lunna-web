<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { useSessionStore } from '../../stores/session'

/**
 * Créditos para imagens com IA (22/12/2026) ao lado dos botões que geram imagens: "Vai usar N créditos · você tem X";
 * sem saldo, o link para comprar. Empresa sem cobrança de créditos não vê nada. Relê o saldo ao abrir.
 */
const props = defineProps<{ need: number; max?: number }>()
const session = useSessionStore()
const { $api } = useNuxtApp()
const credits = computed(() => session.company?.image_credits ?? null)

onMounted(async () => {
  try {
    const data = await $api('/api/credits') as { balance: number; free: boolean }
    if (session.company) session.company = { ...session.company, image_credits: { balance: data.balance, free: data.free } }
  } catch { /* fica o saldo da sessão */ }
})

const text = computed(() => {
  const c = credits.value
  if (!c || c.free) return ''
  const range = props.max && props.max > props.need ? `de ${props.need} a ${props.max}` : String(props.need)
  return `Vai usar ${range} ${props.need === 1 && !(props.max && props.max > 1) ? 'crédito' : 'créditos'} · você tem ${c.balance}`
})
const short = computed(() => !!credits.value && !credits.value.free && credits.value.balance < props.need)
</script>

<template>
  <span v-if="text" class="text-[12px]" :class="short ? 'text-danger' : 'text-ink-3'" data-test="creditos-imagens">
    {{ text }}<template v-if="short"> · <NuxtLink to="/creditos" class="font-semibold text-primary underline">Comprar créditos</NuxtLink></template>
  </span>
</template>
