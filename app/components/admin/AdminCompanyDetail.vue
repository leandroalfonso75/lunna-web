<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import type { AdminClient, AdminCompany } from '../../lib/adminClient'
import { apiErrorMessage } from '../../lib/apiErrors'
import { PASSWORD_HINT, passwordProblems } from '../../lib/permissions'
import { dateBR, formatDocument, formatPhone } from '../../lib/subscription'
import AdminDeleteCompany from './AdminDeleteCompany.vue'
import type { SubscriptionStatus } from '../../types/api'

/** Detalhe de um cliente no painel do Lunna: dados, usuários, assinatura, bloqueio e nova senha do usuário principal. */
const props = defineProps<{ admin: AdminClient; companyId: string }>()
const emit = defineEmits<{ updated: [company: AdminCompany]; deleted: [id: string] }>()
const toast = useToast()

const STATUS_OPTIONS: { value: SubscriptionStatus; label: string }[] = [
  { value: 'trialing', label: 'Em teste' },
  { value: 'active', label: 'Ativa' },
  { value: 'past_due', label: 'Pagamento em atraso' },
  { value: 'canceled', label: 'Cancelada' },
  { value: 'courtesy', label: 'Cortesia (sem cobrança)' }
]

const company = ref<AdminCompany | null>(null)
const form = ref({ name: '', document: '', phone: '', status: 'trialing' as SubscriptionStatus, cycle: 'monthly' as 'monthly' | 'annual', trialEnds: '', notes: '', blocked: false, blockedReason: '' })
const saving = ref(false)
const newPassword = ref('')
const savingPassword = ref(false)

function fill(c: AdminCompany) {
  company.value = c
  form.value = {
    name: c.name,
    document: c.document ? formatDocument(c.document) : '',
    phone: c.phone ? formatPhone(c.phone) : '',
    status: (c.subscription.status ?? 'trialing') as SubscriptionStatus,
    cycle: (c.subscription.cycle ?? 'monthly') as 'monthly' | 'annual',
    trialEnds: c.subscription.trial_ends_at ? c.subscription.trial_ends_at.slice(0, 10) : '',
    notes: c.subscription.notes ?? '',
    blocked: !!c.blocked_at,
    blockedReason: c.subscription.blocked_reason ?? ''
  }
}

onMounted(async () => fill((await props.admin.company(props.companyId)).company))

async function save() {
  saving.value = true
  try {
    const { company: updated } = await props.admin.updateCompany(props.companyId, {
      name: form.value.name,
      document: form.value.document || undefined,
      phone: form.value.phone || undefined,
      blocked: form.value.blocked,
      blocked_reason: form.value.blockedReason,
      subscription: {
        status: form.value.status,
        cycle: form.value.cycle,
        notes: form.value.notes,
        ...(form.value.trialEnds ? { trial_ends_at: `${form.value.trialEnds}T23:59:59-03:00` } : {})
      }
    })
    fill({ ...updated, users: company.value?.users })
    emit('updated', updated)
    toast.success('Cliente salvo.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível salvar o cliente.'))
  } finally {
    saving.value = false
  }
}

async function savePassword() {
  const problems = passwordProblems(newPassword.value)
  if (problems.length) {
    toast.error(`A senha não atende à regra. Falta: ${problems.join(', ')}.`)
    return
  }
  savingPassword.value = true
  try {
    await props.admin.setOwnerPassword(props.companyId, newPassword.value)
    newPassword.value = ''
    toast.success('Nova senha definida. O usuário principal precisa entrar de novo.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível definir a senha.'))
  } finally {
    savingPassword.value = false
  }
}
</script>

<template>
  <div v-if="company" class="space-y-5 border-t border-line pt-4" :data-test="`detalhe-${company.id}`">
    <form class="grid gap-4 md:grid-cols-2" @submit.prevent="save">
      <div class="space-y-3">
        <p class="field-label">Dados do cliente</p>
        <input v-model="form.name" aria-label="Nome da empresa" class="input" required />
        <input :value="form.document" aria-label="CPF ou CNPJ" placeholder="CPF ou CNPJ" class="input" @input="form.document = formatDocument(($event.target as HTMLInputElement).value)" />
        <input :value="form.phone" aria-label="Telefone" placeholder="Telefone" class="input" @input="form.phone = formatPhone(($event.target as HTMLInputElement).value)" />
        <p class="text-[13px] text-ink-3">Cliente desde {{ dateBR(company.created_at) }} · {{ company.ml_accounts_count }} conta(s) do Mercado Livre</p>
      </div>

      <div class="space-y-3">
        <p class="field-label">Assinatura</p>
        <div class="grid grid-cols-2 gap-3">
          <select v-model="form.status" aria-label="Situação" data-test="situacao" class="input">
            <option v-for="opt in STATUS_OPTIONS" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
          <select v-model="form.cycle" aria-label="Ciclo" class="input">
            <option value="monthly">Mensal</option>
            <option value="annual">Anual</option>
          </select>
        </div>
        <label v-if="form.status === 'trialing'" class="block space-y-1 text-[13px] text-ink-2">
          Teste grátis até
          <input v-model="form.trialEnds" type="date" class="input" data-test="fim-teste" />
        </label>
        <textarea v-model="form.notes" rows="2" placeholder="Observações (só o Lunna vê)" class="input" />
        <label class="flex items-center gap-2 text-[14px] text-danger">
          <input v-model="form.blocked" type="checkbox" data-test="bloquear" />
          Bloquear a conta já (o cliente só vê a tela de assinatura). "Cancelada" mantém o acesso até o fim do período pago.
        </label>
        <input v-if="form.blocked" v-model="form.blockedReason" placeholder="Motivo do bloqueio (o cliente vê)" class="input" />
      </div>

      <div class="flex justify-end md:col-span-2">
        <button type="submit" class="btn-primary" data-test="salvar-cliente" :disabled="saving">{{ saving ? 'Salvando...' : 'Salvar cliente' }}</button>
      </div>
    </form>

    <div class="grid gap-4 md:grid-cols-2">
      <div class="space-y-2">
        <p class="field-label">Usuários ({{ company.users?.length ?? company.users_count }})</p>
        <ul class="divide-y divide-line rounded-card border border-line text-[14px]">
          <li v-for="user in company.users ?? []" :key="user.id" class="flex flex-wrap justify-between gap-2 px-3 py-2">
            <span>{{ user.name }} <span class="text-ink-3">· {{ user.email }}</span></span>
            <span class="text-[13px] text-ink-3">{{ user.owner ? 'Usuário principal' : user.role === 'admin' ? 'Administrador' : 'Membro' }}</span>
          </li>
        </ul>
      </div>
      <form class="space-y-2" @submit.prevent="savePassword">
        <p class="field-label">Nova senha do usuário principal</p>
        <p class="text-[13px] text-ink-3">A senha atual nunca é mostrada (nem o Lunna a conhece). Aqui você define uma nova e passa ao cliente.</p>
        <input v-model="newPassword" type="text" autocomplete="off" placeholder="Nova senha" class="input" data-test="nova-senha-dono" />
        <p class="text-[13px] text-ink-3">{{ PASSWORD_HINT }}</p>
        <button type="submit" class="btn-secondary" :disabled="savingPassword || !company.owner || !newPassword">
          {{ savingPassword ? 'Salvando...' : 'Definir nova senha' }}
        </button>
      </form>
    </div>

    <AdminDeleteCompany :admin="admin" :company="company" @deleted="emit('deleted', $event)" />
  </div>
  <p v-else class="border-t border-line pt-4 text-[14px] text-ink-3">Carregando…</p>
</template>
