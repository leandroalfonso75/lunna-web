<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useAccountSettings } from '../../composables/useAccountSettings'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { useSessionStore } from '../../stores/session'
import AccountSettingsBar from './AccountSettingsBar.vue'

/**
 * Impostos e margens por conta de canal de venda (15/12/2026, pedido do dono): cada conta tem o seu imposto (lucro de
 * Vendas, Anúncios, Curva ABC e Financeiro) e as suas margens mínima e máxima (alertas e Promoções).
 */
const session = useSessionStore()
const toast = useToast()
const cfg = useAccountSettings()
const form = reactive({ tax_pct: '', fixed_expenses_pct: '', min_margin_pct: '', max_margin_pct: '' })
/** Despesas operacionais por conta, com a opção de valer para todas (15/12/2026) */
const fixedAll = ref(false)
const snapshot = ref('')
const saving = ref(false)
const error = ref('')

const text = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v).replace('.', ','))
function fill() {
  const s = cfg.settings.value
  form.tax_pct = text(s.tax_pct)
  form.fixed_expenses_pct = text(s.fixed_expenses_pct)
  form.min_margin_pct = text(s.min_margin_pct)
  form.max_margin_pct = text(s.max_margin_pct)
  snapshot.value = JSON.stringify(form)
}
watch(() => [cfg.accountId.value, cfg.account.value?.settings], fill, { immediate: true, deep: true })
const dirty = computed(() => JSON.stringify(form) !== snapshot.value || fixedAll.value)
const num = (v: string) => Number(v.replace(',', '.'))

async function save() {
  error.value = ''
  saving.value = true
  try {
    const fixed = num(form.fixed_expenses_pct)
    await cfg.save({ tax_pct: num(form.tax_pct), fixed_expenses_pct: fixed, min_margin_pct: num(form.min_margin_pct), max_margin_pct: form.max_margin_pct.trim() ? num(form.max_margin_pct) : null })
    // "Aplicar em todas as contas": a mesma despesa operacional nas outras contas
    if (fixedAll.value) await Promise.all(session.mlAccounts.filter((a) => a.id !== cfg.accountId.value).map((a) => cfg.saveFor(a.id, { fixed_expenses_pct: fixed })))
    fill()
    toast.success(fixedAll.value ? `Salvo. Despesas operacionais de ${String(fixed).replace('.', ',')}% em todas as contas.` : `Impostos, margens e despesas de ${cfg.account.value?.nickname} salvos.`)
    fixedAll.value = false
  } catch (err) {
    error.value = apiErrorMessage(err, 'Não foi possível salvar agora. Tente de novo.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <form class="card space-y-4 p-6" data-test="empresa-impostos-margens" @submit.prevent="save">
    <div>
      <h3 class="section-title">Impostos, despesas e margens por conta</h3>
      <p class="page-subtitle text-[13px]">Usados no cálculo de lucro (Vendas, Anúncios, Curva ABC e Financeiro), nos alertas de margem baixa e nas Promoções da conta.</p>
    </div>
    <AccountSettingsBar what="O imposto, as despesas operacionais e as margens" />
    <p v-if="!session.mlAccounts.length" class="text-[13px] text-ink-3">Conecte uma conta de canal de venda para configurar.</p>
    <fieldset v-else class="grid grid-cols-1 gap-4 sm:grid-cols-2" :disabled="!session.isAdmin || saving">
      <div class="space-y-1.5">
        <label for="conta-imposto" class="field-label">Imposto</label>
        <div class="relative">
          <input id="conta-imposto" v-model="form.tax_pct" type="text" inputmode="decimal" class="input pr-8" data-test="conta-imposto" />
          <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
        </div>
        <p class="text-[13px] text-ink-3">Percentual descontado do preço de venda no lucro.</p>
      </div>
      <div class="space-y-1.5">
        <label for="conta-despesas" class="field-label">Despesas operacionais (padrão)</label>
        <div class="relative">
          <input id="conta-despesas" v-model="form.fixed_expenses_pct" type="text" inputmode="decimal" class="input pr-8" data-test="conta-despesas" />
          <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
        </div>
        <label v-if="session.mlAccounts.length > 1" class="flex items-center gap-2 text-[13px] text-ink-2">
          <input v-model="fixedAll" type="checkbox" data-test="conta-despesas-todas" /> Aplicar em todas as contas
        </label>
        <p class="text-[13px] text-ink-3">
          Percentual do preço descontado como despesa operacional. Mês fechado com despesas lançadas em
          <NuxtLink to="/financeiro/despesas-operacionais" class="btn-link">Financeiro › Despesas</NuxtLink> usa o percentual real do mês.
        </p>
      </div>
      <div class="space-y-1.5">
        <label for="conta-margem-min" class="field-label">Margem mínima</label>
        <div class="relative">
          <input id="conta-margem-min" v-model="form.min_margin_pct" type="text" inputmode="decimal" class="input pr-8" data-test="conta-margem-min" />
          <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
        </div>
        <p class="text-[13px] text-ink-3">Abaixo dela, alerta no painel. Também é o piso das promoções.</p>
      </div>
      <div class="space-y-1.5">
        <label for="conta-margem-max" class="field-label">Margem máxima nas promoções</label>
        <div class="relative">
          <input id="conta-margem-max" v-model="form.max_margin_pct" type="text" inputmode="decimal" class="input pr-8" placeholder="Sem teto" data-test="conta-margem-max" />
          <span class="pointer-events-none absolute inset-y-0 right-3 flex items-center text-[13px] text-ink-3">%</span>
        </div>
        <p class="text-[13px] text-ink-3">Opcional. Acima dela, Promoções dá um desconto maior.</p>
      </div>
    </fieldset>
    <p v-if="error" role="alert" class="text-[14px] text-danger">{{ error }}</p>
    <div v-if="session.mlAccounts.length && session.isAdmin" class="flex justify-end">
      <button type="submit" class="btn-primary" :disabled="saving || !dirty" data-test="salvar-impostos-margens">{{ saving ? 'Salvando...' : 'Salvar' }}</button>
    </div>
  </form>
</template>
