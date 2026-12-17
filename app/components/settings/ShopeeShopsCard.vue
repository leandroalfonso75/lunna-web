<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { dateTimeShort, int } from '../../lib/format'
import { createShopeeClient, type ShopeeShop, type ShopeeShopsResponse } from '../../lib/shopeeClient'

/**
 * Configurações › Contas › Shopee (17/12/2026): conectar lojas da Shopee pelo mesmo desenho do Mercado Livre. "Conectar
 * Shopee" abre a autorização da Shopee; ela volta para cá com code + shop_id + state e o Lunna termina a conexão.
 */
const props = defineProps<{ isAdmin: boolean }>()
const { $api } = useNuxtApp()
const shopee = createShopeeClient($api)
const route = useRoute()
const toast = useToast()

const data = ref<ShopeeShopsResponse | null>(null)
const loadError = ref('')
const banner = ref<{ kind: 'success' | 'error'; text: string } | null>(null)

async function load() {
  try { data.value = await shopee.list() } catch { loadError.value = 'Não foi possível carregar as lojas da Shopee.' }
}

onMounted(async () => {
  const { shopee_code: code, shop_id: shopId, state, shopee: flag } = route.query
  if (typeof flag === 'string') {
    banner.value = { kind: 'error', text: 'A Shopee não devolveu a autorização. Tente conectar de novo.' }
    strip()
  } else if (typeof code === 'string' && typeof shopId === 'string' && typeof state === 'string') {
    strip()
    try {
      const { shop } = await shopee.connect(code, shopId, state)
      banner.value = { kind: 'success', text: `Loja ${shop.name} conectada. Os anúncios estão sendo lidos da Shopee.` }
    } catch (err) {
      banner.value = { kind: 'error', text: apiErrorMessage(err, 'Não foi possível concluir a conexão com a Shopee.') }
    }
  }
  await load()
})

function strip() {
  const { shopee_code: _c, shop_id: _s, state: _st, shopee: _f, ...rest } = route.query
  navigateTo({ path: '/configuracoes', query: rest }, { replace: true })
}

const connecting = ref(false)
async function connect() {
  connecting.value = true
  try {
    window.location.href = (await shopee.authorize()).url
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível iniciar a conexão com a Shopee.'))
    connecting.value = false
  }
}

const syncing = ref<string | null>(null)
async function sync(s: ShopeeShop) {
  syncing.value = s.id
  try { await shopee.sync(s.id); toast.success('Leitura dos anúncios iniciada.') } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível sincronizar agora.')) } finally { syncing.value = null }
}

const confirming = ref<string | null>(null)
async function remove(s: ShopeeShop) {
  try { await shopee.remove(s.id); toast.success('Loja desconectada.'); confirming.value = null; await load() } catch (err) { toast.error(apiErrorMessage(err, 'Não foi possível desconectar agora.')) }
}
</script>

<template>
  <section class="space-y-3" data-test="shopee-lojas">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h2 class="flex items-center gap-2 text-[18px] font-bold text-ink"><span class="rounded-md bg-[#ee4d2d] px-1.5 py-0.5 text-[12px] font-bold text-white">Shopee</span> Lojas da Shopee</h2>
      <button v-if="isAdmin && data?.configured" type="button" class="btn-primary" :disabled="connecting" data-test="conectar-shopee" @click="connect">
        {{ connecting ? 'Abrindo a Shopee…' : data.shops.length ? 'Conectar outra loja' : 'Conectar Shopee' }}
      </button>
    </div>
    <p v-if="banner" class="rounded-card border px-3 py-2 text-[14px]" :class="banner.kind === 'success' ? 'border-success bg-success-soft text-ink' : 'border-danger bg-danger-soft text-danger'" role="status" data-test="shopee-aviso">{{ banner.text }}</p>
    <p v-if="loadError" class="text-[13px] text-danger">{{ loadError }}</p>
    <p v-else-if="data && !data.configured" class="rounded-card border border-line bg-surface-2 px-3 py-2 text-[14px] text-ink-2" data-test="shopee-nao-configurada">
      A conexão com a Shopee ainda não está disponível: o app do Lunna na Shopee Open Platform está sendo cadastrado.
    </p>
    <p v-else-if="data && !data.shops.length" class="text-[14px] text-ink-2">Nenhuma loja da Shopee conectada ainda.</p>

    <ul v-if="data?.shops.length" class="space-y-3">
      <li v-for="s in data.shops" :key="s.id" class="card space-y-2 p-4" data-test="shopee-loja">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <p class="text-[16px] font-semibold text-ink">{{ s.name }} <span class="text-[13px] font-normal text-ink-3">· loja {{ s.shop_id }}<template v-if="s.env === 'sandbox'"> · teste</template></span></p>
          <span :class="s.status === 'active' ? 'pill-success' : 'pill-danger'">{{ s.status === 'active' ? 'Conectada' : 'Reconectar' }}</span>
        </div>
        <p class="text-[13px] text-ink-2">{{ int(s.items) }} anúncios lidos<template v-if="s.items_synced_at"> · última leitura {{ dateTimeShort(s.items_synced_at) }}</template></p>
        <p v-if="s.last_error" class="text-[12px] text-danger">{{ s.last_error }}</p>
        <div v-if="isAdmin" class="flex flex-wrap items-center gap-3 border-t border-line pt-2">
          <NuxtLink :to="`/shopee/anuncios?loja=${s.id}`" class="btn-secondary">Ver anúncios</NuxtLink>
          <button type="button" class="btn-secondary" :disabled="syncing === s.id" @click="sync(s)">{{ syncing === s.id ? 'Lendo…' : 'Ler anúncios agora' }}</button>
          <button v-if="s.status !== 'active'" type="button" class="btn-secondary" @click="connect">Reconectar</button>
          <template v-if="confirming !== s.id">
            <button type="button" class="ml-auto text-[13px] font-semibold text-danger hover:underline" @click="confirming = s.id">Desconectar</button>
          </template>
          <template v-else>
            <span class="ml-auto text-[14px] text-ink">Desconectar {{ s.name }}? Apaga os dados dela no Lunna (nada muda na Shopee).</span>
            <button type="button" class="text-[13px] font-semibold text-ink-2" @click="confirming = null">Cancelar</button>
            <button type="button" class="btn-danger-solid" @click="remove(s)">Sim, desconectar</button>
          </template>
        </div>
      </li>
    </ul>
  </section>
</template>
