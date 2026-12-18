<script setup lang="ts">
import { computed, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { dateTimeShort, int } from '../../lib/format'

/**
 * Estoque do Lunna no anúncio do Mercado Livre (17/12/2026), por conta. Só anúncios cujo estoque é controlado pelo
 * Lunna (nunca os do ERP nem os do Full). Ligar mostra antes a lista do que vai mudar no ML e pede confirmação.
 * 18/12/2026: atualização na hora por SKU e conferência 4 vezes ao dia.
 */
interface PlanRow { item_id: string; variation_id: number | null; title: string; sku: string; current: number; target: number }
interface LogRow { item_id: string; variation_id: number | null; sku: string | null; before: number | null; after: number; reason: string | null; ok: boolean; error: string | null; created_at: string }
interface Payload { enabled: boolean; simulated: boolean; listings: number; plan: PlanRow[]; log: LogRow[]; updated?: number }

const props = defineProps<{ accountId: string; nickname: string; isAdmin: boolean }>()
const { $api } = useNuxtApp()
const toast = useToast()
const data = ref<Payload | null>(null)
const open = ref(false)
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const confirming = ref(false)

async function load() {
  loading.value = true
  error.value = ''
  try { data.value = await $api('/api/stock_sync', { query: { account_id: props.accountId } }) as Payload } catch (err) { error.value = apiErrorMessage(err, 'Não foi possível carregar.') } finally { loading.value = false }
}
function toggleOpen() { open.value = !open.value; if (open.value && !data.value) void load() }

async function setEnabled(enabled: boolean) {
  busy.value = true
  try {
    data.value = await $api('/api/stock_sync', { method: 'PATCH', query: { account_id: props.accountId }, body: { enabled } }) as Payload
    confirming.value = false
    toast.success(!enabled ? 'Desligado: o Lunna não mexe mais no estoque dos anúncios desta conta.'
      : data.value.simulated ? 'Ligado. Neste ambiente nada é gravado no Mercado Livre: veja o que seria feito no histórico.'
        : `Ligado. ${int(data.value.updated ?? 0)} ${data.value.updated === 1 ? 'anúncio atualizado' : 'anúncios atualizados'} no Mercado Livre.`)
  } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível salvar agora.')) } finally { busy.value = false }
}
async function runNow() {
  busy.value = true
  try {
    data.value = await $api('/api/stock_sync/run', { method: 'POST', query: { account_id: props.accountId } }) as Payload
    toast.success(`${int(data.value.updated ?? 0)} ${data.value.updated === 1 ? 'anúncio atualizado' : 'anúncios atualizados'}.`)
  } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível atualizar agora.')) } finally { busy.value = false }
}
const label = computed(() => (data.value ? (data.value.enabled ? 'Ligado' : 'Desligado') : ''))
</script>

<template>
  <div class="rounded-[12px] border border-line" data-test="estoque-ml">
    <button type="button" class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left" :aria-expanded="open" @click="toggleOpen">
      <span class="text-[14px] font-semibold text-ink">Estoque do Lunna no anúncio do Mercado Livre</span>
      <span class="text-[13px]" :class="data?.enabled ? 'text-success' : 'text-ink-3'">{{ label || (open ? '' : 'ver') }}</span>
    </button>
    <div v-if="open" class="space-y-3 border-t border-line px-3 py-3 text-[13px]">
      <p class="text-ink-2">Para os anúncios cujo estoque é controlado no Lunna (não os do ERP nem os do Full), o Lunna grava no anúncio o saldo do Lunna na hora, a cada venda, cancelamento, devolução ou entrada (só nos anúncios do SKU que mudou e dos kits que usam ele), e confere todos 4 vezes ao dia (00h, 06h, 12h e 18h). Kit recebe o saldo do componente ÷ unidades do kit.</p>
      <p v-if="loading" class="text-ink-3">Carregando…</p>
      <p v-if="error" class="text-danger">{{ error }}</p>
      <template v-if="data">
        <p v-if="data.simulated" class="rounded-[10px] border border-warning bg-warning-soft px-3 py-2 text-ink">Este ambiente não grava estoque no Mercado Livre: as atualizações ficam só registradas como simuladas.</p>
        <p class="text-ink">{{ int(data.listings) }} {{ data.listings === 1 ? 'anúncio controlado' : 'anúncios controlados' }} pelo Lunna nesta conta · {{ data.plan.length ? `${int(data.plan.length)} com estoque diferente do Lunna` : 'todos iguais ao Lunna' }}</p>

        <table v-if="data.plan.length" class="w-full" data-test="estoque-ml-previa">
          <thead><tr class="text-left text-[12px] text-ink-3"><th class="py-1 font-medium">Anúncio</th><th class="py-1 text-right font-medium">No ML</th><th class="py-1 text-right font-medium">Lunna</th></tr></thead>
          <tbody><tr v-for="p in data.plan" :key="p.item_id + (p.variation_id ?? '')" class="border-t border-line">
            <td class="py-1 pr-2"><p class="line-clamp-1 text-ink">{{ p.title }}</p><p class="text-[12px] text-ink-3">{{ p.item_id }}<template v-if="p.variation_id"> · variação {{ p.variation_id }}</template> · {{ p.sku }}</p></td>
            <td class="py-1 text-right" data-numeric>{{ int(p.current) }}</td><td class="py-1 text-right font-semibold" data-numeric>{{ int(p.target) }}</td>
          </tr></tbody>
        </table>

        <div v-if="isAdmin" class="flex flex-wrap items-center gap-2">
          <template v-if="!data.enabled">
            <button v-if="!confirming" type="button" class="btn-primary" :disabled="busy || !data.listings" data-test="estoque-ml-ligar" @click="confirming = true">Ligar</button>
            <template v-else>
              <span class="text-ink">{{ data.plan.length ? `Ligar e gravar agora no Mercado Livre o estoque de ${int(data.plan.length)} ${data.plan.length === 1 ? 'anúncio' : 'anúncios'} da lista acima?` : 'Ligar? Nada muda agora: os anúncios já estão iguais ao Lunna.' }}</span>
              <button type="button" class="btn-secondary" @click="confirming = false">Cancelar</button>
              <button type="button" class="btn-primary" :disabled="busy" data-test="estoque-ml-confirmar" @click="setEnabled(true)">{{ busy ? 'Gravando…' : 'Sim, ligar' }}</button>
            </template>
          </template>
          <template v-else>
            <button type="button" class="btn-secondary" :disabled="busy || !data.plan.length" @click="runNow">Atualizar agora</button>
            <button type="button" class="text-[13px] font-semibold text-danger hover:underline" :disabled="busy" @click="setEnabled(false)">Desligar</button>
          </template>
        </div>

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
