<script setup lang="ts">
/** Moldura das páginas públicas de Termos e Privacidade (23/12/2026): mesma identidade da página inicial. */
defineProps<{ title: string; version: string }>()
</script>

<template>
  <div class="min-h-screen bg-[#f4f6fb] text-[#141829]">
    <header class="bg-[#070b1f]">
      <div class="mx-auto flex h-16 max-w-4xl items-center justify-between px-5">
        <NuxtLink to="/" aria-label="Lunna, página inicial"><img src="/brand/lunna-logo.webp" alt="Lunna" width="112" height="32" class="h-8 w-auto" /></NuxtLink>
        <NuxtLink to="/login" class="text-[15px] text-white/80 hover:text-white">Entrar</NuxtLink>
      </div>
    </header>
    <main class="mx-auto max-w-4xl px-5 py-12">
      <p class="mb-6 rounded-[12px] border border-[#e0a93a] bg-[#fbf1da] px-4 py-3 text-[14px] text-[#5a4300]" role="note">
        <strong>Minuta em revisão.</strong> Este texto ainda está sendo revisado pelo advogado e pode mudar antes da versão final. Versão {{ version }}.
      </p>
      <h1 class="legal-title">{{ title }}</h1>
      <div class="legal mt-8"><slot /></div>
    </main>
    <footer class="bg-[#070b1f] py-8 text-[13px] text-white/60">
      <div class="mx-auto max-w-4xl px-5">O Lunna é um produto independente. Não pertence ao Mercado Livre, ao Mercado Pago ou à Olist, nem é operado ou endossado por eles.</div>
    </footer>
  </div>
</template>

<style scoped>
.legal-title { font-family: 'Plus Jakarta Sans Variable', system-ui, sans-serif; font-size: clamp(30px, 4vw, 42px); font-weight: 700; letter-spacing: -0.02em; line-height: 1.1; }
.legal, .legal-title { word-spacing: 0.05em; font-family: 'Plus Jakarta Sans Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.legal :deep(h2) { margin-top: 32px; font-size: 20px; font-weight: 700; }
.legal :deep(p), .legal :deep(li) { margin-top: 10px; font-size: 15px; line-height: 1.7; color: #2b3050; }
.legal :deep(ol), .legal :deep(ul) { padding-left: 20px; }
.legal :deep(ol) { list-style: decimal; }
.legal :deep(ul) { list-style: disc; }
.legal :deep(a) { color: #1f45e0; text-decoration: underline; }
</style>
