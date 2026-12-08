<script setup lang="ts">
import { computed } from 'vue'
import { subscriptionNotice } from '../../lib/subscription'
import { useSessionStore } from '../../stores/session'

/** Faixa no topo: teste grátis acabando ou pagamento em atraso (some quando não há nada a avisar). */
const session = useSessionStore()
const notice = computed(() => subscriptionNotice(session.subscription))
const urgent = computed(() => session.subscription?.status === 'past_due' || (session.subscription?.trial_days_left ?? 99) <= 3)
</script>

<template>
  <div
    v-if="notice"
    role="status"
    data-test="aviso-assinatura"
    class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-[13px]"
    :class="urgent ? 'bg-warning-soft text-warning' : 'bg-info-soft text-info'"
  >
    <span>{{ notice }}</span>
    <NuxtLink v-if="session.isAdmin" to="/assinatura" class="font-semibold underline">Ver assinatura</NuxtLink>
  </div>
</template>
