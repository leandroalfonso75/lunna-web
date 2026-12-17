<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { createShopeeClient, type AdminShopee } from '../../lib/shopeeClient'

/**
 * Painel do Lunna › Shopee (17/12/2026): o app do Lunna na Shopee Open Platform (Partner ID, Partner Key e ambiente).
 * A key é gravada criptografada e nunca volta para a tela (só os 4 últimos caracteres).
 */
const { $api } = useNuxtApp()
const shopee = createShopeeClient($api)
const toast = useToast()

const data = ref<AdminShopee['shopee'] | null>(null)
const partnerId = ref('')
const keyInput = ref('')
const env = ref<'sandbox' | 'live'>('sandbox')
const saving = ref(false)
const error = ref('')

function fill(d: AdminShopee) {
  data.value = d.shopee
  partnerId.value = d.shopee.partner_id ?? ''
  env.value = d.shopee.env
  keyInput.value = ''
}
onMounted(async () => { try { fill(await shopee.adminGet()) } catch (err) { error.value = apiErrorMessage(err, 'Não foi possível carregar.') } })

async function save(removeKey = false) {
  saving.value = true
  error.value = ''
  try {
    fill(await shopee.adminSave({ shopee_partner_id: partnerId.value, shopee_env: env.value, ...(removeKey ? { remove_shopee_partner_key: true } : keyInput.value ? { shopee_partner_key: keyInput.value } : {}) }))
    toast.success('Dados da Shopee salvos.')
  } catch (err) {
    error.value = apiErrorMessage(err, 'Não foi possível salvar.')
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <section class="card max-w-2xl space-y-4 p-5" data-test="admin-shopee">
    <div>
      <h2 class="text-[18px] font-bold text-ink">App do Lunna na Shopee</h2>
      <p class="text-[14px] text-ink-2">Dados do app criado na Shopee Open Platform. Valem para todos os clientes: cada um só autoriza a própria loja.</p>
    </div>
    <p v-if="data" class="text-[13px]" :class="data.configured ? 'text-success' : 'text-warning'">
      {{ data.configured ? `Configurado (${data.env === 'live' ? 'produção' : 'teste'}) · ${data.shops} ${data.shops === 1 ? 'loja conectada' : 'lojas conectadas'}` : 'Ainda não configurado.' }}
    </p>
    <label class="block"><span class="text-[14px] font-semibold text-ink">Partner ID</span>
      <input v-model="partnerId" type="text" inputmode="numeric" class="input mt-1 w-full" autocomplete="off" data-test="shopee-partner-id" /></label>
    <label class="block"><span class="text-[14px] font-semibold text-ink">Partner Key</span>
      <input v-model="keyInput" type="password" class="input mt-1 w-full" autocomplete="new-password" :placeholder="data?.key_hint ? `cadastrada (${data.key_hint}) — preencha só para trocar` : 'cole a Partner Key'" data-test="shopee-partner-key" /></label>
    <fieldset>
      <legend class="text-[14px] font-semibold text-ink">Ambiente</legend>
      <label class="mr-4 inline-flex items-center gap-2 text-[14px]"><input v-model="env" type="radio" value="sandbox" /> Teste (sandbox)</label>
      <label class="inline-flex items-center gap-2 text-[14px]"><input v-model="env" type="radio" value="live" /> Produção (live)</label>
    </fieldset>
    <p v-if="data" class="text-[13px] text-ink-2">Endereço de retorno para cadastrar no app: <code class="break-all rounded bg-surface-2 px-1">{{ data.redirect_url }}</code></p>
    <p v-if="error" class="text-[13px] text-danger" role="alert">{{ error }}</p>
    <div class="flex flex-wrap gap-2">
      <button type="button" class="btn-primary" :disabled="saving" data-test="shopee-salvar" @click="save()">{{ saving ? 'Salvando…' : 'Salvar' }}</button>
      <button v-if="data?.key_hint" type="button" class="btn-secondary" :disabled="saving" @click="save(true)">Remover a Partner Key</button>
    </div>
  </section>
</template>
