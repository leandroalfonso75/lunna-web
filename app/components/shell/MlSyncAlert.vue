<script setup lang="ts">
import { ExclamationTriangleIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { mlSyncAlert, sinceLabel } from '../../lib/mlSyncAlert'
import { useSessionStore } from '../../stores/session'
import type { MlAccount } from '../../types/api'

/**
 * Faixa no topo das páginas (nos dois layouts) quando a sincronização com o Mercado Livre parar: "Mercado Livre sem
 * atualizar desde HH:MM", com o motivo e, se for preciso, o caminho para autorizar de novo. Relê as contas a cada 2 min.
 * Ocupa a largura toda do conteúdo (não estreita a página).
 */
const session = useSessionStore()
const { $api } = useNuxtApp()
const now = ref(new Date())
let timer: ReturnType<typeof setInterval> | undefined

async function refresh() {
  now.value = new Date()
  try {
    const res = await ($api as <T>(url: string) => Promise<T>)<{ ml_accounts: MlAccount[] }>('/api/ml_accounts')
    session.setAccounts(res.ml_accounts)
  } catch {
    // sem rede para a API: o aviso fica como estava
  }
}
onMounted(() => {
  void refresh()
  timer = setInterval(refresh, 120_000)
})
onBeforeUnmount(() => clearInterval(timer))

const alert = computed(() => mlSyncAlert(session.selectedAccount, now.value))
</script>

<template>
  <div v-if="alert" class="nv flex flex-wrap items-center gap-x-3 gap-y-1 border-b px-4 py-2.5 text-[14px] md:px-6"
    :class="alert.kind === 'reauth' ? 'border-danger bg-danger-soft' : 'border-warning bg-warning-soft'" role="alert" data-test="aviso-sync-ml">
    <ExclamationTriangleIcon class="h-5 w-5 shrink-0" :class="alert.kind === 'reauth' ? 'text-danger' : 'text-warning'" aria-hidden="true" />
    <p class="font-semibold text-ink">Mercado Livre sem atualizar desde {{ sinceLabel(alert.since, now) }}</p>
    <p class="text-ink-2">{{ alert.detail }}</p>
    <NuxtLink v-if="alert.kind === 'reauth' && session.isAdmin" to="/configuracoes?aba=contas" class="btn-primary ml-auto h-9 px-4" data-test="aviso-sync-autorizar">
      Autorizar de novo
    </NuxtLink>
  </div>
</template>
