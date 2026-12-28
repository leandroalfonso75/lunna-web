<script setup lang="ts">
import { computed, ref } from 'vue'
import { apiErrorMessage } from '../../lib/apiErrors'
import type { SettingsClient } from '../../lib/settingsClient'
import type { FiscalProfile, MlAccount } from '../../types/api'

/**
 * Perfil fiscal da conta (28/12/2026, pedido do dono): a DC-e (Declaração de Conteúdo) vale só para vendedor Pessoa
 * Física e PJ não contribuinte (developers.mercadolivre.com.br/pt_br/integracao-dce). O ML não diz se a PJ é
 * contribuinte: conta CPF é Pessoa Física automática; CNPJ começa como contribuinte e o administrador troca aqui. Nas
 * contas sem DC-e, nenhum botão ou aviso de DC-e aparece em Vendas.
 */
const props = defineProps<{ settingsApi: SettingsClient; account: MlAccount; isAdmin: boolean }>()
const emit = defineEmits<{ updated: [account: MlAccount] }>()

const LABELS: Record<FiscalProfile, string> = { pf: 'Pessoa Física', pj_nao_contribuinte: 'PJ não contribuinte', pj_contribuinte: 'PJ contribuinte' }
const saving = ref(false)
const error = ref('')
const isCpf = computed(() => props.account.doc_type === 'CPF')
const value = computed(() => props.account.effective_fiscal_profile ?? 'pj_contribuinte')

async function save(next: string) {
  saving.value = true
  error.value = ''
  try {
    const { ml_account } = await props.settingsApi.updateMlAccount(props.account.id, { fiscal_profile: next })
    emit('updated', ml_account)
  } catch (err) {
    error.value = apiErrorMessage(err, 'Não foi possível salvar o perfil fiscal.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div v-if="account.doc_type" class="space-y-1 border-t border-line pt-3" data-test="perfil-fiscal">
    <label class="flex flex-wrap items-center gap-2 text-[14px] text-ink">
      <span class="font-semibold">Perfil fiscal</span>
      <select v-if="isAdmin && !isCpf" class="input h-9 w-auto" :value="value" :disabled="saving" data-test="perfil-fiscal-select"
        @change="save(($event.target as HTMLSelectElement).value)">
        <option value="pj_contribuinte">PJ contribuinte (emite NF-e)</option>
        <option value="pj_nao_contribuinte">PJ não contribuinte (DC-e)</option>
      </select>
      <span v-else class="text-ink-2">{{ LABELS[value] }}{{ isCpf ? ' (conta CPF)' : '' }}</span>
    </label>
    <p class="text-[12px] text-ink-3">
      <template v-if="account.content_declaration">A conta usa DC-e (Declaração de Conteúdo) em Vendas.</template>
      <template v-else>A conta segue com NF-e: a DC-e não aparece em Vendas.</template>
      <template v-if="!isCpf"> No Mercado Livre, o cadastro {{ account.state_tax_id_present ? 'tem' : 'não tem' }} Inscrição Estadual.</template>
    </p>
    <p v-if="error" class="text-[12px] text-danger" role="alert">{{ error }}</p>
  </div>
</template>
