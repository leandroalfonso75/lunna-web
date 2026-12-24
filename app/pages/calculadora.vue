<script setup lang="ts">
import { ArrowPathIcon, CalculatorIcon, ClipboardDocumentIcon, ExclamationTriangleIcon, MagnifyingGlassIcon, BookmarkIcon, TrashIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch, watchEffect } from 'vue'
import { apiErrorMessage } from '../lib/apiErrors'
import { brl, pct } from '../lib/format'
import { createPriceCalculatorClient } from '../lib/priceCalculatorClient'
import type { CalcCategory, CalcChannelInput, CalcContext, CalcInput, CalcQuoteChannel, CalcSearchResult } from '../lib/priceCalculatorClient'
import { usePageHeader } from '../composables/usePageHeader'

/**
 * `/calculadora` — Calculadora de Preços (menu Geral, pedido do dono em 17/12/2026).
 * O usuário informa custo, peso, medidas e categoria (ou carrega um anúncio/produto); o Lunna busca tarifa e frete em
 * cada canal conectado (hoje, cada conta do Mercado Livre) e sugere o preço para a margem desejada. O preço de cada
 * canal pode ser trocado: o detalhamento mostra o lucro antes e depois de Ads. Embalagem e outros custos não têm campo:
 * já estão nas despesas operacionais (decisão do dono). Nada é gravado no canal.
 */
const { $api } = useNuxtApp()
const client = createPriceCalculatorClient($api)

const header = usePageHeader()
watchEffect(() => {
  header.state.title = 'Calculadora de Preços'
  header.state.subtitle = 'Preço sugerido e lucro por canal de venda'
  header.state.sync = null
  header.state.generatedAt = null
  header.state.onRefresh = null
})

const ctx = ref<CalcContext | null>(null)
const ctxError = ref('')
const form = reactive<CalcInput>({
  cost: '', units: '1', weight_kg: '', height: '', width: '', length: '',
  category_id: '', ads_pct: '', tax_pct: '', fixed_pct: '', target_margin_pct: '', round90: true
})
const productTitle = ref('')
const category = ref<CalcCategory | null>(null)
const channels = ref<CalcChannelInput[]>([])
const TYPES = ['gold_special', 'gold_pro'] as const

onMounted(async () => {
  try {
    ctx.value = await client.context()
    // Mercado Livre: Clássico e Premium lado a lado, para comparar (pedido do dono em 17/12/2026)
    channels.value = ctx.value.channels.flatMap((c) => TYPES.map((t) => ({ account_id: c.account_id, listing_type: t, shipping: 'auto' as const, shipping_cost: '', fee_pct: '', price: '' })))
  } catch (err) {
    ctxError.value = apiErrorMessage(err, 'Não foi possível carregar os canais de venda.')
  }
})
/** Imposto, despesas e margem padrão: os da conta (com mais de uma conta, a primeira; cada card usa a sua). */
const firstChannel = computed(() => ctx.value?.channels[0] ?? null)

// ---- carregar anúncio ou produto ----
const search = ref('')
const searchResults = ref<CalcSearchResult[]>([])
const searching = ref(false)
let searchTimer: ReturnType<typeof setTimeout> | undefined
watch(search, (q) => {
  clearTimeout(searchTimer)
  if (q.trim().length < 2) { searchResults.value = []; return }
  searchTimer = setTimeout(async () => {
    searching.value = true
    try { searchResults.value = (await client.search(q.trim())).results } catch { searchResults.value = [] } finally { searching.value = false }
  }, 350)
})
const loadedFrom = ref('')
async function pick(r: CalcSearchResult) {
  searchResults.value = []
  search.value = ''
  try {
    const p = await client.prefill(r.kind, r.id)
    productTitle.value = p.title
    loadedFrom.value = r.kind === 'anuncio' ? `anúncio ${r.id}` : `produto ${p.sku ?? ''}`.trim()
    const s = (v: number | null) => (v === null || v === undefined ? '' : String(v).replace('.', ','))
    Object.assign(form, { cost: s(p.cost), weight_kg: s(p.weight_kg), height: s(p.height), width: s(p.width), length: s(p.length) })
    if (p.category) { category.value = p.category; form.category_id = p.category.id }
    channels.value.forEach((c) => { c.price = '' })
  } catch (err) {
    quoteError.value = apiErrorMessage(err, 'Não foi possível carregar esse anúncio.')
  }
}

// ---- categoria (preditor do Mercado Livre) ----
const categoryOptions = ref<CalcCategory[]>([])
const categoryLoading = ref(false)
const categoryError = ref('')
async function findCategories() {
  const q = productTitle.value.trim()
  if (q.length < 3) { categoryError.value = 'Escreva o nome do produto para buscar a categoria.'; return }
  categoryLoading.value = true
  categoryError.value = ''
  try {
    categoryOptions.value = (await client.categories(q)).results
    if (!categoryOptions.value.length) categoryError.value = 'Nenhuma categoria encontrada para esse nome.'
  } catch (err) {
    categoryError.value = apiErrorMessage(err, 'Não foi possível buscar as categorias.')
  } finally {
    categoryLoading.value = false
  }
}
function chooseCategory(c: CalcCategory) {
  category.value = c
  form.category_id = c.id
  categoryOptions.value = []
}

// ---- cálculo ----
const quote = ref<CalcQuoteChannel[]>([])
const quoting = ref(false)
const quoteError = ref('')
const quotedAt = ref('')
const ready = computed(() => Number(form.cost.replace(',', '.')) > 0 && channels.value.length > 0)
let quoteTimer: ReturnType<typeof setTimeout> | undefined
let seq = 0
async function runQuote() {
  if (!ready.value) { quote.value = []; return }
  const mine = ++seq
  quoting.value = true
  quoteError.value = ''
  try {
    const res = await client.quote({ ...form }, channels.value.map((c) => ({ ...c })))
    if (mine !== seq) return
    quote.value = res.channels
    quotedAt.value = new Date(res.at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
  } catch (err) {
    if (mine === seq) quoteError.value = apiErrorMessage(err, 'Não foi possível calcular agora. Tente de novo.')
  } finally {
    if (mine === seq) quoting.value = false
  }
}
watch([() => JSON.stringify(form), () => JSON.stringify(channels.value)], () => {
  clearTimeout(quoteTimer)
  quoteTimer = setTimeout(runQuote, 600)
})
onBeforeUnmount(() => { clearTimeout(quoteTimer); clearTimeout(searchTimer) })

const quoteFor = (accountId: string, type: string) => quote.value.find((q) => q.account_id === accountId && q.listing_type === type) ?? null
/** Entradas (Clássico e Premium) de uma conta. */
const inputsOf = (accountId: string) => channels.value.filter((c) => c.account_id === accountId)
/** Frete (calculado ou informado) é da conta: vale para as duas colunas. */
function setShipping(accountId: string, field: 'shipping' | 'shipping_cost', value: string) {
  inputsOf(accountId).forEach((c) => { (c as Record<string, string>)[field] = value })
}
/** Coluna com mais lucro pós Ads no preço de cada uma (só destaca quando as duas têm resultado). */
function bestType(accountId: string) {
  const rs = TYPES.map((t) => quoteFor(accountId, t)?.result ?? null)
  if (rs.some((r) => !r)) return null
  const diff = rs[0]!.profit_after_ads - rs[1]!.profit_after_ads
  if (Math.abs(diff) < 0.01) return null // empate: nenhum destaque
  return diff > 0 ? TYPES[0] : TYPES[1]
}
const firstQuote = (accountId: string) => TYPES.map((t) => quoteFor(accountId, t)).find(Boolean) ?? null
function useSuggested(c: CalcChannelInput) { c.price = '' }

// ---- copiar resumo e simulações salvas (no navegador) ----
const copied = ref(false)
function summaryText() {
  const lines = [`Calculadora de Preços — ${productTitle.value || 'produto'}`, `Custo ${brl(Number(form.cost.replace(',', '.')))}${Number(form.units) > 1 ? ` × ${form.units}` : ''}${category.value ? ` · ${category.value.path}` : ''}`]
  for (const q of quote.value) {
    const r = q.result
    if (!r) continue
    lines.push(`${q.label} · ${q.nickname} (${q.listing_label}): preço ${brl(r.price)} · tarifa ${brl(r.fee.amount)} · frete ${brl(r.shipping.amount)} · lucro antes Ads ${brl(r.profit_before_ads)} (${pct(r.margin_before_ads_pct)}) · pós Ads ${brl(r.profit_after_ads)} (${pct(r.margin_after_ads_pct)})`)
  }
  return lines.join('\n')
}
async function copySummary() {
  await navigator.clipboard?.writeText(summaryText())
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}
const STORE = 'lunna-calculadora-simulacoes'
interface Saved { name: string; at: string; form: CalcInput; channels: CalcChannelInput[]; category: CalcCategory | null }
const saved = ref<Saved[]>([])
onMounted(() => { try { saved.value = JSON.parse(localStorage.getItem(STORE) ?? '[]') } catch { saved.value = [] } })
function persist() { localStorage.setItem(STORE, JSON.stringify(saved.value.slice(0, 15))) }
function saveSim() {
  const name = productTitle.value.trim() || `Simulação de ${new Date().toLocaleString('pt-BR')}`
  saved.value = [{ name, at: new Date().toISOString(), form: { ...form }, channels: channels.value.map((c) => ({ ...c })), category: category.value }, ...saved.value.filter((s) => s.name !== name)]
  persist()
}
function openSim(s: Saved) {
  productTitle.value = s.name
  Object.assign(form, s.form)
  category.value = s.category
  channels.value = channels.value.map((c) => s.channels.find((x) => x.account_id === c.account_id && x.listing_type === c.listing_type) ?? c)
}
function removeSim(s: Saved) { saved.value = saved.value.filter((x) => x !== s); persist() }
function clearAll() {
  Object.assign(form, { cost: '', units: '1', weight_kg: '', height: '', width: '', length: '', category_id: '', ads_pct: '', tax_pct: '', fixed_pct: '', target_margin_pct: '', round90: true })
  productTitle.value = ''
  category.value = null
  loadedFrom.value = ''
  channels.value.forEach((c) => Object.assign(c, { price: '', fee_pct: '', shipping: 'auto', shipping_cost: '' }))
  quote.value = []
}
</script>

<template>
  <div class="space-y-4" data-test="calculadora">
    <p v-if="ctxError" class="rounded-card border border-danger bg-danger-soft px-3 py-2 text-[13px] text-danger" role="alert">{{ ctxError }}</p>

    <div class="grid gap-4 xl:grid-cols-[minmax(360px,440px)_1fr]">
      <!-- ===== entradas ===== -->
      <section class="panel space-y-4 p-4" aria-label="Dados do produto" data-test="calc-entradas">
        <div class="flex items-center justify-between gap-2">
          <h2 class="flex items-center gap-2 text-[16px] font-bold text-ink"><CalculatorIcon class="h-5 w-5 text-primary" aria-hidden="true" />Produto</h2>
          <button type="button" class="btn-link text-[13px]" @click="clearAll">Limpar</button>
        </div>

        <div class="relative">
          <MagnifyingGlassIcon class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
          <input v-model="search" type="search" class="input h-10 w-full pl-9" placeholder="Carregar de um anúncio ou produto (título, SKU ou MLB)" aria-label="Buscar anúncio ou produto" data-test="calc-busca" />
          <ul v-if="searchResults.length" class="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-[10px] border border-line bg-surface shadow-lift" data-test="calc-busca-resultados">
            <li v-for="r in searchResults" :key="r.kind + r.id">
              <button type="button" class="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-surface-2" @click="pick(r)">
                <img v-if="r.thumbnail" :src="r.thumbnail" alt="" class="h-8 w-8 shrink-0 rounded object-cover" loading="lazy" />
                <span class="min-w-0"><span class="block truncate text-[13px] text-ink">{{ r.title }}</span>
                  <span class="block text-[12px] text-ink-3">{{ r.kind === 'anuncio' ? r.id : 'Produto do Lunna' }}<template v-if="r.sku"> · {{ r.sku }}</template><template v-if="r.price"> · {{ brl(r.price) }}</template></span></span>
              </button>
            </li>
          </ul>
          <p v-else-if="searching" class="mt-1 text-[12px] text-ink-3">Buscando…</p>
        </div>
        <p v-if="loadedFrom" class="text-[12px] text-ink-3">Dados carregados de {{ loadedFrom }}. Confira e ajuste se precisar.</p>

        <label class="block"><span class="text-[13px] font-semibold text-ink">Nome do produto</span>
          <input v-model="productTitle" type="text" class="input mt-1 h-10 w-full" placeholder="Ex.: Base líquida matte 30 ml" data-test="calc-nome" />
        </label>

        <div>
          <div class="flex items-center justify-between gap-2"><span class="text-[13px] font-semibold text-ink">Categoria (Mercado Livre)</span>
            <button type="button" class="btn-link text-[13px]" :disabled="categoryLoading" data-test="calc-buscar-categoria" @click="findCategories">{{ categoryLoading ? 'Buscando…' : 'Sugerir pela descrição' }}</button></div>
          <p v-if="category" class="mt-1 rounded-[10px] bg-surface-2 px-3 py-2 text-[13px] text-ink" data-test="calc-categoria">{{ category.path }} <span class="text-ink-3">· {{ category.id }}</span></p>
          <p v-else class="mt-1 text-[12px] text-ink-3">Escreva o nome e clique em "Sugerir pela descrição", ou carregue um anúncio.</p>
          <ul v-if="categoryOptions.length" class="mt-1 space-y-1" data-test="calc-categorias">
            <li v-for="c in categoryOptions" :key="c.id"><button type="button" class="w-full rounded-[10px] border border-line px-3 py-1.5 text-left text-[13px] hover:border-primary hover:bg-primary-soft" @click="chooseCategory(c)">{{ c.path }}</button></li>
          </ul>
          <p v-if="categoryError" class="mt-1 text-[12px] text-danger">{{ categoryError }}</p>
        </div>

        <div class="grid grid-cols-2 gap-3">
          <label class="block"><span class="text-[13px] font-semibold text-ink">Custo do produto (R$)</span>
            <input v-model="form.cost" type="text" inputmode="decimal" class="input mt-1 h-10 w-full text-right" placeholder="0,00" data-test="calc-custo" /></label>
          <label class="block"><span class="text-[13px] font-semibold text-ink">Unidades no anúncio</span>
            <input v-model="form.units" type="number" min="1" class="input mt-1 h-10 w-full text-right" title="Kit: o custo é multiplicado pelas unidades" /></label>
        </div>

        <fieldset>
          <legend class="text-[13px] font-semibold text-ink">Embalagem para envio</legend>
          <div class="mt-1 grid grid-cols-4 gap-2">
            <label class="block"><span class="text-[12px] text-ink-3">Peso (kg)</span><input v-model="form.weight_kg" type="text" inputmode="decimal" class="input mt-0.5 h-10 w-full text-right" data-test="calc-peso" /></label>
            <label class="block"><span class="text-[12px] text-ink-3">Altura (cm)</span><input v-model="form.height" type="text" inputmode="decimal" class="input mt-0.5 h-10 w-full text-right" /></label>
            <label class="block"><span class="text-[12px] text-ink-3">Largura (cm)</span><input v-model="form.width" type="text" inputmode="decimal" class="input mt-0.5 h-10 w-full text-right" /></label>
            <label class="block"><span class="text-[12px] text-ink-3">Compr. (cm)</span><input v-model="form.length" type="text" inputmode="decimal" class="input mt-0.5 h-10 w-full text-right" /></label>
          </div>
        </fieldset>

        <fieldset>
          <legend class="text-[13px] font-semibold text-ink">Percentuais sobre o valor da venda</legend>
          <div class="mt-1 grid grid-cols-2 gap-3">
            <label class="block"><span class="text-[12px] text-ink-3">Imposto (%)</span>
              <input v-model="form.tax_pct" type="text" inputmode="decimal" class="input mt-0.5 h-10 w-full text-right" :placeholder="firstChannel ? `${pct(firstChannel.tax_pct)} da conta` : 'da conta'" /></label>
            <label class="block"><span class="text-[12px] text-ink-3">Despesas operacionais (%)</span>
              <input v-model="form.fixed_pct" type="text" inputmode="decimal" class="input mt-0.5 h-10 w-full text-right" :placeholder="firstChannel ? `${pct(firstChannel.fixed_expenses_pct)} da conta` : 'da conta'" /></label>
            <label class="block"><span class="text-[12px] text-ink-3">Margem desejada (%)</span>
              <input v-model="form.target_margin_pct" type="text" inputmode="decimal" class="input mt-0.5 h-10 w-full text-right" :placeholder="firstChannel?.min_margin_pct != null ? `${pct(firstChannel.min_margin_pct)} da conta` : 'da conta'" data-test="calc-margem" /></label>
            <label class="block"><span class="text-[12px] text-ink-3">Ads (%) — opcional</span>
              <input v-model="form.ads_pct" type="text" inputmode="decimal" class="input mt-0.5 h-10 w-full text-right" placeholder="0" data-test="calc-ads" /></label>
          </div>
          <p class="mt-1 text-[12px] text-ink-3">Em branco, vale o da configuração de cada conta. Embalagem e outros custos já estão nas despesas operacionais.</p>
        </fieldset>

        <label class="flex items-center gap-2 text-[13px] text-ink"><input v-model="form.round90" type="checkbox" /> Arredondar o preço sugerido para terminar em ,90</label>

        <div class="flex flex-wrap gap-2 border-t border-line pt-3">
          <button type="button" class="nbtn-secondary nbtn-sm" :disabled="!quote.length" data-test="calc-copiar" @click="copySummary"><ClipboardDocumentIcon class="h-4 w-4" aria-hidden="true" />{{ copied ? 'Copiado!' : 'Copiar resumo' }}</button>
          <button type="button" class="nbtn-secondary nbtn-sm" :disabled="!ready" data-test="calc-salvar" @click="saveSim"><BookmarkIcon class="h-4 w-4" aria-hidden="true" />Salvar simulação</button>
        </div>
        <div v-if="saved.length" data-test="calc-salvas">
          <p class="text-[13px] font-semibold text-ink">Simulações salvas neste navegador</p>
          <ul class="mt-1 space-y-1">
            <li v-for="s in saved" :key="s.name + s.at" class="flex items-center gap-2 text-[13px]">
              <button type="button" class="min-w-0 flex-1 truncate text-left text-primary hover:underline" @click="openSim(s)">{{ s.name }}</button>
              <span class="shrink-0 text-[12px] text-ink-3">{{ new Date(s.at).toLocaleDateString('pt-BR') }}</span>
              <button type="button" class="shrink-0 text-ink-3 hover:text-danger" :aria-label="`Apagar ${s.name}`" @click="removeSim(s)"><TrashIcon class="h-4 w-4" /></button>
            </li>
          </ul>
        </div>
      </section>

      <!-- ===== canais ===== -->
      <section class="space-y-4" aria-label="Preço por canal de venda">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-[16px] font-bold text-ink">Preço por canal de venda</h2>
          <p class="flex items-center gap-1.5 text-[12px] text-ink-3">
            <ArrowPathIcon v-if="quoting" class="h-4 w-4 animate-spin" aria-hidden="true" />
            {{ quoting ? 'Consultando tarifa e frete…' : quotedAt ? `Tarifa e frete consultados às ${quotedAt}` : '' }}
          </p>
        </div>
        <p v-if="quoteError" class="rounded-card border border-danger bg-danger-soft px-3 py-2 text-[13px] text-danger" role="alert">{{ quoteError }}</p>
        <p v-if="!ready" class="panel p-6 text-center text-[14px] text-ink-2" data-test="calc-vazio">Informe o custo do produto para ver o preço sugerido em cada canal.</p>

        <div class="grid gap-4 2xl:grid-cols-2">
          <article v-for="a in ctx?.channels ?? []" :key="a.account_id" class="panel p-4 2xl:col-span-2" data-test="calc-canal">
            <header class="flex flex-wrap items-start justify-between gap-2">
              <div class="flex items-center gap-2">
                <span class="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-extrabold" style="background:#FFE600;color:#2D3277" aria-hidden="true" data-test="calc-canal-selo">ML</span>
                <div><p class="text-[15px] font-bold text-ink">Mercado Livre · {{ a.nickname }}</p>
                  <p v-if="firstQuote(a.account_id)" class="text-[12px] text-ink-3">imposto {{ pct(firstQuote(a.account_id)!.rates.tax) }} · despesas {{ pct(firstQuote(a.account_id)!.rates.fixed) }} · margem desejada {{ pct(firstQuote(a.account_id)!.rates.target) }}</p></div>
              </div>
              <div class="flex flex-wrap gap-2">
                <select :value="inputsOf(a.account_id)[0]?.shipping" class="input h-9 text-[13px]" aria-label="Frete" @change="setShipping(a.account_id, 'shipping', ($event.target as HTMLSelectElement).value)">
                  <option value="auto">Frete calculado pelo ML</option>
                  <option value="manual">Frete informado</option>
                </select>
                <input v-if="inputsOf(a.account_id)[0]?.shipping === 'manual'" :value="inputsOf(a.account_id)[0]?.shipping_cost" type="text" inputmode="decimal" class="input h-9 w-24 text-right text-[13px]" placeholder="R$ frete" aria-label="Frete informado (R$)"
                  @input="setShipping(a.account_id, 'shipping_cost', ($event.target as HTMLInputElement).value)" />
              </div>
            </header>

            <div class="mt-3 grid gap-3 lg:grid-cols-2">
              <section v-for="c in inputsOf(a.account_id)" :key="c.listing_type" class="rounded-[12px] border p-3"
                :class="bestType(a.account_id) === c.listing_type ? 'border-success shadow-[0_0_0_1px_var(--success)]' : 'border-line'" :data-test="`calc-coluna-${c.listing_type}`">
                <div class="flex items-center justify-between gap-2">
                  <h3 class="text-[15px] font-bold text-ink">{{ c.listing_type === 'gold_pro' ? 'Premium' : 'Clássico' }}</h3>
                  <span v-if="bestType(a.account_id) === c.listing_type" class="pill-success" data-test="calc-melhor">Mais lucro</span>
                </div>
                <template v-for="q in (quoteFor(a.account_id, c.listing_type) ? [quoteFor(a.account_id, c.listing_type)!] : [])" :key="q.listing_type">
                  <div class="mt-2 grid grid-cols-2 gap-2">
                    <div class="min-w-0 rounded-[10px] bg-primary-soft px-3 py-2" data-test="calc-sugerido">
                      <p class="text-[12px] font-semibold text-primary">Preço sugerido</p>
                      <p class="whitespace-nowrap text-[18px] font-bold leading-tight text-ink tabular-nums" data-numeric>{{ q.suggested_rounded !== null ? brl(q.suggested_rounded) : '—' }}</p>
                      <p class="text-[11px] text-ink-3">para {{ pct(q.rates.target) }} pós Ads<template v-if="q.suggested_price !== null && q.suggested_rounded !== q.suggested_price"> · exato {{ brl(q.suggested_price) }}</template></p>
                    </div>
                    <label class="block min-w-0 rounded-[10px] border border-line px-2 py-2">
                      <span class="text-[12px] font-semibold text-ink-2">Preço de venda</span>
                      <input v-model="c.price" type="text" inputmode="decimal" class="input mt-1 h-9 w-full min-w-0 !px-2 text-right text-[14px] font-bold tabular-nums" :placeholder="q.suggested_rounded !== null ? brl(q.suggested_rounded) : 'R$'" data-test="calc-preco" />
                      <button v-if="c.price" type="button" class="btn-link mt-1 text-[12px]" @click="useSuggested(c)">Usar o sugerido</button>
                    </label>
                  </div>

                  <table v-if="q.result" class="mt-3 w-full text-[13px]" data-test="calc-detalhe">
                    <tbody>
                      <tr class="border-b border-line"><td class="py-1.5 font-semibold text-ink">Valor da venda</td><td class="py-1.5 text-right font-semibold" data-numeric>{{ brl(q.result.price) }}</td><td class="w-14 py-1.5 text-right text-ink-3">100%</td></tr>
                      <tr><td class="py-1 text-ink-2">Tarifa<template v-if="q.result.fee.pct"> ({{ pct(q.result.fee.pct) }})</template><span class="block text-[11px] text-ink-3">{{ q.result.fee.source }}</span></td><td class="py-1 text-right text-danger" data-numeric>− {{ brl(q.result.fee.amount) }}</td><td class="py-1 text-right text-ink-3">{{ pct(q.result.fee.amount / q.result.price * 100) }}</td></tr>
                      <tr><td class="py-1 text-ink-2">Frete<span class="block text-[11px] text-ink-3">{{ q.result.shipping.source }}<template v-if="q.result.shipping.discount_pct"> · desconto de {{ q.result.shipping.discount_pct }}% já aplicado</template></span></td><td class="py-1 text-right text-danger" data-numeric>− {{ brl(q.result.shipping.amount) }}</td><td class="py-1 text-right text-ink-3">{{ pct(q.result.shipping.amount / q.result.price * 100) }}</td></tr>
                      <tr><td class="py-1 text-ink-2">Imposto</td><td class="py-1 text-right text-danger" data-numeric>− {{ brl(q.result.tax) }}</td><td class="py-1 text-right text-ink-3">{{ pct(q.rates.tax) }}</td></tr>
                      <tr><td class="py-1 text-ink-2">Despesas operacionais</td><td class="py-1 text-right text-danger" data-numeric>− {{ brl(q.result.fixed_expenses) }}</td><td class="py-1 text-right text-ink-3">{{ pct(q.rates.fixed) }}</td></tr>
                      <tr class="border-b border-line"><td class="py-1 text-ink-2">Custo do produto</td><td class="py-1 text-right text-danger" data-numeric>− {{ brl(q.result.cost) }}</td><td class="py-1 text-right text-ink-3">{{ pct(q.result.cost / q.result.price * 100) }}</td></tr>
                      <tr><td class="py-1.5 font-semibold text-ink">Lucro antes Ads</td><td class="py-1.5 text-right font-bold" :class="q.result.profit_before_ads < 0 ? 'text-danger' : 'text-success'" data-numeric data-test="calc-lucro-antes">{{ brl(q.result.profit_before_ads) }}</td><td class="py-1.5 text-right font-semibold" :class="q.result.profit_before_ads < 0 ? 'text-danger' : 'text-success'">{{ pct(q.result.margin_before_ads_pct) }}</td></tr>
                      <tr class="border-b border-line"><td class="py-1 text-ink-2">Ads</td><td class="py-1 text-right" :class="q.result.ads ? 'text-danger' : 'text-ink-3'" data-numeric>{{ q.result.ads ? `− ${brl(q.result.ads)}` : '—' }}</td><td class="py-1 text-right text-ink-3">{{ pct(q.rates.ads) }}</td></tr>
                      <tr><td class="py-1.5 font-semibold text-ink">Lucro pós Ads</td><td class="py-1.5 text-right text-[15px] font-bold" :class="q.result.loss || q.result.below_min ? 'text-danger' : 'text-success'" data-numeric data-test="calc-lucro-pos">{{ brl(q.result.profit_after_ads) }}</td><td class="py-1.5 text-right font-semibold" :class="q.result.loss || q.result.below_min ? 'text-danger' : 'text-success'">{{ pct(q.result.margin_after_ads_pct) }}</td></tr>
                    </tbody>
                  </table>
                  <p v-if="q.result?.loss" class="mt-2 text-[13px] font-semibold text-danger" data-test="calc-alerta">Prejuízo neste preço.</p>
                  <p v-else-if="q.result?.below_min" class="mt-2 text-[13px] font-semibold text-danger" data-test="calc-alerta">Abaixo da margem mínima da conta ({{ pct(q.rates.min ?? 0) }}).</p>

                  <details class="mt-2 text-[12px] text-ink-2">
                    <summary class="cursor-pointer text-ink-3">Ajustar a tarifa manualmente</summary>
                    <label class="mt-1 flex items-center gap-2">Tarifa (%) <input v-model="c.fee_pct" type="text" inputmode="decimal" class="input h-8 w-20 text-right" placeholder="da API" /></label>
                  </details>
                  <ul v-if="q.warnings.length" class="mt-2 space-y-1 text-[12px] text-warning" data-test="calc-avisos">
                    <li v-for="w in q.warnings" :key="w" class="flex items-start gap-1"><ExclamationTriangleIcon class="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{{ w }}</li>
                  </ul>
                </template>
                <p v-if="ready && !quoteFor(a.account_id, c.listing_type)" class="mt-3 text-[13px] text-ink-3">{{ quoting ? 'Calculando…' : 'Sem resultado ainda.' }}</p>
              </section>
            </div>
          </article>

          <article v-for="o in ctx?.other_channels ?? []" :key="o.key" class="panel flex items-center justify-between gap-2 p-4 opacity-70" data-test="calc-canal-desconectado">
            <p class="text-[14px] font-semibold text-ink">{{ o.label }}</p>
            <p v-if="o.connected" class="text-[12px] text-ink-2" data-test="calc-shopee-conectada">conectada ({{ o.shops?.join(', ') }}) · a comissão da {{ o.label }} entra na próxima etapa</p>
            <p v-else class="text-[12px] text-ink-3">não conectado: conecte o canal para calcular</p>
          </article>
        </div>
      </section>
    </div>
  </div>
</template>
