<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import type { AdminClient } from '../../lib/adminClient'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl } from '../../lib/subscription'
import type { Plan } from '../../types/api'

/** Preços do plano (mensal e anual) e dias de teste. Sem os dois preços o cadastro de novas contas fica fechado. */
const props = defineProps<{ admin: AdminClient }>()
const toast = useToast()

const plan = ref<Plan | null>(null)
const monthly = ref<number | null>(null)
const annual = ref<number | null>(null)
const trialDays = ref(14)
const saving = ref(false)

async function load() {
  plan.value = (await props.admin.plan()).plan
  monthly.value = plan.value.monthly_price ?? null
  annual.value = plan.value.annual_price ?? null
  trialDays.value = plan.value.trial_days ?? 14
}
onMounted(load)

async function save() {
  saving.value = true
  try {
    plan.value = (await props.admin.updatePlan({ monthly_price: monthly.value, annual_price: annual.value, trial_days: trialDays.value })).plan
    toast.success('Plano salvo.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível salvar o plano.'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="card max-w-xl space-y-4 p-6" data-test="form-plano" @submit.prevent="save">
    <div>
      <p class="section-title">{{ plan?.name ?? 'Lunna' }}</p>
      <p class="text-[14px] text-ink-2">Plano único, sem limites. O preço novo vale para as próximas assinaturas; quem já assinou mantém o valor contratado.
        Mínimo de R$ 5,00 por cobrança (limite do Asaas para cartão).</p>
    </div>
    <div class="grid gap-4 sm:grid-cols-3">
      <div class="space-y-1">
        <label for="preco-mensal" class="field-label">Mensal (R$)</label>
        <input id="preco-mensal" v-model.number="monthly" data-test="preco-mensal" type="number" min="5" step="0.01" class="input" />
      </div>
      <div class="space-y-1">
        <label for="preco-anual" class="field-label">Anual (R$)</label>
        <input id="preco-anual" v-model.number="annual" data-test="preco-anual" type="number" min="5" step="0.01" class="input" />
      </div>
      <div class="space-y-1">
        <label for="dias-teste" class="field-label">Dias de teste</label>
        <input id="dias-teste" v-model.number="trialDays" type="number" min="0" max="90" class="input" />
      </div>
    </div>
    <p v-if="monthly && annual" class="text-[13px] text-ink-3">
      No anual o cliente economiza {{ brl(Math.max(monthly * 12 - annual, 0)) }} por ano frente a 12 mensalidades.
    </p>
    <p v-if="plan && !plan.available" class="rounded-card bg-warning-soft px-3 py-2 text-[13px] text-warning">
      Cadastro de novas contas fechado até os dois preços serem preenchidos.
    </p>
    <div class="flex justify-end">
      <button type="submit" class="btn-primary" :disabled="saving">{{ saving ? 'Salvando...' : 'Salvar plano' }}</button>
    </div>
  </form>
</template>
