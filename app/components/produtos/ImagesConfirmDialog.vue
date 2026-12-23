<script setup lang="ts">
import AiBrands from '../ui/AiBrands.vue'
import { computed } from 'vue'
import type { ImagesEstimate } from '../../lib/catalogProducts'

/** Antes de gerar (18/12/2026): total de imagens e custo aproximado; nada é gerado sem este "sim". */
const props = defineProps<{ title: string; estimate: ImagesEstimate | null; lines?: string[]; warnings?: string[]; busy?: boolean }>()
const emit = defineEmits<{ confirm: []; close: [] }>()

const brl = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const usd = (v: number) => `US$ ${v.toFixed(2).replace('.', ',')}`
const cost = computed(() => props.estimate && (props.estimate.cost_brl != null ? `${brl(props.estimate.cost_brl)} (${usd(props.estimate.cost_usd)})` : usd(props.estimate.cost_usd)))
const max = computed(() => props.estimate && (props.estimate.cost_max_brl != null ? brl(props.estimate.cost_max_brl) : usd(props.estimate.cost_max_usd)))
/** Créditos para imagens com IA (22/12/2026): o cliente vê créditos, não o custo da OpenRouter (empresa sem cobrança vê o custo). */
const credits = computed(() => (props.estimate?.credits && !props.estimate.credits.free ? props.estimate.credits : null))
const noCredits = computed(() => !!credits.value && credits.value.balance < 1)
const short = computed(() => !!credits.value && credits.value.balance < credits.value.max)
const overLimit = computed(() => !!props.estimate && props.estimate.fits_today < props.estimate.images)
const time = computed(() => {
  const m = props.estimate?.minutes ?? 0
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`
})
</script>

<template>
  <div class="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" :aria-label="title" data-test="imagens-confirmar" @click.self="emit('close')">
    <div class="card w-full max-w-md space-y-3 p-5">
      <p class="text-[16px] font-semibold text-ink">{{ title }}</p>
      <p v-if="!estimate" class="text-[13px] text-ink-2">Calculando o total e o custo…</p>
      <template v-else>
        <div class="grid grid-cols-2 gap-3">
          <div class="rounded-card border border-line p-3">
            <p class="text-[12px] text-ink-3">Imagens a gerar</p>
            <p class="text-[24px] font-semibold text-ink" data-test="imagens-confirmar-total">{{ estimate.images }}</p>
          </div>
          <div v-if="credits" class="rounded-card border border-line p-3" data-test="imagens-confirmar-creditos">
            <p class="text-[12px] text-ink-3">Créditos</p>
            <p class="text-[16px] font-semibold text-ink">{{ credits.min === credits.max ? credits.min : `de ${credits.min} a ${credits.max}` }}</p>
            <p class="text-[12px] text-ink-3">esperado cerca de {{ credits.expected }} · você tem {{ credits.balance }}</p>
          </div>
          <div v-else class="rounded-card border border-line p-3">
            <p class="text-[12px] text-ink-3">Custo aproximado</p>
            <p class="text-[16px] font-semibold text-ink" data-test="imagens-confirmar-custo">{{ cost }}</p>
            <p class="text-[12px] text-ink-3">no máximo cerca de {{ max }}</p>
          </div>
        </div>
        <ul v-if="lines?.length" class="space-y-0.5 text-[13px] text-ink-2"><li v-for="l in lines" :key="l">{{ l }}</li></ul>
        <p v-if="credits" class="text-[12px] text-ink-3">Cada imagem gerada gasta 1 crédito, inclusive a reprovada na conferência automática e refeita (até 2 por imagem); só a falha técnica da IA devolve o crédito. Tempo estimado: {{ time }}; pode sair da página enquanto gera.</p>
        <p v-else class="text-[12px] text-ink-3">Calculado pelo custo real das últimas gerações. Imagem reprovada na conferência automática é refeita uma vez e também conta. Tempo estimado: {{ time }}; pode sair da página enquanto gera.</p>
        <p v-if="credits && (noCredits || short)" class="rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink" data-test="imagens-confirmar-sem-creditos">
          {{ noCredits ? 'Você não tem créditos para imagens com IA.' : `Seus ${credits.balance} créditos podem não bastar: a geração para quando eles acabarem, e o resto sai depois com "Gerar o que falta".` }}
          <NuxtLink to="/creditos" class="font-semibold text-primary underline">Comprar créditos</NuxtLink>
        </p>
        <p v-if="overLimit" class="rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink" data-test="imagens-confirmar-limite">
          O limite é de {{ estimate.daily_limit }} gerações por dia e hoje restam {{ estimate.remaining_today }}: devem sair cerca de {{ estimate.fits_today }} imagens hoje.
        </p>
        <p v-for="w in warnings ?? []" :key="w" class="rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink">{{ w }}</p>
      </template>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" @click="emit('close')">Cancelar</button>
        <button type="button" class="btn-primary" :disabled="!estimate || !estimate.images || busy || noCredits" data-test="imagens-confirmar-sim" @click="emit('confirm')">
          {{ estimate?.images ? `Gerar ${estimate.images} ${estimate.images === 1 ? 'imagem' : 'imagens'}` : 'Nada a gerar' }}
        </button>
        <AiBrands use="image" />
      </div>
    </div>
  </div>
</template>
