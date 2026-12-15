<script setup lang="ts">
import PromocoesClassico from '../components/promocoes/PromocoesClassico.vue'
import PromocoesNovo from '../components/promocoes/novo/PromocoesNovo.vue'
import PromocoesSimples from '../components/promocoes/simples/PromocoesSimples.vue'
import { useLayoutPref } from '../composables/useLayoutPref'
import { useSessionStore } from '../stores/session'

/**
 * `/promocoes`: com a regra nova de escolha (Configurações › Promoções, 09/12/2026) a seção vira a tela simples de três
 * guias (`PromocoesSimples`), nos dois layouts. Com a regra anterior, segue como era: no layout novo (27/11/2026)
 * `PromocoesNovo`; no layout atual `PromocoesClassico`. Todas usam o mesmo `usePromotions` e as mesmas regras da API.
 */
const layoutPref = useLayoutPref()
const session = useSessionStore()
</script>

<template>
  <PromocoesSimples v-if="session.accountSettings.promo_engine === 'nova'" />
  <PromocoesNovo v-else-if="layoutPref.pref.value === 'novo'" />
  <PromocoesClassico v-else />
</template>
