<script setup lang="ts">
import { CheckCircleIcon, ExclamationTriangleIcon, XMarkIcon, CheckIcon, DocumentDuplicateIcon } from '@heroicons/vue/24/outline'
import { computed, ref } from 'vue'

/**
 * Aviso no alto de Anúncios depois de publicar pelo Anunciar (11/12/2026): quantos anúncios foram criados, com o código
 * e o link de cada um no Mercado Livre; se algum falhou, o botão para voltar ao Anunciar (só os que falharam ficam para
 * publicar de novo; os publicados não são criados outra vez). Lê da URL: publicados, falhas, produto.
 */
const route = useRoute()
const router = useRouter()
const ids = computed(() => String(route.query.publicados ?? '').split(',').map((s) => s.trim()).filter(Boolean))
const failed = computed(() => Number(route.query.falhas ?? 0) || 0)
const productId = computed(() => (route.query.produto ? String(route.query.produto) : null))
const visible = computed(() => ids.value.length > 0 || failed.value > 0)
const link = (id: string) => `https://produto.mercadolivre.com.br/${id.replace(/^([A-Z]+)(\d+)$/, '$1-$2')}`

function close() {
  const { publicados: _p, falhas: _f, produto: _r, ...rest } = route.query
  router.replace({ query: rest })
}
// copiar o número do anúncio (14/12/2026, pedido do dono)
const copied = ref<string | null>(null)
async function copy(id: string) {
  try {
    await navigator.clipboard.writeText(id)
    copied.value = id
    setTimeout(() => { if (copied.value === id) copied.value = null }, 2000)
  } catch { /* navegador sem permissão de área de transferência */ }
}
</script>

<template>
  <div v-if="visible" class="card space-y-2 p-4" role="status" data-test="aviso-publicados">
    <div class="flex items-start gap-3">
      <CheckCircleIcon v-if="ids.length" class="h-6 w-6 shrink-0 text-success" aria-hidden="true" />
      <div class="min-w-0 flex-1">
        <p v-if="ids.length" class="text-[15px] font-semibold text-ink">
          {{ ids.length === 1 ? '1 anúncio publicado' : `${ids.length} anúncios publicados` }} no Mercado Livre
        </p>
        <p class="flex flex-wrap gap-2 text-[13px]">
          <span v-for="id in ids" :key="id" class="inline-flex items-center gap-1">
            <a :href="link(id)" target="_blank" rel="noopener" class="btn-link" data-test="aviso-publicado-link">{{ id }} ↗</a>
            <button type="button" class="rounded p-0.5 text-ink-3 hover:text-ink" :aria-label="`Copiar ${id}`" :title="copied === id ? 'Copiado' : 'Copiar o número'" data-test="aviso-publicado-copiar" @click="copy(id)">
              <CheckIcon v-if="copied === id" class="h-4 w-4 text-success" aria-hidden="true" /><DocumentDuplicateIcon v-else class="h-4 w-4" aria-hidden="true" />
            </button>
            <span v-if="copied === id" class="text-[11px] text-success" role="status">Copiado</span>
          </span>
        </p>
        <p class="text-[12px] text-ink-3">A lista abaixo já está filtrada pelo SKU do produto; os anúncios novos aparecem aqui com os demais.</p>
      </div>
      <button type="button" class="text-ink-3 hover:text-ink" aria-label="Fechar aviso" @click="close"><XMarkIcon class="h-5 w-5" /></button>
    </div>
    <div v-if="failed" class="flex flex-wrap items-center gap-3 rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink" data-test="aviso-falhas">
      <ExclamationTriangleIcon class="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
      <span class="flex-1">{{ failed === 1 ? '1 anúncio não foi publicado' : `${failed} anúncios não foram publicados` }}: o motivo do Mercado Livre está no Anunciar.</span>
      <NuxtLink v-if="productId" :to="`/produtos/anunciar/${productId}?canal=mercado_livre`" class="btn-secondary h-8 px-3" data-test="voltar-anunciar">Corrigir e publicar os que faltam</NuxtLink>
    </div>
  </div>
</template>
