<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import type { SettingsClient } from '../../lib/settingsClient'
import { useSessionStore } from '../../stores/session'
import type { Company, CompanyUpdatePayload } from '../../types/api'
import DeleteAccount from './DeleteAccount.vue'
import SettingsSkeleton from './SettingsSkeleton.vue'

/**
 * Ruling P4-7 (mesma convenção do timeia): o componente recebe o client já
 * construído via prop — nunca importa `lib/apiClient`/`lib/authClient`
 * direto (a página, `configuracoes/index.vue`, é quem chama `useSettings()`).
 */
const props = defineProps<{ settingsApi: SettingsClient }>()
const toast = useToast()
const session = useSessionStore()
const { $api } = useNuxtApp()

const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
const saveError = ref('')

const form = reactive({
  name: '',
  tax_pct: '',
  fixed_expenses_pct: '',
  min_margin_pct: '',
  max_margin_pct: '',
  abc_cut_a: '',
  abc_cut_b: '',
  group_up_pct: '',
  group_down_pct: ''
})

// Origem do custo e do estoque por conta (14/12/2026): salva na hora, conta por conta
const savingSource = ref(false)
async function setCostSource(id: string, value: 'erp' | 'lunna') {
  savingSource.value = true
  try {
    const res = await $api<{ ml_account: { cost_source?: 'erp' | 'lunna' } }>(`/api/ml_accounts/${id}`, { method: 'PATCH', body: { cost_source: value } })
    session.setAccounts(session.mlAccounts.map((a) => (a.id === id ? { ...a, ...res.ml_account } : a)))
    toast.success(value === 'lunna' ? 'Custo e estoque desta conta passam a ser controlados no Lunna.' : 'Custo e estoque desta conta passam a vir do ERP.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível salvar agora.'))
  } finally {
    savingSource.value = false
  }
}

/** Snapshot do form logo após carregar/salvar — base da comparação de "há alterações". */
const savedSnapshot = ref('')
// IA: desde 10/12/2026 a chave e os modelos são da IA única do Lunna, no Painel do Lunna (a empresa não vê nem muda).

function fillForm(c: Company) {
  form.name = c.name
  form.tax_pct = String(c.tax_pct)
  form.fixed_expenses_pct = String(c.fixed_expenses_pct ?? 0)
  form.min_margin_pct = String(c.min_margin_pct)
  form.max_margin_pct = c.max_margin_pct === null || c.max_margin_pct === undefined ? '' : String(c.max_margin_pct)
  form.abc_cut_a = String(c.abc_cut_a)
  form.abc_cut_b = String(c.abc_cut_b)
  form.group_up_pct = String(c.group_up_pct)
  form.group_down_pct = String(c.group_down_pct)
  savedSnapshot.value = JSON.stringify(form)
}

const isDirty = computed(() => JSON.stringify(form) !== savedSnapshot.value)

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const { company } = await props.settingsApi.getCompany()
    fillForm(company)
  } catch {
    loadError.value = 'Não foi possível carregar os dados da empresa agora. Tente de novo.'
  } finally {
    loading.value = false
  }
}

onMounted(load)

/** Aceita "12,3" ou "12.3" — a API espera um número. */
function parseDecimal(value: string): number {
  return Number(value.replace(',', '.'))
}

async function submit() {
  saveError.value = ''
  saving.value = true
  try {
    const payload: CompanyUpdatePayload = {
      name: form.name,
      tax_pct: parseDecimal(form.tax_pct),
      fixed_expenses_pct: parseDecimal(form.fixed_expenses_pct),
      min_margin_pct: parseDecimal(form.min_margin_pct),
      max_margin_pct: form.max_margin_pct.trim() ? parseDecimal(form.max_margin_pct) : null,
      abc_cut_a: parseDecimal(form.abc_cut_a),
      abc_cut_b: parseDecimal(form.abc_cut_b),
      group_up_pct: parseDecimal(form.group_up_pct),
      group_down_pct: parseDecimal(form.group_down_pct)
    }

    const { company } = await props.settingsApi.updateCompany(payload)
    fillForm(company)
    session.setCompany(company)
    toast.success('Empresa atualizada.')
  } catch (err) {
    saveError.value = apiErrorMessage(err, 'Não foi possível salvar agora. Tente de novo.')
  } finally {
    saving.value = false
  }
}

</script>

<template>
  <div class="space-y-6">
    <SettingsSkeleton v-if="loading" :rows="1" />

    <div v-else-if="loadError" class="card p-6 text-center" role="alert">
      <p class="text-[15px] text-danger">{{ loadError }}</p>
      <button type="button" class="btn-link mt-3" @click="load">Tentar de novo</button>
    </div>

    <form v-else class="card space-y-8 p-6" @submit.prevent="submit">
      <div class="space-y-4">
        <div>
          <h3 class="section-title">Dados da empresa</h3>
          <p class="page-subtitle text-[13px]">Nome exibido no painel e nos convites de equipe.</p>
        </div>
        <div class="space-y-1.5">
          <label for="empresa-nome" class="field-label">Nome</label>
          <input id="empresa-nome" v-model="form.name" type="text" required class="input" />
        </div>
      </div>

      <!-- Custo e estoque (14/12/2026): por conta de marketplace — do ERP ou controlados no Lunna (sem ERP: CPF, faturador do ML) -->
      <div class="space-y-3 border-t border-line pt-6" data-test="empresa-custo-estoque">
        <div>
          <h3 class="section-title">Custo e estoque dos produtos</h3>
          <p class="page-subtitle text-[13px]">Para cada conta: de onde o Lunna tira o custo (lucro, margens, promoções e financeiro) e o estoque. Salva na hora.</p>
        </div>
        <div v-for="acc in session.mlAccounts" :key="acc.id" class="space-y-2 rounded-card border border-line p-3" :data-test="`custo-origem-conta-${acc.id}`">
          <p class="text-[13px] font-semibold text-ink">{{ acc.nickname }}</p>
          <div class="grid gap-2 md:grid-cols-2" role="radiogroup" :aria-label="`Origem do custo e do estoque de ${acc.nickname}`">
            <label class="flex cursor-pointer gap-2 rounded-card border p-3" :class="(acc.cost_source ?? 'erp') === 'erp' ? 'border-primary bg-primary-soft' : 'border-line'">
              <input type="radio" :name="`custo-${acc.id}`" value="erp" :checked="(acc.cost_source ?? 'erp') === 'erp'" :disabled="!session.isAdmin || savingSource" class="mt-1" data-test="custo-origem-erp" @change="setCostSource(acc.id, 'erp')" />
              <span><span class="block text-[13px] font-semibold text-ink">Vêm do ERP</span><span class="text-[12px] text-ink-3">Custo PEPS e estoque sincronizados do ERP conectado, a cada 3 minutos. As entradas e saídas são lançadas no ERP.</span></span>
            </label>
            <label class="flex cursor-pointer gap-2 rounded-card border p-3" :class="acc.cost_source === 'lunna' ? 'border-primary bg-primary-soft' : 'border-line'">
              <input type="radio" :name="`custo-${acc.id}`" value="lunna" :checked="acc.cost_source === 'lunna'" :disabled="!session.isAdmin || savingSource" class="mt-1" data-test="custo-origem-lunna" @change="setCostSource(acc.id, 'lunna')" />
              <span><span class="block text-[13px] font-semibold text-ink">Controlados no Lunna</span><span class="text-[12px] text-ink-3">Para quem não usa ERP (vende com CPF ou usa o faturador do Mercado Livre). "Lançar estoque" em cada produto; custo por PEPS; cada venda paga baixa o estoque e a cancelada estorna.</span></span>
            </label>
          </div>
        </div>
        <p v-if="!session.mlAccounts.length" class="text-[12px] text-ink-3">Conecte uma conta de marketplace para escolher.</p>
      </div>

      <div class="space-y-4 border-t border-line pt-6">
        <div>
          <h3 class="section-title">Impostos e margem</h3>
          <p class="page-subtitle text-[13px]">Usados no cálculo de lucro e nos alertas de margem baixa.</p>
        </div>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div class="space-y-1.5">
            <label for="tax-pct" class="field-label">Imposto</label>
            <div class="relative">
              <input id="tax-pct" v-model="form.tax_pct" type="text" inputmode="decimal" class="input pr-8" />
              <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
            </div>
            <p class="text-[13px] text-ink-3">Percentual de imposto descontado do preço de venda no cálculo de lucro.</p>
          </div>
          <div class="space-y-1.5">
            <label for="fixed-expenses-pct" class="field-label">Despesas Operacionais (padrão)</label>
            <div class="relative">
              <input id="fixed-expenses-pct" v-model="form.fixed_expenses_pct" type="text" inputmode="decimal" class="input pr-8" data-test="desp-oper-padrao" />
              <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
            </div>
            <p class="text-[13px] text-ink-3">
              Percentual do preço de venda descontado como despesa operacional. Vale para o mês corrente, para os meses sem despesas lançadas e para Anúncios, Curva ABC e Promoções.
              Mês fechado com despesas lançadas em <NuxtLink to="/financeiro/despesas-operacionais" class="btn-link">Financeiro › Despesas › Incluir Despesas</NuxtLink> usa o percentual real daquele mês.
            </p>
          </div>
          <div class="space-y-1.5">
            <label for="min-margin-pct" class="field-label">Margem mínima</label>
            <div class="relative">
              <input id="min-margin-pct" v-model="form.min_margin_pct" type="text" inputmode="decimal" class="input pr-8" />
              <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
            </div>
            <p class="text-[13px] text-ink-3">Anúncios abaixo desta margem aparecem como alerta no painel. Também é o piso das promoções.</p>
          </div>
          <div class="space-y-1.5">
            <label for="max-margin-pct" class="field-label">Margem máxima nas promoções (opcional)</label>
            <div class="relative">
              <input id="max-margin-pct" v-model="form.max_margin_pct" type="text" inputmode="decimal" class="input pr-8" placeholder="Sem teto" />
              <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
            </div>
            <p class="text-[13px] text-ink-3">Acima dela, a seção Promoções aplica um desconto maior para o preço não subir demais. Vale para os anúncios sem margem própria.</p>
          </div>
        </div>
      </div>

      <div class="space-y-4 border-t border-line pt-6">
        <div>
          <h3 class="section-title">Curva ABC</h3>
          <p class="page-subtitle text-[13px]">Cortes de receita acumulada que dividem os anúncios em A, B e C.</p>
        </div>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div class="space-y-1.5">
            <label for="abc-cut-a" class="field-label">Corte curva A</label>
            <div class="relative">
              <input id="abc-cut-a" v-model="form.abc_cut_a" type="text" inputmode="decimal" class="input pr-8" />
              <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
            </div>
            <p class="text-[13px] text-ink-3">Percentual acumulado de receita que define o fim da curva A.</p>
          </div>
          <div class="space-y-1.5">
            <label for="abc-cut-b" class="field-label">Corte curva B</label>
            <div class="relative">
              <input id="abc-cut-b" v-model="form.abc_cut_b" type="text" inputmode="decimal" class="input pr-8" />
              <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
            </div>
            <p class="text-[13px] text-ink-3">Percentual acumulado de receita que define o fim da curva B (o resto vira C).</p>
          </div>
        </div>
      </div>

      <div class="space-y-4 border-t border-line pt-6">
        <div>
          <h3 class="section-title">Grupos da curva A</h3>
          <p class="page-subtitle text-[13px]">Limites de crescimento de vendas que classificam os anúncios da curva A.</p>
        </div>
        <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div class="space-y-1.5">
            <label for="group-up-pct" class="field-label">Limite "Vendendo"</label>
            <div class="relative">
              <input id="group-up-pct" v-model="form.group_up_pct" type="text" inputmode="decimal" class="input pr-8" />
              <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
            </div>
            <p class="text-[13px] text-ink-3">Acima deste crescimento, o anúncio é classificado como "Vendendo".</p>
          </div>
          <div class="space-y-1.5">
            <label for="group-down-pct" class="field-label">Limite "Em queda"</label>
            <div class="relative">
              <input id="group-down-pct" v-model="form.group_down_pct" type="text" inputmode="decimal" class="input pr-8" />
              <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
            </div>
            <p class="text-[13px] text-ink-3">Abaixo deste crescimento, o anúncio é classificado como "Em queda".</p>
          </div>
        </div>
      </div>

      <p v-if="saveError" role="alert" class="text-[15px] text-danger">{{ saveError }}</p>

      <div class="flex justify-end border-t border-line pt-6">
        <button type="submit" data-test="salvar-empresa" :disabled="saving || !isDirty" class="btn-primary">
          {{ saving ? 'Salvando...' : 'Salvar' }}
        </button>
      </div>
    </form>

    <DeleteAccount v-if="!loading" :settings-api="settingsApi" />
  </div>
</template>
