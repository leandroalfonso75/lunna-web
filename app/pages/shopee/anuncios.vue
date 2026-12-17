<script setup lang="ts">
import { MagnifyingGlassIcon } from '@heroicons/vue/24/outline'
import { computed, onMounted, ref, watch, watchEffect } from 'vue'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl, dateTimeShort, int } from '../../lib/format'
import { createShopeeClient, type ShopeeItemsResponse, type ShopeeShop } from '../../lib/shopeeClient'
import { usePageHeader } from '../../composables/usePageHeader'

/**
 * `/shopee/anuncios?loja=<id>` — anúncios da loja Shopee lidos pelo Lunna (17/12/2026, primeira etapa da Shopee).
 * Só leitura: nome, SKU, situação, preço, preço original e estoque. Vendas e Calculadora vêm nas próximas etapas.
 */
const { $api } = useNuxtApp()
const shopee = createShopeeClient($api)
const route = useRoute()

const shops = ref<ShopeeShop[]>([])
const shopId = ref<string>('')
const data = ref<ShopeeItemsResponse | null>(null)
const q = ref('')
const page = ref(1)
const loading = ref(false)
const error = ref('')

const header = usePageHeader()
const shop = computed(() => shops.value.find((s) => s.id === shopId.value) ?? null)
watchEffect(() => {
  header.state.title = 'Anúncios Shopee'
  header.state.subtitle = shop.value ? `Shopee · ${shop.value.name}` : 'Shopee'
  header.state.sync = null
  header.state.generatedAt = null
  header.state.onRefresh = null
})

async function load() {
  if (!shopId.value) return
  loading.value = true
  error.value = ''
  try { data.value = await shopee.items(shopId.value, q.value.trim(), page.value) } catch (err) { error.value = apiErrorMessage(err, 'Não foi possível carregar os anúncios.') } finally { loading.value = false }
}
onMounted(async () => {
  try {
    shops.value = (await shopee.list()).shops
    shopId.value = typeof route.query.loja === 'string' ? route.query.loja : shops.value[0]?.id ?? ''
    await load()
  } catch (err) { error.value = apiErrorMessage(err, 'Não foi possível carregar as lojas da Shopee.') }
})
let timer: ReturnType<typeof setTimeout> | undefined
watch(q, () => { clearTimeout(timer); timer = setTimeout(() => { page.value = 1; void load() }, 350) })
watch(shopId, () => { page.value = 1; void load() })
const pages = computed(() => (data.value ? Math.max(1, Math.ceil(data.value.total / data.value.per_page)) : 1))
const STATUS: Record<string, string> = { NORMAL: 'Ativo', UNLIST: 'Desativado', BANNED: 'Bloqueado', REVIEWING: 'Em análise', SELLER_DELETE: 'Excluído' }
</script>

<template>
  <div class="space-y-4" data-test="shopee-anuncios">
    <p v-if="!shops.length && !error" class="panel p-6 text-center text-[14px] text-ink-2">Nenhuma loja da Shopee conectada. Conecte em Configurações › Contas.</p>
    <div v-else class="flex flex-wrap items-center gap-3">
      <select v-if="shops.length > 1" v-model="shopId" class="input h-10" aria-label="Loja Shopee">
        <option v-for="s in shops" :key="s.id" :value="s.id">{{ s.name }}</option>
      </select>
      <div class="relative min-w-[260px] flex-1 md:max-w-sm">
        <MagnifyingGlassIcon class="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" aria-hidden="true" />
        <input v-model="q" type="search" class="input h-10 w-full pl-9" placeholder="Buscar por nome, SKU ou código" aria-label="Buscar anúncios" />
      </div>
      <p v-if="shop" class="text-[13px] text-ink-3">{{ int(shop.items) }} anúncios<template v-if="shop.items_synced_at"> · lidos da Shopee em {{ dateTimeShort(shop.items_synced_at) }}</template></p>
    </div>
    <p v-if="error" class="text-[13px] text-danger" role="alert">{{ error }}</p>

    <div v-if="data" class="card overflow-x-auto">
      <table class="w-full min-w-[720px] text-[13px]">
        <thead><tr class="border-b border-line text-left text-ink-2"><th class="px-3 py-2 font-semibold">Anúncio</th><th class="px-3 py-2 font-semibold">Situação</th><th class="px-3 py-2 text-right font-semibold">Preço</th><th class="px-3 py-2 text-right font-semibold">Estoque</th></tr></thead>
        <tbody>
          <tr v-if="!data.items.length"><td colspan="4" class="px-3 py-8 text-center text-ink-3">{{ loading ? 'Carregando…' : 'Nenhum anúncio encontrado.' }}</td></tr>
          <tr v-for="i in data.items" :key="i.item_id" class="border-b border-line" data-test="shopee-anuncio">
            <td class="px-3 py-2"><div class="flex items-center gap-2">
              <img v-if="i.image_url" :src="i.image_url" alt="" class="h-10 w-10 shrink-0 rounded object-cover" loading="lazy" />
              <div class="min-w-0"><p class="line-clamp-2 font-medium text-ink">{{ i.name }}</p><p class="text-[12px] text-ink-3">{{ i.item_id }} · {{ i.sku ?? 'sem SKU' }}<template v-if="i.has_model"> · com variações</template></p></div>
            </div></td>
            <td class="px-3 py-2"><span :class="i.status === 'NORMAL' ? 'pill-success' : 'pill-neutral'">{{ STATUS[i.status] ?? i.status }}</span></td>
            <td class="px-3 py-2 text-right" data-numeric>{{ i.price !== null ? brl(i.price) : '—' }}<span v-if="i.original_price && i.price !== null && i.original_price > i.price" class="block text-[11px] text-ink-3 line-through">{{ brl(i.original_price) }}</span></td>
            <td class="px-3 py-2 text-right" data-numeric>{{ i.stock !== null ? int(i.stock) : '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="data.total > data.per_page" class="flex items-center justify-between border-t border-line px-3 py-2 text-[12px] text-ink-2">
        <span>{{ int(data.total) }} anúncios · página {{ page }} de {{ pages }}</span>
        <div class="flex gap-2"><button type="button" class="btn-link" :disabled="page <= 1" @click="page--; load()">Anterior</button><button type="button" class="btn-link" :disabled="page >= pages" @click="page++; load()">Próxima</button></div>
      </div>
    </div>
  </div>
</template>
