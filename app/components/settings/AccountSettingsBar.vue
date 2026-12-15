<script setup lang="ts">
import { DocumentDuplicateIcon } from '@heroicons/vue/24/outline'
import { computed, ref } from 'vue'
import { useAccountSettings } from '../../composables/useAccountSettings'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { useSessionStore } from '../../stores/session'
import { CHANNELS } from '../shell/navigation'

/**
 * Topo das configurações por conta (15/12/2026): qual conta está sendo configurada (as abas Empresa › Impostos e
 * margens, Anúncios, Ads e Promoções valem por conta) e "Copiar de outra conta".
 */
defineProps<{ what: string }>()
const session = useSessionStore()
const toast = useToast()
const cfg = useAccountSettings()
const others = computed(() => session.mlAccounts.filter((a) => a.id !== cfg.accountId.value))
const copyFrom = ref('')
const copying = ref(false)
const ml = CHANNELS.mercado_livre!

async function copy() {
  const from = session.mlAccounts.find((a) => a.id === copyFrom.value)
  if (!from || copying.value) return
  copying.value = true
  try {
    await cfg.copyFrom(from.id)
    toast.success(`Configurações de ${from.nickname} copiadas para ${cfg.account.value?.nickname}.`)
    copyFrom.value = ''
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível copiar agora.'))
  } finally {
    copying.value = false
  }
}
</script>

<template>
  <div v-if="session.mlAccounts.length" class="rounded-panel border border-line bg-surface-2 p-3" data-test="config-conta">
    <div class="flex flex-wrap items-center gap-2">
      <span class="text-[12px] font-semibold uppercase tracking-[0.08em] text-ink-3">Conta</span>
      <div class="flex flex-wrap gap-1.5" role="radiogroup" :aria-label="`Conta de ${what}`">
        <button
          v-for="a in session.mlAccounts"
          :key="a.id"
          type="button"
          role="radio"
          :aria-checked="cfg.accountId.value === a.id"
          class="inline-flex h-8 items-center gap-1.5 rounded-full border pl-1 pr-3 text-[13px] font-medium transition-colors"
          :class="cfg.accountId.value === a.id ? 'border-primary bg-primary text-white' : 'border-line bg-surface text-ink-2 hover:border-primary hover:text-ink'"
          :data-test="`config-conta-${a.nickname}`"
          @click="cfg.accountId.value = a.id"
        >
          <span class="flex h-6 w-6 items-center justify-center rounded-full text-[9px] font-extrabold" :style="{ background: ml.bg, color: ml.ink }" aria-hidden="true">{{ ml.short }}</span>
          {{ a.nickname }}
        </button>
      </div>
      <div v-if="session.isAdmin && others.length" class="ml-auto flex items-center gap-1.5">
        <DocumentDuplicateIcon class="h-4 w-4 text-ink-3" aria-hidden="true" />
        <select v-model="copyFrom" class="input h-8 w-auto py-0 text-[13px]" aria-label="Copiar configurações de outra conta" data-test="config-copiar-de">
          <option value="">Copiar de outra conta…</option>
          <option v-for="a in others" :key="a.id" :value="a.id">{{ a.nickname }}</option>
        </select>
        <button v-if="copyFrom" type="button" class="btn-primary h-8 px-3 text-[13px]" :disabled="copying" data-test="config-copiar" @click="copy">{{ copying ? 'Copiando…' : 'Copiar' }}</button>
      </div>
    </div>
    <p class="mt-1.5 text-[12px] text-ink-3">
      {{ what }} valem só para <strong class="font-semibold text-ink-2">{{ cfg.account.value?.nickname }}</strong>.
      <template v-if="others.length"> Cada conta tem as suas; "Copiar" traz impostos, margens, Anúncios, Ads e Promoções da outra conta.</template>
    </p>
  </div>
</template>
