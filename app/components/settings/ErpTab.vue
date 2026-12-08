<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { dateTimeShort, int } from '../../lib/format'
import type { ErpProvider, SettingsClient } from '../../lib/settingsClient'
import SettingsSkeleton from './SettingsSkeleton.vue'

/**
 * Configurações › ERP: o ERP de onde o Lunna lê produtos, estoque e custo. A lista de ERPs vem da API
 * (GET /api/erp); hoje só o Olist está pronto, os demais aparecem como "em breve".
 * `olistResult` é o `?olist=` com que o retorno do login do Olist volta para esta aba.
 */
const props = defineProps<{ settingsApi: SettingsClient; olistResult?: string | null }>()
const toast = useToast()

const providers = ref<ErpProvider[]>([])
const loading = ref(true)
const loadError = ref('')

const OLIST_RESULTS: Record<string, { kind: 'success' | 'error'; text: string }> = {
  conectado: { kind: 'success', text: 'Olist ERP conectado. Os produtos e custos chegam nos próximos minutos.' },
  cancelada: { kind: 'error', text: 'A conexão com o Olist foi cancelada.' },
  expirada: { kind: 'error', text: 'O link de conexão expirou. Clique em Conectar de novo.' },
  link_invalido: { kind: 'error', text: 'Link de conexão inválido. Clique em Conectar de novo.' },
  erro_config: { kind: 'error', text: 'A integração com o Olist não está configurada no servidor.' },
  erro: { kind: 'error', text: 'Não foi possível concluir a conexão com o Olist. Tente de novo.' }
}
const banner = props.olistResult ? OLIST_RESULTS[props.olistResult] ?? OLIST_RESULTS.erro : null

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    providers.value = (await props.settingsApi.listErpProviders()).providers
  } catch {
    loadError.value = 'Não foi possível carregar os ERPs agora. Tente de novo.'
  } finally {
    loading.value = false
  }
}

onMounted(load)

const connecting = ref(false)
async function connect() {
  connecting.value = true
  try {
    const { url } = await props.settingsApi.authorizeOlist()
    window.location.href = url
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível iniciar a conexão agora. Tente de novo.'))
    connecting.value = false
  }
}

const syncing = ref(false)
async function syncNow() {
  syncing.value = true
  try {
    const { already_running } = await props.settingsApi.syncOlist()
    toast.success(already_running ? 'Já há uma atualização em andamento.' : 'Atualização iniciada.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível atualizar agora.'))
  } finally {
    syncing.value = false
  }
}

const confirmingDisconnect = ref(false)
const disconnecting = ref(false)
async function disconnect() {
  disconnecting.value = true
  try {
    await props.settingsApi.disconnectOlist()
    toast.success('Olist desconectado.')
    await load()
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível desconectar agora. Tente de novo.'))
  } finally {
    disconnecting.value = false
    confirmingDisconnect.value = false
  }
}

function syncLabel(provider: ErpProvider): string {
  const run = provider.connection?.last_sync
  if (!run) return 'Ainda sem atualização.'
  const when = dateTimeShort(run.finished_at ?? run.started_at)
  if (run.status === 'running') return `Atualizando desde ${when}…`
  if (run.status === 'failed') return `Última atualização falhou em ${when}${run.error ? `: ${run.error}` : ''}`
  return `Última atualização: ${when}`
}
</script>

<template>
  <div class="space-y-6">
    <div
      v-if="banner"
      role="status"
      data-test="erp-banner"
      class="card p-4 text-[15px]"
      :class="banner.kind === 'success' ? 'border-success bg-success-soft text-success' : 'border-danger bg-danger-soft text-danger'"
    >
      {{ banner.text }}
    </div>

    <p class="text-[15px] text-ink-2">
      Conecte o ERP onde ficam seus produtos. O Lunna lê dele o estoque e o custo de cada SKU para calcular margem e lucro.
    </p>

    <SettingsSkeleton v-if="loading" :rows="3" />

    <div v-else-if="loadError" class="card p-6 text-center" role="alert">
      <p class="text-[15px] text-danger">{{ loadError }}</p>
      <button type="button" class="btn-link mt-3" @click="load">Tentar de novo</button>
    </div>

    <ul v-else class="space-y-3">
      <li
        v-for="provider in providers"
        :key="provider.key"
        :data-test="`erp-${provider.key}`"
        class="card space-y-3 p-5"
        :class="{ 'opacity-70': !provider.available }"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p class="section-title">{{ provider.name }}</p>
            <p class="text-[15px] text-ink-2">{{ provider.description }}</p>
          </div>
          <span v-if="!provider.available" class="pill-neutral" data-test="em-breve">Em breve</span>
          <span v-else-if="provider.connection?.connected" class="pill-success">Conectado</span>
          <span v-else-if="provider.connection?.status" class="pill-warning">Reconexão necessária</span>
          <span v-else class="pill-neutral">Não conectado</span>
        </div>

        <template v-if="provider.available && provider.connection">
          <p v-if="!provider.connection.configured" class="text-[15px] text-danger">
            A integração com o {{ provider.name }} não está configurada no servidor.
          </p>
          <p v-if="provider.connection.status && !provider.connection.connected && provider.connection.error" class="text-[15px] text-danger">
            {{ provider.connection.error }}
          </p>
          <p v-if="provider.connection.costs?.status === 'forbidden'" class="text-[15px] text-danger">
            O app do Olist está sem permissão para ler o Controle de Estoque, então o custo PEPS não é calculado.
          </p>

          <div v-if="provider.connection.status" class="space-y-1 text-[13px] text-ink-3">
            <p>
              Conectado em {{ dateTimeShort(provider.connection.connected_at) }}
              <span v-if="provider.connection.connected_by">por {{ provider.connection.connected_by }}</span>
              · {{ int(provider.connection.products_count ?? 0) }} produtos no Lunna
            </p>
            <p>{{ syncLabel(provider) }}</p>
          </div>

          <div class="flex flex-wrap items-center gap-4 border-t border-line pt-3">
            <button
              v-if="!provider.connection.connected"
              type="button"
              data-test="conectar-olist"
              class="btn-primary"
              :disabled="connecting || !provider.connection.configured"
              @click="connect"
            >
              {{ connecting ? 'Abrindo o Olist...' : provider.connection.status ? 'Reconectar' : 'Conectar' }}
            </button>

            <button v-else type="button" data-test="atualizar-olist" class="btn-secondary" :disabled="syncing" @click="syncNow">
              {{ syncing ? 'Atualizando...' : 'Atualizar agora' }}
            </button>

            <template v-if="provider.connection.status">
              <button
                v-if="!confirmingDisconnect"
                type="button"
                data-test="desconectar-olist"
                class="ml-auto text-[13px] font-semibold text-danger hover:underline"
                @click="confirmingDisconnect = true"
              >
                Desconectar
              </button>
              <template v-else>
                <span class="ml-auto text-[15px] text-ink">
                  Desconectar o Olist? O Lunna para de atualizar estoque e custos; os produtos já lidos continuam aqui.
                </span>
                <button type="button" class="text-[13px] font-semibold text-ink-2 hover:text-ink" @click="confirmingDisconnect = false">
                  Cancelar
                </button>
                <button type="button" data-test="confirmar-desconectar" class="btn-danger-solid" :disabled="disconnecting" @click="disconnect">
                  {{ disconnecting ? 'Desconectando...' : 'Sim, desconectar' }}
                </button>
              </template>
            </template>
          </div>
        </template>
      </li>
    </ul>
  </div>
</template>
