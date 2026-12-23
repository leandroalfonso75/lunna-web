<script setup lang="ts">
import LandingPage from '../components/landing/LandingPage.vue'
import VisaoGeralPage from '../components/painel/VisaoGeralPage.vue'
import { useSessionStore } from '../stores/session'

/**
 * "/" (23/12/2026): quem não entrou vê a página inicial pública do Lunna (sem o menu do painel); quem entrou, a
 * Visão geral. O layout sem menu para o visitante é decidido em `app.vue`.
 */
const session = useSessionStore()
</script>

<template>
  <LandingPage v-if="!session.user" />
  <VisaoGeralPage v-else />
</template>
