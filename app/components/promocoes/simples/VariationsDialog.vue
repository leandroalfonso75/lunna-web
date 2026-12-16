<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'

/**
 * Pergunta se uma ação de Promoções vale também para as outras variações do mesmo produto que estão na mesma situação
 * (pedido do usuário em 09/12/2026): lista quais e quantas, com "Só este" e "Aplicar a todas (N)". Sem outras variações,
 * mostra só a confirmação (e o aviso, quando houver).
 */
const props = defineProps<{
  title: string
  message: string
  /** Aviso destacado (ex.: aguardar a sincronização do custo). */
  warning?: string
  siblings: { item_id: string; title: string }[]
  busy?: boolean
  /** Pergunta sobre as outras variações (padrão: "na mesma situação"). */
  question?: string
  /** Rótulos dos botões (padrão: "Só este" e "Aplicar a todas (N)"). */
  onlyLabel?: string
  allLabel?: string
}>()
const emit = defineEmits<{ choose: [all: boolean]; cancel: [] }>()

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape' && !props.busy) emit('cancel')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" data-test="caixa-variacoes" @click.self="!busy && emit('cancel')">
    <div class="panel w-full max-w-lg p-5" role="dialog" aria-modal="true" :aria-label="title">
      <h2 class="text-[18px] font-bold text-ink">{{ title }}</h2>
      <p class="mt-1 text-[14px] text-ink-2">{{ message }}</p>
      <p v-if="warning" class="mt-3 rounded-[10px] border border-warning bg-warning-soft px-3 py-2 text-[14px] text-ink" role="note" data-test="aviso-caixa">{{ warning }}</p>
      <template v-if="siblings.length">
        <p class="mt-3 text-[14px] font-semibold text-ink" data-test="pergunta-variacoes">
          <template v-if="question">{{ question }}</template>
          <template v-else>{{ siblings.length === 1 ? 'Outra variação do produto está' : `Outras ${siblings.length} variações do produto estão` }} na mesma situação:</template>
        </p>
        <ul class="mt-1 max-h-44 space-y-1 overflow-y-auto rounded-[10px] bg-surface-2 p-2 text-[13px] text-ink-2">
          <li v-for="s in siblings" :key="s.item_id" class="truncate" :title="s.title"><span class="text-ink-3">{{ s.item_id }}</span> · {{ s.title }}</li>
        </ul>
      </template>
      <div class="mt-4 flex flex-wrap justify-end gap-2">
        <button type="button" class="nbtn-ghost" :disabled="busy" @click="emit('cancel')">Cancelar</button>
        <button type="button" :class="siblings.length ? 'nbtn-secondary' : 'nbtn-primary'" :disabled="busy" data-test="so-este" @click="emit('choose', false)">
          <span v-if="busy" class="nbtn-spin" aria-hidden="true" />{{ siblings.length ? (onlyLabel ?? 'Só este') : 'Confirmar' }}
        </button>
        <button v-if="siblings.length" type="button" class="nbtn-primary" :disabled="busy" data-test="aplicar-todas" @click="emit('choose', true)">
          {{ allLabel ?? `Aplicar a todas (${siblings.length + 1})` }}
        </button>
      </div>
    </div>
  </div>
</template>
