<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import type { AdminClient, AdminPlan } from '../../lib/adminClient'
import { apiErrorMessage } from '../../lib/apiErrors'

/**
 * Planos do Lunna (23/12/2026): Início, Crescimento e Escala, com as mesmas funções. Por plano: preços, dias de teste,
 * limite de vendas por mês (só avisa, contrato 3.3), gerações de texto por IA por mês (aviso em 80%, bloqueio em 100%)
 * e no teste, implantação (cobrada à parte no mensal) e o preço de fundador (anual, só no 1º ano). O preço novo vale
 * para as próximas assinaturas; quem já assinou mantém o valor contratado. Cortesia não tem limite.
 */
const props = defineProps<{ admin: AdminClient }>()
const toast = useToast()
const plans = ref<AdminPlan[]>([])
const saving = ref<number | null>(null)
const error = ref('')

async function load() {
  try { plans.value = (await props.admin.plans()).plans } catch (err) { error.value = apiErrorMessage(err, 'Não foi possível carregar os planos.') }
}
onMounted(load)

async function save(p: AdminPlan) {
  saving.value = p.id
  try {
    const { id: _id, key: _key, subscriptions: _subs, ...body } = p
    plans.value = (await props.admin.updatePlanById(p.id, body)).plans
    toast.success(`Plano ${p.name} salvo.`)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível salvar o plano.'))
  } finally {
    saving.value = null
  }
}

type NumKey = 'monthly_price' | 'annual_price' | 'founder_annual_price' | 'implementation_fee' | 'sales_limit' | 'text_limit' | 'trial_text_limit' | 'trial_days' | 'ml_accounts_limit'
const FIELDS: { key: NumKey; label: string; step?: string; hint?: string }[] = [
  { key: 'monthly_price', label: 'Mensal (R$)', step: '0.01' },
  { key: 'annual_price', label: 'Anual (R$)', step: '0.01' },
  { key: 'founder_annual_price', label: 'Colaborador anual (R$)', step: '0.01', hint: 'só no 1º ano' },
  { key: 'implementation_fee', label: 'Implantação (R$)', step: '0.01', hint: 'cobrada no mensal' },
  { key: 'sales_limit', label: 'Vendas por mês', hint: 'só avisa' },
  { key: 'text_limit', label: 'Gerações de texto por mês' },
  { key: 'ml_accounts_limit', label: 'Contas do Mercado Livre', hint: 'conectar acima disso é recusado' },
  { key: 'trial_text_limit', label: 'Gerações no teste' },
  { key: 'trial_days', label: 'Dias de teste' }
]
</script>

<template>
  <div class="space-y-4" data-test="form-plano">
    <p class="max-w-3xl text-[14px] text-ink-2">Todas as funções em todos os planos; muda só o volume. O primeiro plano é o do Criar conta. O preço novo vale para as próximas assinaturas. Mínimo de R$ 5,00 por cobrança (limite do Asaas). Contas de cortesia não têm limite.</p>
    <p v-if="error" class="text-danger">{{ error }}</p>
    <div class="grid gap-4 xl:grid-cols-3">
      <form v-for="p in plans" :key="p.id" class="card space-y-4 p-5" :data-test="`plano-${p.key}`" @submit.prevent="save(p)">
        <div class="flex items-center justify-between gap-2">
          <input v-model="p.name" class="input max-w-[200px] font-semibold" aria-label="Nome do plano" />
          <span class="text-[12px] text-ink-3">{{ p.subscriptions }} {{ p.subscriptions === 1 ? 'assinatura' : 'assinaturas' }}</span>
        </div>
        <div class="grid grid-cols-2 gap-3">
          <label v-for="f in FIELDS" :key="f.key" class="space-y-1">
            <span class="field-label">{{ f.label }}<span v-if="f.hint" class="font-normal text-ink-3"> · {{ f.hint }}</span></span>
            <input v-model.number="p[f.key]" type="number" min="0" :step="f.step ?? '1'" class="input" />
          </label>
        </div>
        <label class="flex items-center gap-2 text-[13px] text-ink-2"><input v-model="p.active" type="checkbox" /> Ativo (aparece para novas assinaturas)</label>
        <div class="flex justify-end">
          <button type="submit" class="btn-primary" :disabled="saving === p.id">{{ saving === p.id ? 'Salvando...' : 'Salvar' }}</button>
        </div>
      </form>
    </div>
  </div>
</template>
