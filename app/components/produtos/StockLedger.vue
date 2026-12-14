<script setup lang="ts">
import { XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, onMounted, reactive, ref } from 'vue'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl, int } from '../../lib/format'
import { useToast } from '../../composables/useToast'

/**
 * "Lançar estoque" (14/12/2026, pedido do dono): entradas, saídas e balanços com os mesmos campos do lançamento do Olist
 * (tipo, data, quantidade, custo unitário, depósito, observação); custo por PEPS. Cada conta no modo Lunna cuida do seu
 * estoque (um razão por conta); com "Controle de estoque único" o produto tem um só, para todas as contas.
 */
interface Movement { id: number; kind: 'E' | 'S' | 'B'; quantity: number; unit_cost: number | null; moved_on: string; deposit: string | null; note: string | null; balance_after: number | null; origin: string; user: string | null }
interface Slot { variation_key: string | null; name: string | null; balance: number; unit_cost: number | null; stock_value: number; shortfall: number; layers: { quantity: number; unit_cost: number }[]; movements: Movement[] }
interface LedgerBook { ml_account_id: string | null; label: string; slots: Slot[] }
interface Ledger { lunna_stock: boolean; kinds: Record<string, string>; stock_unified: boolean; stock_unified_source: 'erp' | 'lunna' | null
  accounts: { id: string; nickname: string; cost_source: 'erp' | 'lunna' }[]; ledgers: LedgerBook[] }

const props = defineProps<{ productId: number; canEdit: boolean }>()
const emit = defineEmits<{ close: []; changed: [] }>()

const { $api } = useNuxtApp()
const toast = useToast()
const ledger = ref<Ledger | null>(null)
const loading = ref(true)
const saving = ref(false)
const slotKey = ref<string | null>(null)
const bookId = ref<string | null | undefined>(undefined)
const book = computed(() => ledger.value?.ledgers.find((l) => l.ml_account_id === bookId.value) ?? ledger.value?.ledgers[0] ?? null)
// Controle de estoque único (cadastro do produto)
const unified = reactive({ on: false, source: 'lunna' as 'erp' | 'lunna' })
const savingUnified = ref(false)
function syncUnified() {
  unified.on = !!ledger.value?.stock_unified
  unified.source = ledger.value?.stock_unified_source ?? 'lunna'
  if (!ledger.value?.ledgers.some((l) => l.ml_account_id === bookId.value)) bookId.value = ledger.value?.ledgers[0]?.ml_account_id
}
async function saveUnified() {
  savingUnified.value = true
  try {
    ledger.value = await $api<Ledger>(`/api/catalog_products/${props.productId}/stock_control`, { method: 'PATCH', body: { stock_unified: unified.on, stock_unified_source: unified.source } })
    syncUnified()
    toast.success(unified.on ? `Controle de estoque único pelo ${unified.source === 'lunna' ? 'Lunna' : 'ERP'} ligado.` : 'Cada conta volta a cuidar do seu estoque.')
    emit('changed')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível salvar.'))
  } finally {
    savingUnified.value = false
  }
}
const today = () => new Date().toISOString().slice(0, 10)
const form = reactive({ kind: 'E' as 'E' | 'S' | 'B', moved_on: today(), quantity: '', unit_cost: '', deposit: 'Geral', note: '' })

const slot = computed(() => book.value?.slots.find((s) => s.variation_key === slotKey.value) ?? book.value?.slots[0] ?? null)
const KIND_HELP: Record<string, string> = {
  E: 'Entrada: soma ao saldo. Informe o custo unitário (ex.: da nota de compra); ele entra no PEPS.',
  S: 'Saída: tira do saldo (venda fora do Mercado Livre, perda, uso). Sai das entradas mais antigas.',
  B: 'Balanço: define o saldo (contagem). Para cima, entra com o custo informado ou o da última entrada.'
}

async function load() {
  loading.value = true
  try {
    ledger.value = await $api<Ledger>(`/api/catalog_products/${props.productId}/stock_movements`)
    syncUnified()
    const first = ledger.value.ledgers[0]?.slots[0]
    if (slotKey.value === null && first) slotKey.value = first.variation_key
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
        deposit: form.deposit, note: form.note, variation_key: slotKey.value, ml_account_id: book.value?.ml_account_id ?? null }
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
        <p class="text-[12px] text-ink-3">Cada conta no modo Lunna cuida do seu estoque. O custo é calculado por PEPS a partir das entradas.</p>
      </div>
      <button type="button" class="btn-link p-1" aria-label="Fechar" @click="emit('close')"><XMarkIcon class="h-5 w-5" /></button>
    </div>

    <!-- Controle de estoque único (cadastro do produto, 14/12/2026) -->
    <div v-if="ledger" class="space-y-2 rounded-card border border-line p-3" data-test="controle-unico">
      <label class="flex items-center gap-2 text-[13px] font-semibold text-ink">
        <input v-model="unified.on" type="checkbox" :disabled="!canEdit" data-test="controle-unico-ligar" /> Controle de estoque único
      </label>
      <p class="text-[12px] text-ink-3">Todas as contas usam um só saldo deste produto, em vez de cada conta cuidar do seu.</p>
      <div v-if="unified.on" class="flex flex-wrap items-center gap-3 text-[13px]">
        <span class="text-ink-2">Origem:</span>
        <label class="flex items-center gap-1"><input v-model="unified.source" type="radio" value="lunna" :disabled="!canEdit" data-test="controle-unico-lunna" /> Lunna</label>
        <label class="flex items-center gap-1"><input v-model="unified.source" type="radio" value="erp" :disabled="!canEdit" data-test="controle-unico-erp" /> ERP</label>
      </div>
      <p v-if="unified.on && unified.source === 'lunna'" class="text-[12px] text-warning">Com origem Lunna, as vendas deste produto em todas as contas, inclusive nas que usam o ERP, baixam o estoque no Lunna.</p>
      <p v-if="unified.on && unified.source === 'erp'" class="text-[12px] text-ink-3">Com origem ERP, o estoque e o custo vêm do ERP para todas as contas; os lançamentos são feitos no ERP.</p>
      <button v-if="canEdit && (unified.on !== ledger.stock_unified || (unified.on && unified.source !== ledger.stock_unified_source))" type="button" class="btn-secondary h-8" :disabled="savingUnified" data-test="controle-unico-salvar" @click="saveUnified">{{ savingUnified ? 'Salvando…' : 'Salvar' }}</button>
    </div>

    <p v-if="loading" class="text-[13px] text-ink-3">Carregando…</p>
    <p v-else-if="ledger && !ledger.ledgers.length" class="rounded-card border border-line p-3 text-[13px] text-ink-2" data-test="lancar-estoque-sem-conta">
      Nenhuma conta controla o estoque no Lunna{{ ledger.stock_unified ? ' (controle único pelo ERP)' : '' }}. Escolha "Controlados no Lunna" para uma conta em Configurações › Empresa, ou ligue o controle único pelo Lunna acima.
    </p>
    <template v-else-if="ledger && slot">
      <div v-if="ledger.ledgers.length > 1" class="flex flex-wrap gap-2" role="tablist" aria-label="Conta">
        <button v-for="l in ledger.ledgers" :key="l.ml_account_id ?? 'unico'" type="button" role="tab" :aria-selected="l.ml_account_id === book?.ml_account_id"
          class="rounded-card border px-3 py-1.5 text-[13px]" :class="l.ml_account_id === book?.ml_account_id ? 'border-primary bg-primary-soft font-semibold text-primary' : 'border-line text-ink-2'"
          data-test="lancar-estoque-conta" @click="bookId = l.ml_account_id">Conta {{ l.label }}</button>
      </div>
      <p v-else class="text-[12px] font-semibold text-ink-2" data-test="lancar-estoque-razao">{{ book?.ml_account_id ? `Conta ${book.label}` : book?.label }}</p>
      <div v-if="(book?.slots.length ?? 0) > 1" class="flex flex-wrap gap-2" role="tablist" aria-label="Variação">
        <button v-for="s in book?.slots ?? []" :key="s.variation_key ?? 'produto'" type="button" role="tab" :aria-selected="s.variation_key === slotKey"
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
