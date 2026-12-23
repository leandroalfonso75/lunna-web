<script setup lang="ts">
import { ArrowPathIcon, EyeIcon, EyeSlashIcon } from '@heroicons/vue/24/outline'
import { onMounted, ref } from 'vue'
import AuthSplitLayout from '../components/auth/AuthSplitLayout.vue'
import { apiErrorMessage } from '../lib/apiErrors'
import { PASSWORD_HINT, passwordProblems } from '../lib/permissions'
import { brl, formatDocument, formatPhone } from '../lib/subscription'
import type { Plan } from '../types/api'

definePageMeta({ layout: false })

const auth = useAuth()
const { $api } = useNuxtApp()

// Plano (preços e dias de teste) vem da API; sem preço definido o cadastro fica fechado.
const plan = ref<Plan | null>(null)
const planError = ref(false)
onMounted(async () => {
  try {
    plan.value = (await ($api as (p: string) => Promise<{ plan: Plan }>)('/auth/plan')).plan
  } catch {
    planError.value = true
  }
})

const cycle = ref<'monthly' | 'annual'>('annual')
const document = ref('')
const phone = ref('')
/** Aceite obrigatório do contrato e da privacidade (23/12/2026): sem ele, o botão fica bloqueado. */
const acceptTerms = ref(false)

const companyName = ref('')
const name = ref('')
const email = ref('')
const password = ref('')
const passwordConfirmation = ref('')
const pasteBlocked = ref('')

/** Colar e arrastar texto ficam proibidos nos campos de senha: a pessoa digita as duas vezes. */
function blockPaste(event: Event) {
  event.preventDefault()
  pasteBlocked.value = 'Por segurança, digite a senha: colar não é permitido nos campos de senha.'
}
const showPassword = ref(false)
const loading = ref(false)
const errorMessage = ref('')

const criarConta = async () => {
  errorMessage.value = ''
  const problems = passwordProblems(password.value)
  if (problems.length) {
    errorMessage.value = `A senha não atende à regra. Falta: ${problems.join(', ')}.`
    return
  }
  if (password.value !== passwordConfirmation.value) {
    errorMessage.value = 'As senhas não são iguais. Digite a mesma senha nos dois campos.'
    return
  }
  loading.value = true
  try {
    await auth.signup({
      companyName: companyName.value,
      name: name.value,
      email: email.value,
      password: password.value,
      passwordConfirmation: passwordConfirmation.value,
      document: document.value,
      phone: phone.value,
      cycle: cycle.value,
      acceptTerms: acceptTerms.value
    })
  } catch (error) {
    errorMessage.value = apiErrorMessage(error, 'Não foi possível criar sua conta. Confira os dados e tente de novo.')
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <AuthSplitLayout>
    <form class="card space-y-5 p-8" @submit.prevent="criarConta">
      <div>
        <h1 class="text-[24px] font-bold text-ink">Criar sua conta</h1>
        <p class="mt-1 text-[15px] text-ink-2">Comece a acompanhar seus anúncios do Mercado Livre em minutos.</p>
      </div>

      <div v-if="plan && !plan.available" role="status" data-test="cadastro-fechado" class="rounded-card bg-warning-soft px-3 py-2 text-[14px] text-warning">
        O cadastro de novas contas ainda não está aberto. Volte em breve.
      </div>
      <p v-if="planError" role="alert" class="text-[14px] text-danger">Não foi possível carregar os planos agora. Recarregue a página.</p>

      <fieldset v-if="plan?.available" class="space-y-2" data-test="escolha-plano">
        <legend class="field-label">Plano {{ plan.name }}: tudo liberado, sem limites</legend>
        <div class="grid gap-3 sm:grid-cols-2">
          <label
            v-for="option in (['monthly', 'annual'] as const)"
            :key="option"
            :data-test="`ciclo-${option}`"
            class="cursor-pointer rounded-card border p-3"
            :class="cycle === option ? 'border-primary bg-primary-soft' : 'border-line'"
          >
            <input v-model="cycle" type="radio" name="cycle" :value="option" class="sr-only" />
            <span class="block text-[14px] font-semibold text-ink">{{ option === 'annual' ? 'Anual' : 'Mensal' }}</span>
            <span class="block text-[18px] font-bold text-ink">
              {{ brl(option === 'annual' ? plan.annual_price : plan.monthly_price) }}
              <span class="text-[13px] font-normal text-ink-3">{{ option === 'annual' ? '/ano' : '/mês' }}</span>
            </span>
            <span v-if="option === 'annual' && plan.annual_savings" class="block text-[13px] text-success">
              Economize {{ brl(plan.annual_savings) }} por ano
            </span>
          </label>
        </div>
        <p class="text-[13px] text-ink-3">
          {{ plan.trial_days }} dias grátis para testar. Pagamento só com cartão de crédito: você cadastra o cartão durante o
          teste e a primeira cobrança acontece no fim dele. Pode cancelar quando quiser.
        </p>
      </fieldset>

      <p class="rounded-card bg-info-soft px-3 py-2 text-[13px] text-info">
        Você será o usuário principal (administrador da conta) e poderá cadastrar sua equipe e as permissões de cada um em
        Configurações › Usuários.
      </p>

      <div class="space-y-1.5">
        <label for="company-name" class="field-label">Nome da empresa</label>
        <input id="company-name" v-model="companyName" type="text" autocomplete="organization" required class="input-lg" />
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <div class="space-y-1.5">
          <label for="document" class="field-label">CPF ou CNPJ</label>
          <input
            id="document"
            :value="document"
            type="text"
            inputmode="numeric"
            required
            class="input-lg"
            @input="document = formatDocument(($event.target as HTMLInputElement).value)"
          />
        </div>
        <div class="space-y-1.5">
          <label for="phone" class="field-label">Telefone (com DDD)</label>
          <input
            id="phone"
            :value="phone"
            type="tel"
            autocomplete="tel"
            required
            class="input-lg"
            @input="phone = formatPhone(($event.target as HTMLInputElement).value)"
          />
        </div>
      </div>

      <div class="space-y-1.5">
        <label for="name" class="field-label">Seu nome</label>
        <input id="name" v-model="name" type="text" autocomplete="name" required class="input-lg" />
      </div>

      <div class="space-y-1.5">
        <label for="email" class="field-label">E-mail</label>
        <input id="email" v-model="email" type="email" autocomplete="email" required class="input-lg" />
      </div>

      <div class="space-y-1.5">
        <label for="password" class="field-label">Senha</label>
        <div class="relative">
          <input
            id="password"
            v-model="password"
            :type="showPassword ? 'text' : 'password'"
            autocomplete="new-password"
            required
            minlength="8"
            aria-describedby="password-hint"
            class="input-lg pr-11"
            @paste="blockPaste"
            @drop="blockPaste"
          />
          <button
            type="button"
            data-test="alternar-senha"
            class="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-3 hover:text-ink"
            :aria-pressed="showPassword"
            :aria-label="showPassword ? 'Ocultar senha' : 'Mostrar senha'"
            @click="showPassword = !showPassword"
          >
            <component :is="showPassword ? EyeSlashIcon : EyeIcon" class="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
        <p id="password-hint" class="text-[13px] text-ink-3">{{ PASSWORD_HINT }}</p>
      </div>

      <div class="space-y-1.5">
        <label for="password-confirmation" class="field-label">Confirmar senha</label>
        <input
          id="password-confirmation"
          v-model="passwordConfirmation"
          :type="showPassword ? 'text' : 'password'"
          autocomplete="new-password"
          required
          class="input-lg"
          :aria-invalid="passwordConfirmation.length > 0 && passwordConfirmation !== password"
          @paste="blockPaste"
          @drop="blockPaste"
        />
        <p v-if="passwordConfirmation && passwordConfirmation !== password" data-test="senhas-diferentes" class="text-[13px] text-danger">
          As senhas não são iguais.
        </p>
        <p v-else-if="passwordConfirmation && passwordConfirmation === password" class="text-[13px] text-success">As senhas conferem.</p>
        <p v-if="pasteBlocked" data-test="colar-bloqueado" class="text-[13px] text-warning">{{ pasteBlocked }}</p>
      </div>

      <p v-if="errorMessage" role="alert" class="text-[15px] text-danger">{{ errorMessage }}</p>

      <label class="flex items-start gap-2.5 text-[14px] leading-relaxed text-ink-2" data-test="signup-aceite">
        <input v-model="acceptTerms" type="checkbox" required class="mt-1 h-4 w-4 shrink-0" />
        <span>Li e aceito o <NuxtLink to="/termos" target="_blank" class="btn-link">Contrato de assinatura</NuxtLink> e a <NuxtLink to="/privacidade" target="_blank" class="btn-link">Política de Privacidade</NuxtLink>.</span>
      </label>

      <button type="submit" :disabled="loading || !plan?.available || !acceptTerms" data-test="signup-submit" class="btn-primary h-11 w-full text-[15px]">
        <ArrowPathIcon v-if="loading" class="h-4 w-4 animate-spin" aria-hidden="true" />
        {{ loading ? 'Criando...' : plan?.available ? `Começar ${plan.trial_days} dias grátis` : 'Criar conta' }}
      </button>

      <p class="text-center text-[15px] text-ink-2">
        Já tem conta?
        <NuxtLink to="/login" class="btn-link">Entrar</NuxtLink>
      </p>
    </form>
  </AuthSplitLayout>
</template>
