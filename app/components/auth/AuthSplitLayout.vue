<script setup lang="ts">
import {
  ArrowTrendingUpIcon, BanknotesIcon, ChatBubbleLeftRightIcon, HandRaisedIcon, MegaphoneIcon, SparklesIcon
} from '@heroicons/vue/24/outline'
import '@fontsource-variable/bricolage-grotesque'

/**
 * Login e Criar conta (23/12/2026, mesma identidade da página inicial): painel marinho com o luar à esquerda (≥ 1024px)
 * e o formulário claro à direita; no celular, o formulário vem primeiro e os benefícios embaixo.
 */
const BENEFITS = [
  { icon: ChatBubbleLeftRightIcon, text: 'Reclamações, perguntas e mensagens que aguardam você' },
  { icon: SparklesIcon, text: 'Respostas sugeridas por IA' },
  { icon: MegaphoneIcon, text: 'Ads: o que mexer agora' },
  { icon: ArrowTrendingUpIcon, text: 'Promoções pela sua margem real' },
  { icon: BanknotesIcon, text: 'Lucro de cada venda e DRE do mês' },
  { icon: HandRaisedIcon, text: 'Toda alteração com a sua confirmação' }
]
</script>

<template>
  <div class="flex min-h-screen flex-col lg:flex-row">
    <aside class="brand order-2 lg:order-1 lg:w-[44%] lg:min-w-[440px]">
      <div class="moon" aria-hidden="true" />
      <svg class="crescent" viewBox="0 0 200 200" aria-hidden="true"><path d="M150 30a80 80 0 1 0 0 140a64 64 0 1 1 0-140Z" fill="none" stroke="url(#lua-auth)" stroke-width="1.2" /><defs><linearGradient id="lua-auth" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fb4ff" stop-opacity=".9" /><stop offset="1" stop-color="#a78bfa" stop-opacity=".2" /></linearGradient></defs></svg>
      <div class="relative flex w-full max-w-md flex-col gap-8 px-6 py-12 sm:px-10 lg:py-0">
        <NuxtLink to="/" class="hidden lg:block" aria-label="Lunna, página inicial"><img src="/brand/lunna-logo.webp" alt="Lunna" width="112" height="72" class="h-16 w-auto" /></NuxtLink>
        <p class="brand-title">A rotina do Mercado Livre, resolvida num só lugar.</p>
        <ul class="space-y-3.5">
          <li v-for="b in BENEFITS" :key="b.text" class="flex items-start gap-3 text-[15px] leading-snug text-white/80">
            <component :is="b.icon" class="mt-0.5 h-5 w-5 shrink-0 text-[#9fb4ff]" aria-hidden="true" />
            <span>{{ b.text }}</span>
          </li>
        </ul>
        <p class="text-[12px] leading-relaxed text-white/60">O Lunna é um produto independente. Não pertence ao Mercado Livre, ao Mercado Pago ou à Olist, nem é operado ou endossado por eles.</p>
      </div>
    </aside>

    <div class="order-1 flex flex-1 items-center justify-center bg-bg px-4 py-12 lg:order-2">
      <div class="w-full max-w-[420px]">
        <NuxtLink to="/" class="mb-6 flex justify-center lg:hidden" aria-label="Lunna, página inicial">
          <img src="/brand/lunna-mark-128.png" alt="Lunna" width="48" height="48" class="h-12 w-12" />
        </NuxtLink>
        <slot />
      </div>
    </div>
  </div>
</template>

<style scoped>
.brand { position: relative; display: flex; align-items: center; justify-content: center; overflow: hidden; background: linear-gradient(180deg, #070b1f 0%, #0b1333 100%); }
.moon { position: absolute; left: 50%; top: 40%; width: 820px; height: 720px; transform: translate(-50%, -50%); pointer-events: none;
  background: radial-gradient(closest-side, rgba(91, 127, 255, 0.32), rgba(139, 92, 246, 0.12) 55%, transparent 75%); filter: blur(8px); }
.crescent { position: absolute; right: 8%; top: 7%; width: 150px; opacity: .5; pointer-events: none; }
.brand-title { font-family: 'Bricolage Grotesque Variable', system-ui, sans-serif; font-size: clamp(28px, 3vw, 38px); font-weight: 700; line-height: 1.1; letter-spacing: -0.02em; color: #fff; }
</style>
