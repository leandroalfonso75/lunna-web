<script setup lang="ts">
import { LinkIcon } from '@heroicons/vue/24/outline'
import { onMounted, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { dateTimeShort, int } from '../../lib/format'
import { connectErrorMessage, mlCallbackMessage, type MlCallbackMessage } from '../../lib/mlCallback'
import type { SettingsClient } from '../../lib/settingsClient'
import type { MlAccount } from '../../types/api'
import SettingsSkeleton from './SettingsSkeleton.vue'
import ShopeeShopsCard from './ShopeeShopsCard.vue'
import StockSyncCard from './StockSyncCard.vue'
import FiscalProfileField from './FiscalProfileField.vue'

const props = defineProps<{ settingsApi: SettingsClient; isAdmin: boolean }>()
const emit = defineEmits<{ loaded: [count: number] }>()
const toast = useToast()
const route = useRoute()
const auth = useAuth()

const accounts = ref<MlAccount[]>([])
const loading = ref(true)
const loadError = ref('')

/** "há 3 minutos" — nativo (`Intl.RelativeTimeFormat`), sem heurística própria. */
const relativeTimeFormatter = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })

function relativeTime(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  const diffSec = (date.getTime() - Date.now()) / 1000
  const abs = Math.abs(diffSec)
  if (abs < 60) return relativeTimeFormatter.format(Math.round(diffSec), 'second')
  if (abs < 3600) return relativeTimeFormatter.format(Math.round(diffSec / 60), 'minute')
  if (abs < 86400) return relativeTimeFormatter.format(Math.round(diffSec / 3600), 'hour')
  return relativeTimeFormatter.format(Math.round(diffSec / 86400), 'day')
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const { ml_accounts } = await props.settingsApi.listMlAccounts()
    accounts.value = ml_accounts
  } catch {
    loadError.value = 'Não foi possível carregar as contas agora. Tente de novo.'
  } finally {
    loading.value = false
    emit('loaded', accounts.value.length)
  }
}

onMounted(load)

// --- Retorno do OAuth (DECISOES.md §5) --------------------------------------
// O callback da API redireciona para cá com `code`+`state` (fluxo normal,
// completado por `POST /api/ml_accounts/connect` abaixo) ou `ml=cancelada`/
// `ml=link_invalido` (erro que o callback já resolve sozinho, sem chamada).
const oauthBanner = ref<MlCallbackMessage | null>(null)
const connectingAccount = ref(false)

onMounted(async () => {
  const { code, state, ml } = route.query

  if (typeof ml === 'string') {
    oauthBanner.value = mlCallbackMessage(ml)
    stripOauthQuery()
    return
  }

  if (typeof code !== 'string' || typeof state !== 'string') return

  // Tira `code`/`state` da URL ANTES de chamar a API: nunca deixa o code de
  // autorização visível na barra de endereço, e garante que isto só roda
  // uma vez mesmo que algo dispare uma nova leitura da rota depois.
  stripOauthQuery()
  connectingAccount.value = true
  try {
    const result = await props.settingsApi.connectMlAccount(code, state)
    oauthBanner.value = mlCallbackMessage(result.code) ?? { kind: 'success', text: 'Conta do Mercado Livre conectada.' }
    await auth.me()
    await load()
  } catch (err) {
    oauthBanner.value = connectErrorMessage(err)
  } finally {
    connectingAccount.value = false
  }
})

function stripOauthQuery() {
  const { code: _code, state: _state, ml: _ml, ...rest } = route.query
  navigateTo({ path: '/configuracoes', query: rest }, { replace: true })
}

// --- Conectar / reconectar (mesmo fluxo OAuth) ------------------------------
const connecting = ref(false)

async function connect() {
  connecting.value = true
  try {
    const { url } = await props.settingsApi.authorizeMlAccount()
    window.location.href = url
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível iniciar a conexão agora. Tente de novo.'))
    connecting.value = false
  }
}

// --- Sincronizar agora -------------------------------------------------------
const syncingId = ref<string | null>(null)

async function syncNow(account: MlAccount) {
  syncingId.value = account.id
  try {
    await props.settingsApi.syncNow(account.id)
    toast.success('Sincronização iniciada.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível iniciar a sincronização agora.'))
  } finally {
    syncingId.value = null
  }
}

// --- Desconectar (confirmação inline, sem window.confirm) -------------------
const confirmingRemoveId = ref<string | null>(null)
const removingId = ref<string | null>(null)

async function confirmDisconnect(account: MlAccount) {
  removingId.value = account.id
  try {
    await props.settingsApi.deleteMlAccount(account.id)
    accounts.value = accounts.value.filter((a) => a.id !== account.id)
    emit('loaded', accounts.value.length)
    toast.success('Conta desconectada.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível desconectar agora. Tente de novo.'))
  } finally {
    removingId.value = null
    confirmingRemoveId.value = null
  }
}
</script>

<template>
  <div class="space-y-6">
    <div v-if="connectingAccount" role="status" class="card p-4 text-[15px] text-ink-2">Conectando conta do Mercado Livre…</div>

    <div
      v-else-if="oauthBanner"
      role="status"
      class="card p-4 text-[15px]"
      :class="oauthBanner.kind === 'success' ? 'border-success bg-success-soft text-success' : 'border-danger bg-danger-soft text-danger'"
    >
      {{ oauthBanner.text }}
    </div>

    <div v-if="isAdmin && accounts.length" class="flex justify-end">
      <button type="button" data-test="conectar-conta" :disabled="connecting" class="btn-primary" @click="connect">
        {{ connecting ? 'Conectando...' : 'Conectar conta do Mercado Livre' }}
      </button>
    </div>

    <SettingsSkeleton v-if="loading" :rows="2" />

    <div v-else-if="loadError" class="card p-6 text-center" role="alert">
      <p class="text-[15px] text-danger">{{ loadError }}</p>
      <button type="button" class="btn-link mt-3" @click="load">Tentar de novo</button>
    </div>

    <div v-else-if="!accounts.length" class="empty-state">
      <LinkIcon class="h-8 w-8 text-ink-3" aria-hidden="true" />
      <p class="text-[15px] text-ink-2">
        {{ isAdmin ? 'Nenhuma conta do Mercado Livre conectada ainda.' : 'Peça a um administrador para conectar uma conta do Mercado Livre.' }}
      </p>
      <button v-if="isAdmin" type="button" data-test="conectar-conta" :disabled="connecting" class="btn-primary" @click="connect">
        {{ connecting ? 'Conectando...' : 'Conectar conta do Mercado Livre' }}
      </button>
    </div>

    <ul v-else class="space-y-3">
      <li v-for="account in accounts" :key="account.id" class="card space-y-3 p-5">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="section-title">{{ account.nickname }}</p>
            <p class="text-[15px] text-ink-2">Seller ID {{ account.seller_id }}</p>
          </div>

          <span v-if="account.status === 'active'" class="pill-success">Conectada</span>
          <span v-else class="pill-warning">Reautorização necessária</span>
        </div>

        <p v-if="account.status === 'reauth_required' && account.last_error" class="text-[15px] text-danger">
          {{ account.last_error }}
        </p>

        <div v-if="account.last_sync" class="text-[13px] text-ink-3">
          Última sincronização:
          <span :title="dateTimeShort(account.last_sync.finished_at ?? account.last_sync.started_at)">
            {{ relativeTime(account.last_sync.finished_at ?? account.last_sync.started_at) }}
          </span>
          —
          <span :class="account.last_sync.ok ? 'text-success' : 'text-danger'">{{ account.last_sync.ok ? 'ok' : 'falha' }}</span>
          · {{ int(account.last_sync.items) }} itens · {{ int(account.last_sync.orders) }} pedidos
          <span v-if="account.last_sync.detail"> — {{ account.last_sync.detail }}</span>
        </div>
        <p v-else class="text-[13px] text-ink-3">Ainda sem sincronização.</p>

        <FiscalProfileField :settings-api="settingsApi" :account="account" :is-admin="isAdmin"
          @updated="(a) => { accounts = accounts.map((x) => (x.id === a.id ? { ...x, ...a } : x)) }" />

        <StockSyncCard :account-id="account.id" :nickname="account.nickname" :is-admin="isAdmin" />

        <div v-if="isAdmin" class="flex flex-wrap items-center gap-4 border-t border-line pt-3">
          <button
            type="button"
            :disabled="syncingId === account.id"
            class="btn-secondary"
            @click="syncNow(account)"
          >
            {{ syncingId === account.id ? 'Sincronizando...' : 'Sincronizar agora' }}
          </button>

          <button v-if="account.status === 'reauth_required'" type="button" class="btn-secondary" :disabled="connecting" @click="connect">
            Reconectar
          </button>

          <template v-if="confirmingRemoveId !== account.id">
            <button type="button" class="ml-auto text-[13px] font-semibold text-danger hover:underline" @click="confirmingRemoveId = account.id">
              Desconectar
            </button>
          </template>
          <template v-else>
            <span class="ml-auto text-[15px] text-ink">Desconectar {{ account.nickname }}? Isso apaga os dados desta conta no Lunna.</span>
            <button type="button" class="text-[13px] font-semibold text-ink-2 hover:text-ink" @click="confirmingRemoveId = null">
              Cancelar
            </button>
            <button type="button" :disabled="removingId === account.id" class="btn-danger-solid" @click="confirmDisconnect(account)">
              {{ removingId === account.id ? 'Desconectando...' : 'Sim, desconectar' }}
            </button>
          </template>
        </div>
      </li>
    </ul>
    <ShopeeShopsCard :is-admin="isAdmin" class="mt-8 border-t border-line pt-6" />
  </div>
</template>
