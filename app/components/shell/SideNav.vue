<script setup lang="ts">
import { ChevronDownIcon, ChevronRightIcon, ListBulletIcon, PlusIcon } from '@heroicons/vue/24/outline'
import { computed, onMounted, ref, watch } from 'vue'
import { useAttention } from '../../composables/useAttention'
import { canOpenPath } from '../../lib/permissions'
import { useSessionStore } from '../../stores/session'
import type { MlAccount } from '../../types/api'
import { createShopeeClient, type ShopeeShop } from '../../lib/shopeeClient'
import { ACCOUNT_SECTIONS, CHANNELS, GENERAL_ITEMS, RADAR_ITEM, isActivePath, radarVisible, type NavItem } from './navigation'

/**
 * Menu por escopo (15/12/2026, pedido do dono): "Geral" (empresa toda) e um bloco por conta de canal de venda, com o selo
 * do canal, o apelido, o estado da conexão e o total que aguarda atendimento. Só a conta escolhida fica aberta com as
 * seções dela; tocar em outra conta troca a conta (as telas por conta passam a mostrar só ela). Grupos recolhíveis, com o
 * estado lembrado entre visitas. `compact`: menu recolhido (só ícones); `drawer`: gaveta do celular (itens mais altos).
 */
const props = withDefaults(defineProps<{ compact?: boolean; drawer?: boolean }>(), { compact: false, drawer: false })
const session = useSessionStore()
const route = useRoute()
const attention = useAttention()
const config = typeof useRuntimeConfig === 'function' ? useRuntimeConfig() : null

const allowed = (items: NavItem[]) => items.filter((i) => canOpenPath(session.user, i.to))
const general = computed(() => allowed([...GENERAL_ITEMS, ...(radarVisible(config?.public?.showRadar) ? [RADAR_ITEM] : [])]))
const sections = computed(() => ACCOUNT_SECTIONS.map((g) => ({ ...g, items: allowed(g.items) })).filter((g) => g.items.length))
const accounts = computed(() => session.mlAccounts)
const channel = (_a: MlAccount) => CHANNELS.mercado_livre! // hoje só Mercado Livre; o canal virá da conta

// grupos abertos/fechados, lembrados no navegador
const STORE = 'lunna_menu_grupos'
function load(): { geral: boolean; closed: string[] } {
  try { return { geral: true, closed: [], ...JSON.parse(localStorage.getItem(STORE) ?? '{}') } } catch { return { geral: true, closed: [] } }
}
// começa no padrão (igual ao servidor) e lê o que foi lembrado depois de montar (sem diferença na hidratação)
const state = ref({ geral: true, closed: [] as string[] })
onMounted(() => {
  state.value = load()
  watch(state, (v) => { try { localStorage.setItem(STORE, JSON.stringify(v)) } catch { /* modo privado */ } }, { deep: true })
})
const isOpen = (id: string) => id === session.selectedAccountId && !state.value.closed.includes(id)

function onAccount(a: MlAccount) {
  if (a.id !== session.selectedAccountId) {
    session.selectAccount(a.id)
    state.value.closed = state.value.closed.filter((x) => x !== a.id)
    return
  }
  state.value.closed = isOpen(a.id) ? [...state.value.closed, a.id] : state.value.closed.filter((x) => x !== a.id)
}

const itemClass = (to: string) => [
  isActivePath(route.path, to) ? 'bg-nav-active text-white' : 'text-nav-ink-2 hover:bg-nav-hover hover:text-nav-ink',
  props.compact ? 'justify-center' : '',
  props.drawer ? 'py-2' : 'py-[5px]'
]
// Lojas da Shopee (17/12/2026): um bloco por loja, por enquanto só com os anúncios (vendas e o resto nas próximas etapas)
const shopeeShops = ref<ShopeeShop[]>([])
onMounted(async () => {
  if (typeof useNuxtApp !== 'function') return
  try { shopeeShops.value = (await createShopeeClient(useNuxtApp().$api as never).list()).shops } catch { shopeeShops.value = [] }
})
const shopeeOpen = (id: string) => route.path.startsWith('/shopee') && route.query.loja === id

const initials = (s: string) => s.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || '?'
</script>

<template>
  <nav class="flex-1 space-y-3 overflow-y-auto px-3 pb-3" aria-label="Navegação principal" data-test="menu-escopo">
    <!-- GERAL -->
    <div data-test="menu-geral">
      <button
        v-if="!compact"
        type="button"
        class="flex w-full items-center gap-1 px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.1em] text-nav-ink-2 hover:text-nav-ink"
        :aria-expanded="state.geral"
        data-test="menu-geral-titulo"
        @click="state.geral = !state.geral"
      >
        <component :is="state.geral ? ChevronDownIcon : ChevronRightIcon" class="h-3 w-3" aria-hidden="true" />
        Geral
        <span class="ml-auto text-[10px] font-medium normal-case tracking-normal text-nav-ink-2/80">todas as contas</span>
      </button>
      <template v-if="compact || state.geral">
        <NuxtLink
          v-for="item in general"
          :key="item.to"
          :to="item.to"
          class="group relative flex items-center gap-3 rounded-card px-2.5 text-[14.5px] font-medium transition-colors"
          :class="itemClass(item.to)"
          :title="compact ? item.label : undefined"
          data-test="menu-novo-item"
        >
          <span v-if="isActivePath(route.path, item.to)" class="absolute -left-3 top-1.5 h-[calc(100%-12px)] w-[3px] rounded-r bg-primary" aria-hidden="true" />
          <component :is="item.icon" class="h-[19px] w-[19px] shrink-0" aria-hidden="true" />
          <span v-if="!compact" class="truncate">{{ item.label }}</span>
        </NuxtLink>
      </template>
    </div>

    <!-- CONTAS DE CANAL DE VENDA -->
    <div v-if="accounts.length && sections.length" data-test="menu-contas">
      <p v-if="!compact" class="px-2.5 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-nav-ink-2">Canais de venda</p>
      <div v-else class="mx-auto mb-2 h-px w-6 bg-white/10" />

      <div class="space-y-1.5">
        <div
          v-for="a in accounts"
          :key="a.id"
          class="rounded-panel transition-colors"
          :class="a.id === session.selectedAccountId && !compact ? 'bg-white/[0.04] ring-1 ring-white/10' : ''"
          :data-test="`menu-conta-${a.nickname}`"
        >
          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-panel text-left transition-colors hover:bg-nav-hover"
            :class="compact ? 'justify-center p-1.5' : 'px-2 py-2'"
            :title="compact ? `${channel(a).label} · ${a.nickname}` : undefined"
            :aria-expanded="isOpen(a.id)"
            :aria-current="a.id === session.selectedAccountId ? 'true' : undefined"
            data-test="menu-conta"
            @click="onAccount(a)"
          >
            <span
              class="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-extrabold"
              :class="a.id === session.selectedAccountId ? 'ring-2 ring-primary ring-offset-2 ring-offset-nav-bg' : 'opacity-80'"
              :style="{ background: channel(a).bg, color: channel(a).ink }"
              aria-hidden="true"
            >
              {{ compact ? initials(a.nickname) : channel(a).short }}
              <span class="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-nav-bg" :class="a.status === 'active' ? 'bg-success' : 'bg-danger'" />
            </span>
            <span v-if="!compact" class="min-w-0 flex-1">
              <span class="block truncate text-[13.5px] font-semibold" :class="a.id === session.selectedAccountId ? 'text-white' : 'text-nav-ink'">{{ a.nickname }}</span>
              <span class="block truncate text-[11px]" :class="a.status === 'active' ? 'text-nav-ink-2' : 'text-danger'">
                {{ channel(a).label }} · {{ a.status === 'active' ? 'conectada' : 'reconectar' }}
              </span>
            </span>
            <span
              v-if="!compact && attention.accountTotal(a.id)"
              class="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-bold text-white"
              :aria-label="`${attention.accountTotal(a.id)} a atender nesta conta`"
              data-test="menu-conta-pendente"
            >{{ attention.accountTotal(a.id) }}</span>
            <component :is="isOpen(a.id) ? ChevronDownIcon : ChevronRightIcon" v-if="!compact" class="h-4 w-4 shrink-0 text-nav-ink-2" aria-hidden="true" />
          </button>

          <!-- seções da conta escolhida -->
          <div v-if="isOpen(a.id) || (compact && a.id === session.selectedAccountId)" :class="compact ? 'mt-1' : 'px-1 pb-2'" data-test="menu-conta-secoes">
            <div v-for="g in sections" :key="g.label" :class="compact ? '' : 'mt-1'">
              <p v-if="!compact" class="px-2.5 pb-0.5 pt-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-nav-ink-2/80">{{ g.label }}</p>
              <NuxtLink
                v-for="item in g.items"
                :key="item.to"
                :to="item.to"
                class="group relative flex items-center gap-3 rounded-card px-2.5 text-[14px] font-medium transition-colors"
                :class="itemClass(item.to)"
                :title="compact ? `${item.label} · ${a.nickname}` : undefined"
                data-test="menu-novo-item"
              >
                <span v-if="isActivePath(route.path, item.to)" class="absolute -left-4 top-1.5 h-[calc(100%-12px)] w-[3px] rounded-r bg-primary" aria-hidden="true" />
                <component :is="item.icon" class="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span v-if="!compact" class="truncate">{{ item.label }}</span>
                <span
                  v-if="attention.pending(item.to, a.id)"
                  class="flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-bold text-white"
                  :class="compact ? 'absolute right-1 top-0.5 h-4 min-w-4 px-1 text-[10px]' : 'ml-auto'"
                  :aria-label="`${attention.pending(item.to, a.id)} a atender`"
                  data-test="menu-pendente"
                >{{ attention.pending(item.to, a.id) }}</span>
              </NuxtLink>
            </div>
          </div>
        </div>
      </div>

      <div v-for="s in shopeeShops" :key="s.id" class="mt-1.5 rounded-panel" :class="shopeeOpen(s.id) && !compact ? 'bg-white/[0.04] ring-1 ring-white/10' : ''" data-test="menu-shopee">
        <NuxtLink :to="`/shopee/anuncios?loja=${s.id}`" class="flex w-full items-center gap-2.5 rounded-panel text-left transition-colors hover:bg-nav-hover" :class="compact ? 'justify-center p-1.5' : 'px-2 py-2'" :title="compact ? `Shopee · ${s.name}` : undefined">
          <span class="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-extrabold" :style="{ background: CHANNELS.shopee!.bg, color: CHANNELS.shopee!.ink }" aria-hidden="true">
            {{ compact ? initials(s.name) : CHANNELS.shopee!.short }}
            <span class="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-nav-bg" :class="s.status === 'active' ? 'bg-success' : 'bg-danger'" />
          </span>
          <span v-if="!compact" class="min-w-0 flex-1">
            <span class="block truncate text-[13.5px] font-semibold text-nav-ink">{{ s.name }}</span>
            <span class="block truncate text-[11px]" :class="s.status === 'active' ? 'text-nav-ink-2' : 'text-danger'">Shopee · {{ s.status === 'active' ? 'conectada' : 'reconectar' }}</span>
          </span>
        </NuxtLink>
        <NuxtLink v-if="shopeeOpen(s.id) && !compact" :to="`/shopee/anuncios?loja=${s.id}`" class="mx-1 mb-2 flex items-center gap-3 rounded-card bg-nav-active px-2.5 py-[5px] text-[14px] font-medium text-white">
          <ListBulletIcon class="h-[18px] w-[18px] shrink-0" aria-hidden="true" /> Anúncios
        </NuxtLink>
      </div>

      <NuxtLink
        v-if="!compact && session.isAdmin"
        to="/configuracoes?aba=contas"
        class="mt-1.5 flex items-center gap-2 rounded-card px-2.5 py-1.5 text-[12.5px] text-nav-ink-2 hover:bg-nav-hover hover:text-nav-ink"
        data-test="menu-conectar-conta"
      >
        <PlusIcon class="h-4 w-4" aria-hidden="true" /> Conectar outra conta
      </NuxtLink>
    </div>
  </nav>
</template>
