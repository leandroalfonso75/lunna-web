<script setup lang="ts">
/**
 * Moldura das telas reais na página inicial (23/12/2026): cantos 14px, borda translúcida, sombra longa e o selo
 * "Dados fictícios de demonstração". A imagem vem em webp com largura e altura (sem pular a página ao carregar).
 */
withDefaults(defineProps<{ src: string; alt: string; width: number; height: number; srcset?: string; sizes?: string; eager?: boolean; dark?: boolean; badge?: boolean }>(), { eager: false, dark: false, badge: true })
</script>

<template>
  <figure class="screen" :class="dark ? 'screen-dark' : 'screen-light'">
    <div class="screen-bar" aria-hidden="true"><span /><span /><span /></div>
    <img :src="src" :srcset="srcset" :sizes="sizes" :alt="alt" :width="width" :height="height" :loading="eager ? 'eager' : 'lazy'" :fetchpriority="eager ? 'high' : 'auto'" decoding="async" class="block h-auto w-full" />
    <figcaption v-if="badge" class="screen-badge">Dados fictícios de demonstração</figcaption>
  </figure>
</template>

<style scoped>
.screen { position: relative; margin: 0; overflow: hidden; border-radius: 14px; background: #fff; }
.screen-light { border: 1px solid rgba(20, 24, 41, 0.1); box-shadow: 0 1px 2px rgba(15, 21, 48, 0.06), 0 24px 60px -20px rgba(15, 21, 48, 0.28); }
.screen-dark { border: 1px solid rgba(255, 255, 255, 0.14); box-shadow: 0 40px 120px -30px rgba(0, 0, 0, 0.7), 0 0 0 1px rgba(107, 140, 255, 0.08); }
.screen-bar { display: flex; gap: 6px; padding: 9px 12px; background: #eef0f7; border-bottom: 1px solid #dfe2ee; }
.screen-bar span { width: 9px; height: 9px; border-radius: 9999px; background: #c9cde0; }
.screen-badge {
  position: absolute; right: 10px; bottom: 10px; border-radius: 9999px; padding: 3px 10px; font-size: 11px; font-weight: 600;
  color: #4a5068; background: rgba(255, 255, 255, 0.92); border: 1px solid #dfe2ee; backdrop-filter: blur(4px);
}
@media (max-width: 639px) { .screen-badge { right: 6px; bottom: 6px; padding: 2px 8px; font-size: 10px; } .screen-bar { padding: 6px 10px; } .screen-bar span { width: 7px; height: 7px; } }
</style>
