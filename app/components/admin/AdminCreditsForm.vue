<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl } from '../../lib/subscription'

/**
 * Painel do Lunna › Créditos para imagens com IA (22/12/2026): as regras (pacotes, créditos da assinatura e do teste,
 * validade) e, por cliente, o saldo, "Imagens sem cobrança de créditos" (as cortesias), dar créditos de cortesia, o que
 * foi vendido e o custo das imagens na OpenRouter no mês (para ver o lucro).
 */
interface Settings { packages: { credits: number; price: number }[]; monthly: number; annual: number; trial_monthly: number; trial_annual: number; validity_months: number }
interface Row { id: string; name: string; subscription: string | null; images_free: boolean; balance: number; sold_brl: number; sold_month_brl: number; used_month: number; cost_month_usd: number }
interface Payload { settings: Settings; usd_brl: number | null; companies: Row[] }

const { $api } = useNuxtApp()
const toast = useToast()
const data = ref<Payload | null>(null)
const error = ref('')
const saving = ref(false)
const form = reactive<Settings>({ packages: [], monthly: 0, annual: 0, trial_monthly: 0, trial_annual: 0, validity_months: 12 })
const grant = reactive<{ id: string | null; credits: number; note: string }>({ id: null, credits: 10, note: '' })

function fill(d: Payload) {
  data.value = d
  Object.assign(form, JSON.parse(JSON.stringify(d.settings)))
}
onMounted(async () => { try { fill(await $api('/api/admin/credits') as Payload) } catch (err) { error.value = apiErrorMessage(err, 'Não foi possível carregar.') } })

async function save() {
  saving.value = true
  try { fill(await $api('/api/admin/credits', { method: 'PATCH', body: { ...form } }) as Payload); toast.success('Regras dos créditos salvas.') } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível salvar.')) } finally { saving.value = false }
}
async function setFree(row: Row, free: boolean) {
  try { fill(await $api(`/api/admin/credits/companies/${row.id}`, { method: 'PATCH', body: { images_free: free } }) as Payload) } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível salvar.')) }
}
async function give() {
  if (!grant.id) return
  try {
    fill(await $api(`/api/admin/credits/companies/${grant.id}/grant`, { method: 'POST', body: { credits: grant.credits, note: grant.note } }) as Payload)
    toast.success(`${grant.credits} créditos dados.`)
    grant.id = null
    grant.note = ''
  } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível dar os créditos.')) }
}
const profit = (r: Row) => (data.value?.usd_brl != null ? r.sold_month_brl - r.cost_month_usd * data.value.usd_brl : null)
const totals = computed(() => {
  const list = data.value?.companies ?? []
  const sold = list.reduce((s, r) => s + r.sold_month_brl, 0)
  const cost = list.reduce((s, r) => s + r.cost_month_usd, 0)
  return { sold, cost, costBrl: data.value?.usd_brl != null ? cost * data.value.usd_brl : null }
})
const SUB: Record<string, string> = { trialing: 'em teste', active: 'ativa', past_due: 'em atraso', canceled: 'cancelada', courtesy: 'cortesia' }
</script>

<template>
  <div class="space-y-6">
    <p v-if="error" class="text-danger">{{ error }}</p>
    <template v-if="data">
      <section class="card space-y-4 p-5" data-test="creditos-regras">
        <div>
          <p class="text-[16px] font-semibold text-ink">Regras dos créditos para imagens com IA</p>
          <p class="text-[13px] text-ink-3">Cada imagem gerada gasta 1 crédito, inclusive a reprovada pela conferência e refeita; só a falha técnica devolve.</p>
        </div>
        <div>
          <p class="field-label">Pacotes (preço mínimo R$ 5,00, o do Asaas)</p>
          <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div v-for="(p, i) in form.packages" :key="i" class="flex items-center gap-2 rounded-card border border-line p-2">
              <input v-model.number="p.credits" type="number" min="1" class="input w-20" aria-label="créditos" />
              <span class="text-[13px] text-ink-3">por R$</span>
              <input v-model.number="p.price" type="number" min="5" step="0.01" class="input w-24" aria-label="preço" />
              <button type="button" class="text-[13px] text-danger" aria-label="tirar pacote" @click="form.packages.splice(i, 1)">×</button>
            </div>
          </div>
          <button type="button" class="btn-link mt-1" @click="form.packages.push({ credits: 10, price: 17 })">+ pacote</button>
        </div>
        <div class="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <label><span class="field-label">Assinatura mensal (por mês pago)</span><input v-model.number="form.monthly" type="number" min="0" class="input" /></label>
          <label><span class="field-label">Assinatura anual (por ano pago)</span><input v-model.number="form.annual" type="number" min="0" class="input" /></label>
          <label><span class="field-label">Teste grátis (plano mensal)</span><input v-model.number="form.trial_monthly" type="number" min="0" class="input" /></label>
          <label><span class="field-label">Teste grátis (plano anual)</span><input v-model.number="form.trial_annual" type="number" min="0" class="input" /></label>
          <label><span class="field-label">Validade (meses)</span><input v-model.number="form.validity_months" type="number" min="1" class="input" /></label>
        </div>
        <button type="button" class="btn-primary" :disabled="saving" @click="save">{{ saving ? 'Salvando…' : 'Salvar regras' }}</button>
      </section>

      <section class="card p-5" data-test="creditos-clientes">
        <p class="text-[16px] font-semibold text-ink">Clientes</p>
        <p class="text-[13px] text-ink-3">
          No mês: vendido {{ brl(totals.sold) }} · custo das imagens na OpenRouter US$ {{ totals.cost.toFixed(2).replace('.', ',') }}<template v-if="totals.costBrl != null"> (≈ {{ brl(totals.costBrl) }})</template>
        </p>
        <div class="mt-3 overflow-x-auto">
          <table class="w-full text-[13px]">
            <thead><tr class="text-left text-[12px] text-ink-3">
              <th class="py-1 pr-2 font-medium">Cliente</th><th class="py-1 pr-2 text-right font-medium">Saldo</th><th class="py-1 pr-2 text-right font-medium">Usados no mês</th>
              <th class="py-1 pr-2 text-right font-medium">Vendido no mês</th><th class="py-1 pr-2 text-right font-medium">Custo OpenRouter no mês</th><th class="py-1 pr-2 text-right font-medium">Lucro no mês</th>
              <th class="py-1 pr-2 font-medium">Imagens sem cobrança de créditos</th><th class="py-1 font-medium" />
            </tr></thead>
            <tbody>
              <tr v-for="r in data.companies" :key="r.id" class="border-t border-line align-top">
                <td class="py-1.5 pr-2"><span class="text-ink">{{ r.name }}</span><span class="block text-[12px] text-ink-3">{{ SUB[r.subscription ?? ''] ?? r.subscription ?? 'sem assinatura' }}</span></td>
                <td class="py-1.5 pr-2 text-right font-semibold" data-numeric>{{ r.balance }}</td>
                <td class="py-1.5 pr-2 text-right" data-numeric>{{ r.used_month }}</td>
                <td class="py-1.5 pr-2 text-right" data-numeric>{{ brl(r.sold_month_brl) }}</td>
                <td class="py-1.5 pr-2 text-right" data-numeric>US$ {{ r.cost_month_usd.toFixed(2).replace('.', ',') }}</td>
                <td class="py-1.5 pr-2 text-right" data-numeric :class="(profit(r) ?? 0) < 0 ? 'text-danger' : ''">{{ profit(r) == null ? '—' : brl(profit(r)) }}</td>
                <td class="py-1.5 pr-2"><label class="flex items-center gap-1.5"><input type="checkbox" :checked="r.images_free" :data-test="`sem-cobranca-${r.id}`" @change="setFree(r, ($event.target as HTMLInputElement).checked)" /> {{ r.images_free ? 'sem cobrança' : 'cobra créditos' }}</label></td>
                <td class="py-1.5">
                  <button v-if="grant.id !== r.id" type="button" class="btn-link" @click="grant.id = r.id">Dar créditos</button>
                  <div v-else class="flex flex-wrap items-center gap-1">
                    <input v-model.number="grant.credits" type="number" min="1" class="input w-20" aria-label="créditos" />
                    <input v-model="grant.note" class="input w-36" placeholder="motivo (opcional)" aria-label="motivo" />
                    <button type="button" class="btn-primary btn-sm" @click="give">Dar</button>
                    <button type="button" class="btn-link" @click="grant.id = null">Cancelar</button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </template>
  </div>
</template>
