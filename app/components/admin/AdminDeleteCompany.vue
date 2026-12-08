<script setup lang="ts">
import { computed, ref } from 'vue'
import type { AdminClient, AdminCompany } from '../../lib/adminClient'
import { apiErrorMessage } from '../../lib/apiErrors'

/**
 * Excluir a conta de um cliente pelo painel do Lunna: mostra as consequências e pede o nome exato da empresa e a senha
 * do administrador do Lunna. A API confere de novo, cancela a cobrança no Asaas e apaga tudo.
 */
const props = defineProps<{ admin: AdminClient; company: AdminCompany }>()
const emit = defineEmits<{ deleted: [id: string] }>()

const open = ref(false)
const confirmName = ref('')
const password = ref('')
const deleting = ref(false)
const error = ref('')
const canDelete = computed(() => confirmName.value.trim() === props.company.name.trim() && password.value.length > 0 && !deleting.value)

async function confirmDelete() {
  if (!canDelete.value) return
  deleting.value = true
  error.value = ''
  try {
    await props.admin.deleteCompany(props.company.id, { password: password.value, confirm_name: confirmName.value })
    emit('deleted', props.company.id)
  } catch (err) {
    error.value = apiErrorMessage(err, 'Não foi possível excluir a conta agora.')
    deleting.value = false
  }
}
</script>

<template>
  <div class="space-y-3 rounded-card border border-danger p-4" data-test="admin-excluir-conta">
    <p class="field-label text-danger">Excluir conta do cliente</p>
    <button v-if="!open" type="button" class="btn-danger-solid" data-test="admin-abrir-excluir" @click="open = true">Excluir esta conta</button>
    <form v-else class="space-y-3" @submit.prevent="confirmDelete">
      <ul role="alert" class="list-disc space-y-1 rounded-card bg-danger-soft p-4 pl-8 text-[14px] text-danger" data-test="admin-consequencias">
        <li><strong>Todos os dados da empresa são apagados para sempre</strong>, sem recuperação: vendas, anúncios, custos, Ads,
          promoções, reclamações, perguntas, mensagens, financeiro, produtos e fotos, Radar e histórico.</li>
        <li>Todos os {{ company.users_count }} usuário(s) perdem o acesso na hora.</li>
        <li>A cobrança no Asaas é cancelada antes. Nada é apagado no Mercado Livre nem no ERP do cliente.</li>
        <li>Fica só um registro mínimo (nome, CPF/CNPJ, e-mail do usuário principal, data e quem excluiu).</li>
      </ul>
      <label class="block space-y-1 text-[14px]">
        Digite o nome da empresa: <strong>{{ company.name }}</strong>
        <input v-model="confirmName" autocomplete="off" class="input" data-test="admin-confirmar-nome" />
      </label>
      <label class="block space-y-1 text-[14px]">
        Sua senha (administrador do Lunna)
        <input v-model="password" type="password" autocomplete="current-password" class="input" data-test="admin-senha" />
      </label>
      <p v-if="error" role="alert" class="text-[14px] text-danger">{{ error }}</p>
      <div class="flex flex-wrap justify-end gap-3">
        <button type="button" class="btn-secondary" @click="open = false">Cancelar</button>
        <button type="submit" class="btn-danger-solid" data-test="admin-confirmar-exclusao" :disabled="!canDelete">
          {{ deleting ? 'Excluindo...' : 'Excluir a conta e todos os dados' }}
        </button>
      </div>
    </form>
  </div>
</template>
