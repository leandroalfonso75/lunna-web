<script setup lang="ts">
import { Squares2X2Icon } from '@heroicons/vue/24/outline'
import { computed } from 'vue'
import { useSessionStore } from '../../stores/session'
import { CHANNELS } from './navigation'

/**
 * Filtro das seções gerais (15/12/2026): "Todas as contas" (padrão, somadas) ou uma conta de canal de venda. Só aparece
 * com duas contas ou mais; com uma conta, as seções gerais já são dela.
 */
const session = useSessionStore()
const accounts = computed(() => session.mlAccounts)
const current = computed(() => session.generalAccountId)
const ml = CHANNELS.mercado_livre!
</script>

<template>
  <div v-if="accounts.length > 1" class="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Contas somadas nesta seção" data-test="filtro-contas">
    <button
      type="button"
      role="radio"
      :aria-checked="current === 'all'"
      class="inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors"
      :class="current === 'all' ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink-2 hover:border-primary hover:text-ink'"
      data-test="filtro-contas-todas"
      @click="session.setGeneralScope('all')"
    >
      <Squares2X2Icon class="h-4 w-4" aria-hidden="true" /> Todas as contas
    </button>
    <button
      v-for="a in accounts"
      :key="a.id"
      type="button"
      role="radio"
      :aria-checked="current === a.id"
      class="inline-flex h-8 items-center gap-1.5 rounded-full border pl-1 pr-3 text-[13px] font-medium transition-colors"
      :class="current === a.id ? 'border-primary bg-primary-soft text-ink' : 'border-line bg-surface text-ink-2 hover:border-primary hover:text-ink'"
      :data-test="`filtro-contas-${a.nickname}`"
      @click="session.setGeneralScope(a.id)"
    >
      <span class="flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-extrabold" :style="{ background: ml.bg, color: ml.ink }" aria-hidden="true">{{ ml.short }}</span>
      {{ a.nickname }}
    </button>
  </div>
</template>
