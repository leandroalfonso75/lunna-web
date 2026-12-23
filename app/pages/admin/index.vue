<script setup lang="ts">
import { computed, onMounted, ref, watchEffect } from 'vue'
import AdminCompanyDetail from '../../components/admin/AdminCompanyDetail.vue'
import AdminAiForm from '../../components/admin/AdminAiForm.vue'
import AdminShopeeForm from '../../components/admin/AdminShopeeForm.vue'
import AdminCreditsForm from '../../components/admin/AdminCreditsForm.vue'
import AdminPlanForm from '../../components/admin/AdminPlanForm.vue'
import { usePageHeader } from '../../composables/usePageHeader'
import { createAdminClient, type AdminCompany } from '../../lib/adminClient'
import { brl, cycleLabel, dateBR, formatDocument, formatPhone } from '../../lib/subscription'
import { useToast } from '../../composables/useToast'

/**
 * Painel do administrador do Lunna (só `platform_admin`; o middleware e a API barram os demais): clientes (empresas),
 * usuário principal, situação da assinatura, bloqueio, e os preços do plano. Não mostra dados de negócio dos clientes.
 */
const { $api } = useNuxtApp()
const admin = createAdminClient($api as never)
const route = useRoute()
const toast = useToast()

const tab = computed(() => (route.query.aba === 'plano' ? 'plano' : route.query.aba === 'ia' ? 'ia' : route.query.aba === 'shopee' ? 'shopee' : route.query.aba === 'creditos' ? 'creditos' : 'clientes'))

const companies = ref<AdminCompany[]>([])
const summary = ref<{ total: number; blocked: number; by_status: Record<string, number> } | null>(null)
const q = ref('')
const status = ref('')
const loading = ref(true)
const loadError = ref('')
const openId = ref<string | null>(null)

const STATUS_LABELS: Record<string, string> = {
  trialing: 'Em teste', active: 'Ativas', past_due: 'Em atraso', canceled: 'Canceladas', courtesy: 'Cortesia'
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const data = await admin.companies({ q: q.value, status: status.value })
    companies.value = data.companies
    summary.value = data.summary
  } catch {
    loadError.value = 'Não foi possível carregar os clientes.'
  } finally {
    loading.value = false
  }
}
onMounted(load)

function pillClass(c: AdminCompany): string {
  if (!c.subscription.access) return 'pill-danger'
  if (c.subscription.status === 'past_due') return 'pill-warning'
  if (c.subscription.status === 'trialing') return 'pill-primary'
  return 'pill-success'
}

function onDeleted(id: string) {
  companies.value = companies.value.filter((c) => c.id !== id)
  openId.value = null
  toast.success('Conta excluída.')
  load()
}

function onUpdated(updated: AdminCompany) {
  const i = companies.value.findIndex((c) => c.id === updated.id)
  if (i >= 0) companies.value[i] = updated
}

const header = usePageHeader()
watchEffect(() => {
  header.state.title = 'Painel do Lunna'
  header.state.subtitle = ''
  header.state.sync = null
  header.state.generatedAt = null
  header.state.refreshing = false
  header.state.onRefresh = null
})
</script>

<template>
  <div class="page max-w-6xl space-y-6">
    <header>
      <h1 class="page-title">Painel do Lunna</h1>
      <p class="page-subtitle">Clientes, assinaturas, preços do plano e a inteligência artificial do Lunna. Só administradores do Lunna veem esta página.</p>
    </header>

    <nav class="tab-bar" aria-label="Abas do painel do Lunna">
      <NuxtLink to="/admin" :class="tab === 'clientes' ? 'tab-active' : 'tab'" data-test="aba-clientes">Clientes</NuxtLink>
      <NuxtLink to="/admin?aba=plano" :class="tab === 'plano' ? 'tab-active' : 'tab'" data-test="aba-plano">Plano e preços</NuxtLink>
      <NuxtLink to="/admin?aba=ia" :class="tab === 'ia' ? 'tab-active' : 'tab'" data-test="aba-ia">Inteligência artificial</NuxtLink>
      <NuxtLink to="/admin?aba=shopee" :class="tab === 'shopee' ? 'tab-active' : 'tab'" data-test="aba-shopee">Shopee</NuxtLink>
      <NuxtLink to="/admin?aba=creditos" :class="tab === 'creditos' ? 'tab-active' : 'tab'" data-test="aba-creditos">Créditos de imagens</NuxtLink>
    </nav>

    <AdminPlanForm v-if="tab === 'plano'" :admin="admin" />
    <AdminAiForm v-else-if="tab === 'ia'" :admin="admin" />
    <AdminShopeeForm v-else-if="tab === 'shopee'" />
    <AdminCreditsForm v-else-if="tab === 'creditos'" />

    <template v-else>
      <div v-if="summary" class="flex flex-wrap gap-2 text-[13px]" data-test="resumo-clientes">
        <span class="pill-neutral">{{ summary.total }} clientes</span>
        <span v-for="(count, key) in summary.by_status" :key="key" class="pill-neutral">{{ STATUS_LABELS[key] ?? key }}: {{ count }}</span>
        <span v-if="summary.blocked" class="pill-danger">Bloqueados: {{ summary.blocked }}</span>
      </div>

      <form class="flex flex-wrap gap-3" @submit.prevent="load">
        <input v-model="q" type="search" placeholder="Buscar por empresa, nome, e-mail ou CPF/CNPJ" class="input w-80 max-w-full" data-test="busca-clientes" />
        <select v-model="status" class="input w-48" aria-label="Situação" @change="load">
          <option value="">Todas as situações</option>
          <option v-for="(label, key) in STATUS_LABELS" :key="key" :value="key">{{ label }}</option>
        </select>
        <button type="submit" class="btn-secondary">Buscar</button>
      </form>

      <div v-if="loading" class="card p-6 text-[15px] text-ink-2">Carregando…</div>
      <div v-else-if="loadError" class="card p-6 text-center text-danger" role="alert">{{ loadError }}</div>
      <p v-else-if="!companies.length" class="card p-6 text-[15px] text-ink-2">Nenhum cliente encontrado.</p>

      <ul v-else class="space-y-3">
        <li v-for="c in companies" :key="c.id" class="card space-y-3 p-4" :data-test="`cliente-${c.id}`">
          <button type="button" class="flex w-full flex-wrap items-start justify-between gap-3 text-left" @click="openId = openId === c.id ? null : c.id">
            <div class="min-w-0">
              <p class="text-[15px] font-semibold text-ink">{{ c.name }}</p>
              <p class="text-[13px] text-ink-2">
                {{ c.document ? `${c.document_kind === 'cnpj' ? 'CNPJ' : 'CPF'} ${formatDocument(c.document)}` : 'Sem CPF/CNPJ' }}
                <template v-if="c.phone"> · {{ formatPhone(c.phone) }}</template>
              </p>
              <p class="text-[13px] text-ink-3">
                {{ c.owner ? `${c.owner.name} · ${c.owner.email}` : 'Sem usuário principal' }} · {{ c.users_count }} usuário(s) · desde {{ dateBR(c.created_at) }}
              </p>
            </div>
            <div class="text-right">
              <span :class="pillClass(c)">{{ c.subscription.label ?? '—' }}</span>
              <p class="mt-1 text-[13px] text-ink-3">
                <template v-if="c.subscription.status === 'trialing'">teste até {{ dateBR(c.subscription.trial_ends_at) }}</template>
                <template v-else-if="c.subscription.status !== 'courtesy'">{{ cycleLabel(c.subscription.cycle) }} · {{ brl(c.subscription.price) }}</template>
              </p>
            </div>
          </button>
          <AdminCompanyDetail v-if="openId === c.id" :admin="admin" :company-id="c.id" @updated="onUpdated" @deleted="onDeleted" />
        </li>
      </ul>
    </template>
  </div>
</template>
