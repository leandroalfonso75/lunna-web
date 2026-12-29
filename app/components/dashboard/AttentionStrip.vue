<script setup lang="ts">
import { ArrowRightIcon, CheckCircleIcon, ExclamationCircleIcon, ExclamationTriangleIcon, InformationCircleIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, ref } from 'vue'
import type { AttentionItem } from '../../lib/dashboard'
import { useSessionStore } from '../../stores/session'

/**
 * "Precisa da sua atenção" (novo layout, 27/11/2026): o que espera o vendedor, do mais urgente ao que pode esperar,
 * cada item com o número, o porquê e um atalho para resolver. Sem nada pendente, um aviso de que está tudo em dia.
 * Tom pelo ícone + texto, nunca só pela cor.
 * 29/12/2026 (pedido do dono): o quadro fica sempre aberto (todos os cards); cada card abre a página já filtrada; em
 * "Todas as contas" com mais de uma conta, pergunta antes em qual conta abrir (as páginas de destino são por conta),
 * com o número de cada uma.
 */
defineProps<{ items: AttentionItem[]; loading?: boolean }>()
const ICON = { danger: ExclamationCircleIcon, warning: ExclamationTriangleIcon, info: InformationCircleIcon }
const TONE = { danger: 'bg-danger-soft text-danger', warning: 'bg-warning-soft text-warning', info: 'bg-info-soft text-info' }

const session = useSessionStore()
const choosing = ref<AttentionItem | null>(null)
const accounts = computed(() => session.mlAccounts)

function go(item: AttentionItem, accountId: string | null) {
  if (accountId) session.selectAccount(accountId)
  choosing.value = null
  void navigateTo(item.to)
}

function open(item: AttentionItem) {
  const scope = session.generalAccountId
  if (scope && scope !== 'all') return go(item, scope)
  if (session.mlAccounts.length <= 1) return go(item, session.mlAccounts[0]?.id ?? null)
  // só uma conta tem o alerta: vai direto para ela
  const withCount = item.byAccount ? accounts.value.filter((a) => (item.byAccount![a.id] ?? 0) > 0) : []
  if (withCount.length === 1) return go(item, withCount[0]!.id)
  choosing.value = item
}
const countIn = (item: AttentionItem, id: string) => (item.byAccount ? item.byAccount[id] ?? 0 : null)
</script>

<template>
  <section class="panel p-4" aria-labelledby="atencao-titulo" data-test="atencao">
    <div class="mb-3 flex items-center justify-between gap-2">
      <h2 id="atencao-titulo" class="panel-title">Precisa da sua atenção <span v-if="items.length" class="ml-1 rounded-full bg-danger px-2 py-0.5 text-[13px] font-bold text-white">{{ items.length }}</span></h2>
      <span class="panel-sub hidden sm:block">Do mais urgente ao que pode esperar</span>
    </div>
    <div v-if="loading && !items.length" class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <div v-for="i in 4" :key="i" class="h-[76px] animate-pulse rounded-card bg-surface-2" />
    </div>
    <p v-else-if="!items.length" class="flex items-center gap-2 rounded-card bg-success-soft px-4 py-3 text-[14px] text-success" data-test="atencao-em-dia">
      <CheckCircleIcon class="h-5 w-5" aria-hidden="true" /> Tudo em dia: nenhuma pergunta, mensagem ou reclamação esperando, e nenhum alerta nos anúncios.
    </p>
    <div v-else class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <a
        v-for="item in items"
        :key="item.key"
        :href="item.to"
        class="group flex items-start gap-3 rounded-card border border-line p-3 transition-all hover:-translate-y-0.5 hover:border-primary hover:shadow-panel"
        data-test="atencao-item"
        @click.prevent="open(item)"
      >
        <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-card" :class="TONE[item.tone]"><component :is="ICON[item.tone]" class="h-5 w-5" aria-hidden="true" /></span>
        <span class="min-w-0 flex-1">
          <span class="flex items-start gap-2">
            <span class="text-[20px] font-semibold leading-none text-ink" style="font-variant-numeric: tabular-nums">{{ item.count }}</span>
            <span class="text-[14px] font-semibold leading-snug text-ink">{{ item.label }}</span>
          </span>
          <span class="mt-1 line-clamp-2 block text-[13px] text-ink-3">{{ item.detail }}</span>
        </span>
        <ArrowRightIcon class="mt-1 h-4 w-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" aria-hidden="true" />
      </a>
    </div>

    <!-- em qual conta abrir (Todas as contas, mais de uma conta) -->
    <div v-if="choosing" class="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true" aria-labelledby="atencao-conta-titulo" data-test="atencao-escolher-conta" @click.self="choosing = null">
      <div class="w-full max-w-sm rounded-panel bg-surface p-5 shadow-lift">
        <div class="mb-1 flex items-start justify-between gap-2">
          <p id="atencao-conta-titulo" class="text-[16px] font-semibold text-ink">Em qual conta você quer ver?</p>
          <button type="button" class="rounded-card p-1 text-ink-3 hover:bg-surface-2" aria-label="Fechar" @click="choosing = null"><XMarkIcon class="h-5 w-5" /></button>
        </div>
        <p class="mb-3 text-[13px] text-ink-3">{{ choosing.label }}: {{ choosing.count }} no total.</p>
        <div class="space-y-2">
          <button
            v-for="a in accounts" :key="a.id" type="button"
            class="flex w-full items-center gap-3 rounded-card border border-line px-3 py-2.5 text-left hover:border-primary hover:bg-primary-soft disabled:opacity-50"
            :disabled="countIn(choosing, a.id) === 0"
            :data-test="`atencao-conta-${a.nickname}`"
            @click="go(choosing, a.id)"
          >
            <span class="min-w-0 flex-1 truncate font-semibold text-ink">{{ a.nickname }}</span>
            <span v-if="countIn(choosing, a.id) !== null" class="text-[13px] text-ink-2" style="font-variant-numeric: tabular-nums">{{ countIn(choosing, a.id) }}</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
