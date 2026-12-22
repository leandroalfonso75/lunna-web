<script setup lang="ts">
import { computed, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { dateTimeShort, int } from '../../lib/format'
import StockSyncPlanTable from './StockSyncPlanTable.vue'
import type { StockSyncPayload } from './stockSync'

/**
 * Estoque no anúncio do Mercado Livre, por conta (17/12/2026). Anúncios cujo estoque é controlado pelo Lunna recebem o
 * saldo do Lunna; nunca os do Full. Ligar mostra antes a lista do que vai mudar no ML e pede confirmação.
 * 18/12/2026: atualização na hora por SKU e conferência 4 vezes ao dia.
 * 22/12/2026: "Produtos do ERP" — para a conta sem a integração do próprio ERP, os SKUs do ERP recebem o disponível do
 * ERP (menos as vendas ainda sem nota no ERP). Reativar os pausados por falta de estoque é opção à parte, desligada.
 */
type Option = 'enabled' | 'erp' | 'reactivate'

const props = defineProps<{ accountId: string; nickname: string; isAdmin: boolean }>()
const { $api } = useNuxtApp()
const toast = useToast()
const data = ref<StockSyncPayload | null>(null)
const open = ref(false)
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const confirming = ref<Option | null>(null)

async function load() {
  loading.value = true
  error.value = ''
  try { data.value = await $api('/api/stock_sync', { query: { account_id: props.accountId } }) as StockSyncPayload } catch (err) { error.value = apiErrorMessage(err, 'Não foi possível carregar.') } finally { loading.value = false }
}
function toggleOpen() { open.value = !open.value; if (open.value && !data.value) void load() }

const plural = (n: number) => `${int(n)} ${n === 1 ? 'anúncio' : 'anúncios'}`
function savedMessage(option: Option, on: boolean, d: StockSyncPayload) {
  if (!on) {
    return option === 'enabled' ? 'Desligado: o Lunna não mexe mais no estoque dos anúncios desta conta.'
      : option === 'erp' ? 'Os produtos do ERP saíram: o Lunna não mexe mais no estoque deles nesta conta.'
        : 'Os anúncios pausados por falta de estoque ficam como estão.'
  }
  if (!d.enabled) return 'Salvo. Nada é gravado no Mercado Livre enquanto o estoque no anúncio estiver desligado.'
  if (d.simulated) return 'Salvo. Neste ambiente nada é gravado no Mercado Livre: veja o que seria feito no histórico.'
  return `Salvo. ${plural(d.updated ?? 0)} ${d.updated === 1 ? 'atualizado' : 'atualizados'} no Mercado Livre.`
}
async function setOption(option: Option, on: boolean) {
  busy.value = true
  try {
    data.value = await $api('/api/stock_sync', { method: 'PATCH', query: { account_id: props.accountId }, body: { [option]: on } }) as StockSyncPayload
    confirming.value = null
    toast.success(savedMessage(option, on, data.value))
  } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível salvar agora.')) } finally { busy.value = false }
}
async function runNow() {
  busy.value = true
  try {
    data.value = await $api('/api/stock_sync/run', { method: 'POST', query: { account_id: props.accountId } }) as StockSyncPayload
    toast.success(`${plural(data.value.updated ?? 0)} ${data.value.updated === 1 ? 'atualizado' : 'atualizados'}.`)
  } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível atualizar agora.')) } finally { busy.value = false }
}
const label = computed(() => (data.value ? (data.value.enabled ? (data.value.erp ? 'Ligado · Lunna e ERP' : 'Ligado') : 'Desligado') : ''))
function confirmText(rows: number) {
  if (!data.value?.enabled) return 'Salvar? Nada vai para o Mercado Livre enquanto o estoque no anúncio estiver desligado.'
  return rows ? `Salvar e gravar agora no Mercado Livre o estoque de ${plural(rows)} da lista acima?` : 'Salvar? Nada muda agora: os anúncios já estão iguais.'
}
</script>

<template>
  <div class="rounded-[12px] border border-line" data-test="estoque-ml">
    <button type="button" class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left" :aria-expanded="open" @click="toggleOpen">
      <span class="text-[14px] font-semibold text-ink">Estoque no anúncio do Mercado Livre</span>
      <span class="text-[13px]" :class="data?.enabled ? 'text-success' : 'text-ink-3'">{{ label || (open ? '' : 'ver') }}</span>
    </button>
    <div v-if="open" class="space-y-3 border-t border-line px-3 py-3 text-[13px]">
      <p class="text-ink-2">Para os anúncios cujo estoque é controlado no Lunna (nunca os do Full), o Lunna grava no anúncio o saldo do Lunna na hora, a cada venda, cancelamento, devolução ou entrada (só nos anúncios do SKU que mudou e dos kits que usam ele), e confere todos 4 vezes ao dia (00h, 06h, 12h e 18h). Kit recebe o saldo do componente ÷ unidades do kit.</p>
      <p v-if="loading" class="text-ink-3">Carregando…</p>
      <p v-if="error" class="text-danger">{{ error }}</p>
      <template v-if="data">
        <p v-if="data.simulated" class="rounded-[10px] border border-warning bg-warning-soft px-3 py-2 text-ink">Este ambiente não grava estoque no Mercado Livre: as atualizações ficam só registradas como simuladas.</p>
        <p class="text-ink">
          {{ data.listings === 1 ? '1 anúncio com estoque cuidado' : `${int(data.listings)} anúncios com estoque cuidado` }} pelo Lunna nesta conta<template v-if="data.erp"> ({{ int(data.erp_listings) }} do ERP)</template>
          · {{ data.plan.length ? `${int(data.plan.length)} com estoque diferente` : 'todos iguais' }}
        </p>
        <StockSyncPlanTable v-if="data.plan.length" :rows="data.plan" test-id="estoque-ml-previa" />

        <div v-if="isAdmin" class="flex flex-wrap items-center gap-2">
          <template v-if="!data.enabled">
            <button v-if="confirming !== 'enabled'" type="button" class="btn-primary" :disabled="busy || !data.listings" data-test="estoque-ml-ligar" @click="confirming = 'enabled'">Ligar</button>
            <template v-else>
              <span class="text-ink">{{ data.plan.length ? `Ligar e gravar agora no Mercado Livre o estoque de ${plural(data.plan.length)} da lista acima?` : 'Ligar? Nada muda agora: os anúncios já estão iguais.' }}</span>
              <button type="button" class="btn-secondary" @click="confirming = null">Cancelar</button>
              <button type="button" class="btn-primary" :disabled="busy" data-test="estoque-ml-confirmar" @click="setOption('enabled', true)">{{ busy ? 'Gravando…' : 'Sim, ligar' }}</button>
            </template>
          </template>
          <template v-else>
            <button type="button" class="btn-secondary" :disabled="busy || !data.plan.length" @click="runNow">Atualizar agora</button>
            <button type="button" class="text-[13px] font-semibold text-danger hover:underline" :disabled="busy" @click="setOption('enabled', false)">Desligar</button>
          </template>
        </div>

        <section class="space-y-2 rounded-[10px] border border-line px-3 py-2" data-test="estoque-ml-erp">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <p class="font-semibold text-ink">Produtos do ERP</p>
            <span class="text-[12px] font-semibold" :class="data.erp ? 'text-success' : 'text-ink-3'">{{ data.erp ? 'Incluídos' : 'Não incluídos' }}</span>
          </div>
          <p class="text-ink-2">Use só na conta que não tem a integração do próprio ERP: na conta ligada ao ERP, quem atualiza o estoque é o próprio ERP. O Lunna grava o disponível do ERP, menos as vendas desta conta que ainda não têm nota de saída emitida no ERP (é a nota que baixa o estoque lá). Kit do ERP recebe o menor disponível dos componentes; disponível negativo vai como 0. Anúncio pausado por você não é mexido.</p>

          <template v-if="!data.erp">
            <p class="text-ink">{{ data.erp_preview?.length ? `Ao incluir, ${plural(data.erp_preview.length)} ${data.erp_preview.length === 1 ? 'muda' : 'mudam'}:` : 'Ao incluir, nenhum anúncio muda agora.' }}</p>
            <StockSyncPlanTable v-if="data.erp_preview?.length" :rows="data.erp_preview" test-id="estoque-ml-erp-previa" />
            <div v-if="isAdmin" class="flex flex-wrap items-center gap-2">
              <button v-if="confirming !== 'erp'" type="button" class="btn-secondary" :disabled="busy" data-test="estoque-ml-erp-incluir" @click="confirming = 'erp'">Incluir os produtos do ERP</button>
              <template v-else>
                <span class="text-ink">{{ confirmText(data.erp_preview?.length ?? 0) }}</span>
                <button type="button" class="btn-secondary" @click="confirming = null">Cancelar</button>
                <button type="button" class="btn-primary" :disabled="busy" data-test="estoque-ml-erp-confirmar" @click="setOption('erp', true)">{{ busy ? 'Gravando…' : 'Sim, incluir' }}</button>
              </template>
            </div>
          </template>

          <template v-else>
            <div class="space-y-2 border-t border-line pt-2" data-test="estoque-ml-reativar">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <p class="font-semibold text-ink">Reativar anúncios pausados por falta de estoque</p>
                <span class="text-[12px] font-semibold" :class="data.reactivate ? 'text-success' : 'text-ink-3'">{{ data.reactivate ? 'Ligado' : 'Desligado' }}</span>
              </div>
              <p class="text-ink-2">Quando o ERP tiver estoque de um anúncio que o Mercado Livre pausou por falta de estoque, o Lunna grava o estoque e o Mercado Livre volta a deixá-lo ativo. Desligado, esses anúncios ficam pausados como estão.</p>
              <template v-if="!data.reactivate">
                <p class="text-ink">{{ data.reactivate_preview?.length ? `Ao ligar, ${plural(data.reactivate_preview.length)} ${data.reactivate_preview.length === 1 ? 'volta' : 'voltam'} a ficar ${data.reactivate_preview.length === 1 ? 'ativo' : 'ativos'}:` : 'Ao ligar, nenhum anúncio pausado volta agora: o ERP não tem estoque deles.' }}</p>
                <StockSyncPlanTable v-if="data.reactivate_preview?.length" :rows="data.reactivate_preview" test-id="estoque-ml-reativar-previa" />
                <div v-if="isAdmin" class="flex flex-wrap items-center gap-2">
                  <button v-if="confirming !== 'reactivate'" type="button" class="btn-secondary" :disabled="busy" data-test="estoque-ml-reativar-ligar" @click="confirming = 'reactivate'">Ligar</button>
                  <template v-else>
                    <span class="text-ink">{{ confirmText(data.reactivate_preview?.length ?? 0) }}</span>
                    <button type="button" class="btn-secondary" @click="confirming = null">Cancelar</button>
                    <button type="button" class="btn-primary" :disabled="busy" data-test="estoque-ml-reativar-confirmar" @click="setOption('reactivate', true)">{{ busy ? 'Gravando…' : 'Sim, ligar' }}</button>
                  </template>
                </div>
              </template>
              <button v-else-if="isAdmin" type="button" class="text-[13px] font-semibold text-danger hover:underline" :disabled="busy" @click="setOption('reactivate', false)">Desligar</button>
            </div>
            <button v-if="isAdmin" type="button" class="text-[13px] font-semibold text-danger hover:underline" :disabled="busy" data-test="estoque-ml-erp-tirar" @click="setOption('erp', false)">Tirar os produtos do ERP</button>
          </template>
        </section>

        <div v-if="data.log.length">
          <p class="font-semibold text-ink">Últimas atualizações</p>
          <ul class="mt-1 max-h-56 space-y-1 overflow-y-auto" data-test="estoque-ml-historico">
            <li v-for="l in data.log" :key="l.item_id + l.created_at + (l.variation_id ?? '')" class="flex flex-wrap gap-x-2 text-[12px]">
              <span class="text-ink-3">{{ dateTimeShort(l.created_at) }}</span>
              <span class="text-ink">{{ l.item_id }} · {{ l.sku }}</span>
              <span data-numeric>{{ l.before ?? '—' }} → {{ l.after }}</span>
              <span :class="l.ok ? 'text-success' : 'text-danger'">{{ l.ok ? 'gravado' : l.error }}</span>
              <span v-if="l.reason" class="text-ink-3">· {{ l.reason }}</span>
            </li>
          </ul>
        </div>
      </template>
    </div>
  </div>
</template>
