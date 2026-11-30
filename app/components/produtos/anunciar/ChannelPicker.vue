<script setup lang="ts">
import { computed } from 'vue'
import { ML_YELLOW, type Channel } from '../../../lib/catalogPublications'

/**
 * "Anunciar / Publicar" (30/11/2026): escolha do canal de venda. Aparecem só os canais conectados à conta; hoje o
 * Mercado Livre (botão amarelo com o logo, cantos arredondados). Outro canal entra na lista vinda da API.
 */
const props = defineProps<{ channels: Channel[] }>()
const emit = defineEmits<{ choose: [string] }>()

const connected = computed(() => props.channels.filter((c) => c.connected))
const LOGOS: Record<string, string> = { mercado_livre: '/logistica/ml-oval.png' }
const COLORS: Record<string, { bg: string; fg: string }> = { mercado_livre: { bg: ML_YELLOW, fg: '#2D3277' } }
</script>

<template>
  <section class="card space-y-4 p-5" data-test="anunciar-canais">
    <div>
      <h2 class="text-[17px] font-semibold text-ink">Em qual canal o produto será anunciado?</h2>
      <p class="text-[13px] text-ink-3">Escolha o canal de venda. Aparecem os canais conectados à sua conta no Lunna.</p>
    </div>
    <div v-if="connected.length" class="flex flex-wrap gap-3">
      <button
        v-for="c in connected"
        :key="c.key"
        type="button"
        class="flex h-14 min-w-[240px] items-center gap-3 rounded-2xl px-5 text-[16px] font-semibold shadow-sm transition hover:brightness-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
        :style="{ backgroundColor: COLORS[c.key]?.bg, color: COLORS[c.key]?.fg }"
        :data-test="`canal-${c.key}`"
        @click="emit('choose', c.key)"
      >
        <img v-if="LOGOS[c.key]" :src="LOGOS[c.key]" alt="" class="h-8 w-auto" />
        {{ c.name }}
      </button>
    </div>
    <p v-else class="rounded-card border border-line bg-surface-2 px-3 py-3 text-[13px] text-ink-2" data-test="anunciar-sem-canal">
      Nenhum canal de venda conectado. Conecte a conta do Mercado Livre em
      <NuxtLink to="/configuracoes?aba=contas" class="btn-link">Configurações › Contas</NuxtLink>.
    </p>
  </section>
</template>
