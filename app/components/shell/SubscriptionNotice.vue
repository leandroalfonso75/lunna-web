<script setup lang="ts">
import { computed } from 'vue'
import { subscriptionNotice } from '../../lib/subscription'
import { useSessionStore } from '../../stores/session'

/** Faixa no topo: teste grátis acabando ou pagamento em atraso (some quando não há nada a avisar). */
const session = useSessionStore()
const notice = computed(() => subscriptionNotice(session.subscription))
const urgent = computed(() => session.subscription?.status === 'past_due' || (session.subscription?.trial_days_left ?? 99) <= 3)
/** Gerações de texto por IA do plano (23/12/2026): aviso a partir de 80% e quando acabou. */
const text = computed(() => {
  const u = session.company?.ai_text_usage
  if (!u || u.unlimited || !u.warn || u.limit == null) return ''
  const day = u.resets_on ? u.resets_on.split('-').reverse().slice(0, 2).join('/') : 'no dia 1º'
  return u.blocked
    ? `As ${u.limit} gerações de texto por IA do seu plano neste mês acabaram. Voltam em ${day}.`
    : `Você já usou ${u.used} de ${u.limit} gerações de texto por IA do seu plano neste mês.`
})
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
  <div v-if="text" role="status" data-test="aviso-ia-texto" class="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-center text-[13px]"
       :class="session.company?.ai_text_usage?.blocked ? 'bg-danger-soft text-danger' : 'bg-warning-soft text-warning'">
    <span>{{ text }}</span>
    <NuxtLink v-if="session.isAdmin" to="/assinatura" class="font-semibold underline">Ver plano</NuxtLink>
  </div>
</template>
