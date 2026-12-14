<script setup lang="ts">
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, onMounted, reactive, ref } from 'vue'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl, int } from '../../lib/format'
import { useToast } from '../../composables/useToast'

/**
 * "Lançar estoque" (14/12/2026, pedido do dono): empresa com custo e estoque controlados no Lunna lança entradas, saídas
 * e balanços com os mesmos campos do lançamento do Olist (tipo, data, quantidade, custo unitário, depósito, observação).
 * O saldo vira o estoque do produto e o custo sai por PEPS (a entrada mais antiga que ainda tem saldo).
 */
interface Movement { id: number; kind: 'E' | 'S' | 'B'; quantity: number; unit_cost: number | null; moved_on: string; deposit: string | null; note: string | null; balance_after: number | null; origin: string; user: string | null }
interface Slot { variation_key: string | null; name: string | null; balance: number; unit_cost: number | null; stock_value: number; shortfall: number; layers: { quantity: number; unit_cost: number }[]; movements: Movement[] }
interface Ledger { lunna_stock: boolean; kinds: Record<string, string>; slots: Slot[] }

const props = defineProps<{ productId: number; canEdit: boolean }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const { $api } = useNuxtApp()
const toast = useToast()
const ledger = ref<Ledger | null>(null)
const loading = ref(true)
const saving = ref(false)
const slotKey = ref<string | null>(null)
const today = () => new Date().toISOString().slice(0, 10)
const form = reactive({ kind: 'E' as 'E' | 'S' | 'B', moved_on: today(), quantity: '', unit_cost: '', deposit: 'Geral', note: '' })

const slot = computed(() => ledger.value?.slots.find((s) => s.variation_key === slotKey.value) ?? ledger.value?.slots[0] ?? null)
const KIND_HELP: Record<string, string> = {
  E: 'Entrada: soma ao saldo. Informe o custo unitário (ex.: da nota de compra); ele entra no PEPS.',
  S: 'Saída: tira do saldo (venda fora do Mercado Livre, perda, uso). Sai das entradas mais antigas.',
  B: 'Balanço: define o saldo (contagem). Para cima, entra com o custo informado ou o da última entrada.'
}

async function load() {
  loading.value = true
  try {
    ledger.value = await $api<Ledger>(`/api/catalog_products/${props.productId}/stock_movements`)
    if (slotKey.value === null && ledger.value.slots[0]) slotKey.value = ledger.value.slots[0].variation_key
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível carregar o estoque.'))
  } finally {
    loading.value = false
  }
}
onMounted(load)

async function save() {
  saving.value = true
  try {
    ledger.value = await $api<Ledger>(`/api/catalog_products/${props.productId}/stock_movements`, {
      method: 'POST',
      body: { kind: form.kind, moved_on: form.moved_on, quantity: form.quantity, unit_cost: form.kind === 'S' ? null : form.unit_cost || null,
        deposit: form.deposit, note: form.note, variation_key: slotKey.value }
    })
    toast.success(`${ledger.value.kinds[form.kind]} lançada.`)
    form.quantity = ''
    form.unit_cost = ''
    form.note = ''
    emit('changed')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível lançar.'))
  } finally {
    saving.value = false
  }
}
const dateBr = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR')
</script>

<template>
  <section class="card space-y-4 border-primary p-5" role="dialog" aria-label="Lançar estoque" data-test="lancar-estoque">
    <div class="flex items-start gap-3">
      <div class="min-w-0 flex-1">
        <h2 class="text-[16px] font-semibold text-ink">Lançar estoque</h2>
        <p class="text-[12px] text-ink-3">Custo e estoque controlados no Lunna. O custo do produto é calculado por PEPS a partir das entradas.</p>
      </div>
      <button type="button" class="btn-link p-1" aria-label="Fechar" @click="emit('close')"><XMarkIcon class="h-5 w-5" /></button>
    </div>

    <p v-if="loading" class="text-[13px] text-ink-3">Carregando…</p>
    <template v-else-if="ledger && slot">
      <div v-if="ledger.slots.length > 1" class="flex flex-wrap gap-2" role="tablist" aria-label="Variação">
        <button v-for="s in ledger.slots" :key="s.variation_key ?? 'produto'" type="button" role="tab" :aria-selected="s.variation_key === slotKey"
          class="rounded-full border px-3 py-1 text-[13px]" :class="s.variation_key === slotKey ? 'border-primary bg-primary-soft font-semibold text-primary' : 'border-line text-ink-2'"
          data-test="lancar-estoque-variacao" @click="slotKey = s.variation_key">{{ s.name }} · {{ int(s.balance) }}</button>
      </div>

      <div class="grid gap-3 sm:grid-cols-3">
        <div class="rounded-card border border-line p-3"><p class="text-[12px] text-ink-3">Saldo</p><p class="text-[20px] font-bold text-ink" data-test="lancar-estoque-saldo">{{ int(slot.balance) }}</p></div>
        <div class="rounded-card border border-line p-3"><p class="text-[12px] text-ink-3">Custo unitário (PEPS)</p><p class="text-[20px] font-bold text-ink" data-test="lancar-estoque-custo">{{ slot.unit_cost !== null ? brl(slot.unit_cost) : '—' }}</p></div>
        <div class="rounded-card border border-line p-3"><p class="text-[12px] text-ink-3">Valor em estoque</p><p class="text-[20px] font-bold text-ink">{{ brl(slot.stock_value) }}</p></div>
      </div>
      <p v-if="slot.shortfall > 0" class="text-[12px] text-warning">Saíram {{ int(slot.shortfall) }} unidade(s) a mais do que havia em estoque: confira as entradas.</p>

      <form v-if="canEdit" class="grid gap-3 rounded-card border border-line p-3 md:grid-cols-6" data-test="lancar-estoque-form" @submit.prevent="save">
        <label class="flex flex-col gap-1 text-[12px] text-ink-2 md:col-span-2">Tipo
          <select v-model="form.kind" class="input h-9" data-test="lancar-estoque-tipo">
            <option value="E">Entrada</option><option value="S">Saída</option><option value="B">Balanço</option>
          </select>
        </label>
        <label class="flex flex-col gap-1 text-[12px] text-ink-2">Data<input v-model="form.moved_on" type="date" class="input h-9" required /></label>
        <label class="flex flex-col gap-1 text-[12px] text-ink-2">Quantidade<input v-model="form.quantity" type="text" inputmode="decimal" class="input h-9 text-right" required data-test="lancar-estoque-qtd" /></label>
        <label v-if="form.kind !== 'S'" class="flex flex-col gap-1 text-[12px] text-ink-2">Custo unitário (R$)<input v-model="form.unit_cost" type="text" inputmode="decimal" class="input h-9 text-right" :required="form.kind === 'E'" :placeholder="form.kind === 'B' ? 'opcional' : ''" data-test="lancar-estoque-custo-input" /></label>
        <label class="flex flex-col gap-1 text-[12px] text-ink-2">Depósito<input v-model="form.deposit" type="text" class="input h-9" /></label>
        <label class="flex flex-col gap-1 text-[12px] text-ink-2 md:col-span-5">Observações<input v-model="form.note" type="text" class="input h-9" placeholder="Ex.: NF 1234 do fornecedor" /></label>
        <div class="flex items-end"><button type="submit" class="btn-primary h-9 w-full" :disabled="saving" data-test="lancar-estoque-salvar">{{ saving ? 'Lançando…' : 'Lançar' }}</button></div>
        <p class="text-[12px] text-ink-3 md:col-span-6">{{ KIND_HELP[form.kind] }}</p>
      </form>

      <div class="overflow-x-auto">
        <table class="w-full min-w-[640px] text-[12px]" data-test="lancar-estoque-historico">
          <thead><tr class="border-b border-line text-left text-ink-2">
            <th class="py-1 pr-2 font-semibold">Data</th><th class="py-1 pr-2 font-semibold">Tipo</th><th class="py-1 pr-2 text-right font-semibold">Quantidade</th>
            <th class="py-1 pr-2 text-right font-semibold">Custo unit.</th><th class="py-1 pr-2 text-right font-semibold">Saldo</th><th class="py-1 pr-2 font-semibold">Depósito</th>
            <th class="py-1 pr-2 font-semibold">Observações</th><th class="py-1 font-semibold">Por</th>
          </tr></thead>
          <tbody>
            <tr v-if="!slot.movements.length"><td colspan="8" class="py-3 text-center text-ink-3">Nenhum lançamento ainda.</td></tr>
            <tr v-for="m in slot.movements" :key="m.id" class="border-b border-line">
              <td class="py-1 pr-2">{{ dateBr(m.moved_on) }}</td>
              <td class="py-1 pr-2" :class="m.kind === 'E' ? 'text-success' : m.kind === 'S' ? 'text-danger' : 'text-ink'">{{ ledger.kinds[m.kind] }}</td>
              <td class="py-1 pr-2 text-right tabular-nums">{{ int(m.quantity) }}</td>
              <td class="py-1 pr-2 text-right tabular-nums">{{ m.unit_cost !== null ? brl(m.unit_cost) : '—' }}</td>
              <td class="py-1 pr-2 text-right tabular-nums">{{ m.balance_after !== null ? int(m.balance_after) : '—' }}</td>
              <td class="py-1 pr-2">{{ m.deposit ?? '—' }}</td>
              <td class="py-1 pr-2">{{ m.note ?? '' }}</td>
              <td class="py-1 text-ink-3">{{ m.user ?? '' }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
  </section>
</template>
