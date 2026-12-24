<script setup lang="ts">
import {
  ArrowLeftIcon, ArrowTrendingUpIcon, BanknotesIcon, ChatBubbleLeftRightIcon, MegaphoneIcon, PencilSquareIcon, SparklesIcon
} from '@heroicons/vue/24/outline'
import '@fontsource-variable/plus-jakarta-sans'

/**
 * Login e Criar conta (23/12/2026, mesma identidade da página inicial): painel marinho com o luar à esquerda (≥ 1024px)
 * e o formulário claro à direita; no celular, o formulário vem primeiro e os benefícios embaixo.
 */
const AI_LOGOS: Record<string, { name: string; src: string }[]> = {
  text: [{ name: 'Claude', src: '/brands/claude.svg' }],
  image: [{ name: 'Claude', src: '/brands/claude.svg' }, { name: 'Gemini', src: '/brands/gemini.svg' }]
}
const BENEFITS: { icon: unknown; text: string; ai?: 'text' | 'image' }[] = [
  { icon: MegaphoneIcon, text: 'Análise de Ads: o que mexer agora' },
  { icon: ArrowTrendingUpIcon, text: 'Promoções pela sua margem real, também no automático' },
  { icon: PencilSquareIcon, text: 'Anúncios criados e melhorados com IA', ai: 'image' },
  { icon: ChatBubbleLeftRightIcon, text: 'Reclamações, perguntas e mensagens com resposta e contestação sugeridas pela IA', ai: 'text' },
  { icon: BanknotesIcon, text: 'Lucro de cada venda e repasses do Mercado Pago conferidos' },
  { icon: SparklesIcon, text: 'IA do Claude e do Gemini já incluída', ai: 'image' }
]
</script>

<template>
  <div class="flex min-h-screen flex-col lg:flex-row">
    <aside class="brand order-2 lg:order-1 lg:w-[44%] lg:min-w-[440px]">
      <div class="moon" aria-hidden="true" />
      <svg class="arc" viewBox="0 0 900 900" aria-hidden="true"><defs><linearGradient id="arco-auth" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9d5ff" stop-opacity=".5" /><stop offset=".5" stop-color="#8ea6ff" stop-opacity=".1" /><stop offset="1" stop-color="#b9a3ff" stop-opacity="0" /></linearGradient></defs><circle cx="450" cy="450" r="449" fill="none" stroke="url(#arco-auth)" stroke-width="1" /></svg>
      <div class="relative flex w-full max-w-md flex-col gap-8 px-6 py-12 sm:px-10 lg:py-0">
        <NuxtLink to="/" class="hidden self-start lg:block" aria-label="Lunna, página inicial"><img src="/brand/lunna-logo-h.webp" alt="Lunna" width="887" height="256" class="h-11 w-auto" /></NuxtLink>
        <p class="brand-title">Ads, promoções, anúncios e atendimento do Mercado Livre, resolvidos num só lugar.</p>
        <ul class="space-y-3.5">
          <li v-for="b in BENEFITS" :key="b.text" class="flex items-start gap-3 text-[15px] leading-snug text-white/80">
            <component :is="b.icon" class="mt-0.5 h-5 w-5 shrink-0 text-[#9fb4ff]" aria-hidden="true" />
            <span>{{ b.text }}<span v-if="b.ai" class="ml-2 inline-flex gap-1 align-middle" :title="`Usa ${AI_LOGOS[b.ai]!.map((l) => l.name).join(' e ')}`"><img v-for="l in AI_LOGOS[b.ai]" :key="l.name" :src="l.src" :alt="l.name" width="16" height="16" class="h-4 w-4" /></span></span>
          </li>
        </ul>
        <p class="text-[12px] leading-relaxed text-white/60">O Lunna é um produto independente. Não pertence ao Mercado Livre, ao Mercado Pago ou à Olist, nem é operado ou endossado por eles.</p>
      </div>
    </aside>

    <div class="order-1 flex flex-1 items-center justify-center bg-bg px-4 py-12 lg:order-2">
      <div class="w-full max-w-[420px]">
        <NuxtLink to="/" class="mb-4 inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-medium text-ink-2 hover:text-primary" data-test="auth-conhecer">
          <ArrowLeftIcon class="h-4 w-4" aria-hidden="true" /> Conhecer o Lunna
        </NuxtLink>
        <NuxtLink to="/" class="mb-6 flex justify-center lg:hidden" aria-label="Lunna, página inicial">
          <img src="/brand/lunna-logo-h-escuro.webp" alt="Lunna" width="887" height="256" class="h-10 w-auto" />
        </NuxtLink>
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.brand { word-spacing: 0.06em; font-family: 'Plus Jakarta Sans Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; background: linear-gradient(180deg, #070b1f 0%, #0b1333 100%); }
.moon { position: absolute; left: 50%; top: 40%; width: 820px; height: 720px; transform: translate(-50%, -50%); pointer-events: none;
  background: radial-gradient(closest-side, rgba(91, 127, 255, 0.32), rgba(139, 92, 246, 0.12) 55%, transparent 75%); filter: blur(8px); }
.arc { position: absolute; left: 50%; top: 50%; width: 900px; height: 900px; transform: translate(-50%, -38%); pointer-events: none; }
.brand-title { font-family: 'Plus Jakarta Sans Variable', system-ui, sans-serif; font-size: clamp(26px, 2.3vw, 33px); font-weight: 800; line-height: 1.12; letter-spacing: -0.015em; color: #fff; }
</style>
