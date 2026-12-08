<script setup lang="ts">
import { reactive, ref } from 'vue'
import { formatDocument, formatPhone } from '../../lib/subscription'

/**
 * Dados do cartão de crédito para a assinatura. Vão direto à API, que repassa ao Asaas: o Lunna não guarda o número
 * nem o código de segurança (só bandeira e 4 últimos dígitos). Os campos usam os autocompletes de cartão do navegador.
 */
const props = defineProps<{ defaultDocument?: string | null; defaultPhone?: string | null; submitting: boolean; submitLabel: string }>()
const emit = defineEmits<{ submit: [data: Record<string, string>]; cancel: [] }>()

const form = reactive({
  holder_name: '',
  number: '',
  expiry: '',
  ccv: '',
  holder_document: props.defaultDocument ? formatDocument(props.defaultDocument) : '',
  postal_code: '',
  address_number: '',
  phone: props.defaultPhone ? formatPhone(props.defaultPhone) : ''
})
const error = ref('')

function formatCardNumber(value: string): string {
  return value.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ')
}

function formatExpiry(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 4)
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
}

function formatCep(value: string): string {
  const d = value.replace(/\D/g, '').slice(0, 8)
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d
}

function submit() {
  error.value = ''
  const [month, year] = form.expiry.split('/')
  const digits = form.number.replace(/\D/g, '')
  if (digits.length < 13) return (error.value = 'Confira o número do cartão.')
  if (!month || !year || Number(month) < 1 || Number(month) > 12) return (error.value = 'Validade no formato MM/AA.')
  if (form.ccv.replace(/\D/g, '').length < 3) return (error.value = 'Confira o código de segurança (CVV).')
  if (form.postal_code.replace(/\D/g, '').length !== 8) return (error.value = 'Confira o CEP do titular.')
  emit('submit', {
    holder_name: form.holder_name,
    number: digits,
    expiry_month: month,
    expiry_year: year,
    ccv: form.ccv,
    holder_document: form.holder_document,
    postal_code: form.postal_code,
    address_number: form.address_number,
    phone: form.phone
  })
}
</script>

<template>
  <form class="space-y-4" data-test="form-cartao" autocomplete="on" @submit.prevent="submit">
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="space-y-1 sm:col-span-2">
        <span class="field-label">Nome impresso no cartão</span>
        <input v-model="form.holder_name" required autocomplete="cc-name" class="input" data-test="cartao-nome" />
      </label>
      <label class="space-y-1 sm:col-span-2">
        <span class="field-label">Número do cartão</span>
        <input :value="form.number" required inputmode="numeric" autocomplete="cc-number" class="input" data-test="cartao-numero"
          @input="form.number = formatCardNumber(($event.target as HTMLInputElement).value)" />
      </label>
      <label class="space-y-1">
        <span class="field-label">Validade (MM/AA)</span>
        <input :value="form.expiry" required inputmode="numeric" autocomplete="cc-exp" placeholder="MM/AA" class="input" data-test="cartao-validade"
          @input="form.expiry = formatExpiry(($event.target as HTMLInputElement).value)" />
      </label>
      <label class="space-y-1">
        <span class="field-label">Código de segurança (CVV)</span>
        <input v-model="form.ccv" required inputmode="numeric" autocomplete="cc-csc" maxlength="4" class="input" data-test="cartao-cvv" />
      </label>
    </div>

    <p class="field-label pt-1">Dados do titular do cartão</p>
    <div class="grid gap-3 sm:grid-cols-2">
      <label class="space-y-1">
        <span class="text-[13px] text-ink-2">CPF ou CNPJ do titular</span>
        <input :value="form.holder_document" required inputmode="numeric" class="input" data-test="titular-documento"
          @input="form.holder_document = formatDocument(($event.target as HTMLInputElement).value)" />
      </label>
      <label class="space-y-1">
        <span class="text-[13px] text-ink-2">Telefone</span>
        <input :value="form.phone" required type="tel" class="input" data-test="titular-telefone"
          @input="form.phone = formatPhone(($event.target as HTMLInputElement).value)" />
      </label>
      <label class="space-y-1">
        <span class="text-[13px] text-ink-2">CEP do endereço da fatura</span>
        <input :value="form.postal_code" required inputmode="numeric" autocomplete="postal-code" class="input" data-test="titular-cep"
          @input="form.postal_code = formatCep(($event.target as HTMLInputElement).value)" />
      </label>
      <label class="space-y-1">
        <span class="text-[13px] text-ink-2">Número do endereço</span>
        <input v-model="form.address_number" required class="input" data-test="titular-numero" />
      </label>
    </div>

    <p class="text-[13px] text-ink-3">
      Os dados do cartão vão direto para o Asaas, nosso parceiro de pagamentos. O Lunna não guarda o número nem o código
      de segurança.
    </p>
    <p v-if="error" role="alert" class="text-[14px] text-danger">{{ error }}</p>

    <div class="flex flex-wrap justify-end gap-3">
      <button type="button" class="btn-secondary" @click="emit('cancel')">Cancelar</button>
      <button type="submit" class="btn-primary" data-test="salvar-cartao" :disabled="submitting">{{ submitting ? 'Enviando...' : submitLabel }}</button>
    </div>
  </form>
</template>
