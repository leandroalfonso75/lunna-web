<script setup lang="ts">
import { computed } from 'vue'
import { brl } from '../../lib/format'
import LogisticBadge from '../ui/LogisticBadge.vue'

/**
 * Selos do "Montar envio Full" (27/12/2026, pedido do dono): ao lado do título, o ícone do Full se o anúncio está ou já
 * esteve no Full, ou "Sem envio Full" em vermelho se nunca esteve; e, para catálogo, se está ganhando ou perdendo (com o
 * preço para ganhar). Os dados vêm da API (`full_status`, `catalog`). Abaixo do selo de catálogo, o botão "Ver catálogo"
 * (29/12/2026) abre em nova aba a página do produto no Mercado Livre, onde o anúncio vencedor aparece em destaque.
 */
export interface CatalogInfo { item_id: string; status: 'ganhando' | 'perdendo' | 'fora'; price: number | null; price_to_win: number | null; winner_price: number | null; product_id?: string | null; url?: string | null }
const props = defineProps<{ fullStatus?: 'full' | 'ja_esteve' | 'nunca' | null; catalog?: CatalogInfo | null }>()

const fullTitle = computed(() => (props.fullStatus === 'full' ? 'No Full hoje' : 'Já teve envio, hoje fora do Full'))
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-1.5">
    <span v-if="fullStatus === 'full' || fullStatus === 'ja_esteve'" :title="fullTitle" class="inline-flex items-center gap-1" data-test="selo-full">
      <LogisticBadge type="fulfillment" />
      <span v-if="fullStatus === 'ja_esteve'" class="text-[10px] text-ink-3">fora hoje</span>
    </span>
    <span v-else-if="fullStatus === 'nunca'" class="whitespace-nowrap text-[11px] font-semibold text-danger" data-test="selo-sem-full">Sem envio Full</span>
    <span v-if="catalog" class="inline-flex flex-col items-start gap-0.5">
      <span v-if="catalog.status === 'ganhando'" class="whitespace-nowrap rounded-full bg-success-soft px-2 py-0.5 text-[10px] font-semibold text-success" data-test="selo-catalogo">Ganhando catálogo</span>
      <span v-else-if="catalog.status === 'perdendo'" class="whitespace-nowrap rounded-full bg-danger-soft px-2 py-0.5 text-[10px] font-semibold text-danger" data-test="selo-catalogo"
            :title="`Seu preço ${brl(catalog.price ?? 0)} · vencedor ${catalog.winner_price ? brl(catalog.winner_price) : '—'}. Sem ganhar o catálogo, a sugestão usa o ritmo de vendas dos últimos 7 dias.`">
        Perdendo catálogo<template v-if="catalog.price_to_win"> · preço para ganhar {{ brl(catalog.price_to_win) }}</template>
    </span>
    <span v-else-if="catalog.status === 'fora'" class="whitespace-nowrap rounded-full bg-surface-2 px-2 py-0.5 text-[10px] font-semibold text-ink-3" data-test="selo-catalogo">Catálogo: fora da disputa</span>
    <a v-if="catalog.url" :href="catalog.url" target="_blank" rel="noopener noreferrer"
       class="whitespace-nowrap rounded-md border border-line px-2 py-0.5 text-[10px] font-semibold text-primary hover:border-primary"
       title="Abre no Mercado Livre a página do produto de catálogo, com o anúncio vencedor em destaque" data-test="ver-catalogo">Ver catálogo ↗</a>
    </span>
  </span>
</template>
