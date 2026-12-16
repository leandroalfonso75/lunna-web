<script setup lang="ts">
import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/vue/20/solid'
import { computed } from 'vue'
import { brl, int, pct } from '../../../lib/format'
import { SIMPLE_BADGE, SIMPLE_LABEL, marginTone, simpleState } from '../../../lib/promotionStatus'
import { promotionValidity } from '../../../lib/promotionValidity'
import type { PromotionItemRow } from '../../../types/promotions'

/**
 * Linha enxuta de um anúncio na guia Anúncios (regra nova, 09/12/2026): o anúncio, a promoção de hoje e uma situação
 * só, com uma frase do que o Lunna vai fazer. Tudo o mais (ofertas, custos, limites, escolher outra) fica no detalhe,
 * que abre ao clicar.
 */
const props = defineProps<{ row: PromotionItemRow; selected: boolean; nested?: boolean; isAdmin?: boolean; busy?: boolean; noPromo?: boolean }>()
/**
 * dismiss/undismiss: "Ciente, nada a fazer" (e desfazer); resolve: "Resolvido, aplicar promoção" (sem custo).
 * Na guia "Sem promoção" (noPromo, 16/12/2026): best = "Aplicar melhor oferta"; force = "Aplicar mesmo assim".
 */
const emit = defineEmits<{ toggle: []; dismiss: []; undismiss: []; resolve: []; best: []; force: [] }>()
/** Guia "Sem promoção": o motivo e as ações dela. */
const np = computed(() => (props.noPromo && !props.row.current ? props.row.no_promo ?? null : null))
const canBest = computed(() => !!np.value && !!props.row.best)
const canForce = computed(() => !!np.value && !props.row.best && !!np.value.blocked)
const canDismiss = computed(() => !!np.value || (props.row.needs ?? []).some((n) => n === 'limites' || n === 'prejuizo' || n === 'catalogo'))
const canResolve = computed(() => (props.row.needs ?? []).includes('sem_custo'))
const canUndo = computed(() => state.value === 'dismissed')

const LISTING: Record<string, string> = { gold_special: 'Clássico', gold_pro: 'Premium', free: 'Grátis' }
const state = computed(() => simpleState(props.row))
const name = (o: { name: string | null; label: string }) => o.name || o.label
const shortDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })

/** Uma frase: o que o Lunna faz (ou por que precisa de você). */
const note = computed(() => {
  const r = props.row
  switch (state.value) {
    case 'next_run':
      return r.best ? `vai para ${name(r.best)} a ${brl(r.best.price)} (${pct(r.best.margin_pct)})` : ''
    case 'scheduled':
      return r.scheduled ? `${r.scheduled.name || r.scheduled.label || 'nova promoção'}${r.scheduled.price ? ` a ${brl(r.scheduled.price)}` : ''} a partir de ${shortDate(r.scheduled.effective_at)}` : ''
    case 'full_price':
      return r.current ? 'nenhuma oferta cabe; volta ao preço cheio quando esta acabar' : 'nenhuma oferta cabe; o preço cheio cabe nos limites'
    case 'needs_you':
      if (r.needs?.includes('prejuizo') || r.unreachable?.loss) return 'prejuízo em qualquer oferta: reveja o custo ou o preço'
      if (r.needs?.includes('limites')) return r.review?.label ?? 'nenhum preço cabe nos limites'
      if (r.needs?.includes('catalogo')) return 'catálogo não está ganhando nem no preço anterior: analise'
      return r.review?.label ?? 'nenhum preço cabe nos limites'
    case 'dismissed':
      return 'você marcou ciente; volta a aparecer quando a promoção mudar'
    case 'no_cost':
      return 'cadastre o custo para o Lunna decidir'
    case 'manual':
      return 'você escolhe pela tela'
    case 'unreachable':
      return 'nem o preço cheio dá a mínima; fica na oferta mais perto dela'
    default:
      return r.current ? 'a melhor dentro dos seus limites' : ''
  }
})
const limitText = computed(() => {
  const s = props.row.settings
  const t = s.temp_limit
  if (t?.active) {
    return t.mode === 'price'
      ? `valor mín. ${t.min_price !== null ? brl(t.min_price) : '—'} até ${shortDate(t.until)}`
      : `margem mín. ${t.min_margin_pct !== null ? pct(t.min_margin_pct) : 'geral'} até ${shortDate(t.until)}`
  }
  if (s.limit_mode === 'price') return `valor mín. ${s.min_price !== null ? brl(s.min_price) : '—'}${s.max_price !== null ? ` · máx. ${brl(s.max_price)}` : ''}`
  return `margem ${pct(s.effective_min_pct)}${s.effective_max_pct !== null ? ` a ${pct(s.effective_max_pct)}` : ''}`
})
</script>

<template>
  <tr
    class="group scroll-mt-24 cursor-pointer transition-colors hover:bg-surface-2"
    :class="selected ? 'bg-primary-soft' : nested ? 'row-nested' : ''"
    data-test="promo-row-simples"
    :data-item="row.item_id"
    @click="emit('toggle')"
  >
    <td :class="nested ? 'pl-10' : ''">
      <div class="flex items-start gap-3">
        <img v-if="row.thumbnail && !nested" :src="row.thumbnail" alt="" class="h-12 w-12 shrink-0 rounded-[10px] border border-line object-cover" loading="lazy" />
        <div class="min-w-0">
          <p class="line-clamp-2 text-[15px] font-semibold leading-snug text-ink" :title="row.title">{{ row.title }}</p>
          <p class="mt-0.5 truncate text-[13px] text-ink-3">
            {{ row.item_id }} · {{ row.sku ?? 'sem SKU' }}<template v-if="row.listing_type && LISTING[row.listing_type]"> · {{ LISTING[row.listing_type] }}</template>
            · {{ int(row.sold_30d) }} {{ row.sold_30d === 1 ? 'venda' : 'vendas' }} em 30 dias · {{ limitText }}
          </p>
          <div v-if="row.catalog || row.settings.temp_limit?.active" class="mt-1 flex flex-wrap gap-1.5">
            <span v-if="row.catalog" class="badge-success">Catálogo<template v-if="row.catalog_info?.state === 'perdendo'"> · perdendo</template></span>
            <span v-if="row.settings.temp_limit?.active" class="badge-accent">Limite com data</span>
          </div>
        </div>
      </div>
    </td>

    <td data-test="coluna-hoje">
      <template v-if="row.current">
        <p class="truncate text-[13px] text-ink-2" :title="name(row.current)">{{ name(row.current) }}</p>
        <p class="text-[16px] font-bold leading-tight text-ink" data-numeric>
          {{ brl(row.current.price) }}
          <span class="text-[13px] font-semibold" :class="marginTone(row.current.valid, row.current.margin_pct)">{{ pct(row.current.margin_pct) }}</span>
        </p>
        <p class="text-[12px] text-ink-3">lucro {{ brl(row.current.profit) }}<template v-if="promotionValidity(row.current, true)"> · {{ promotionValidity(row.current, true) }}</template></p>
      </template>
      <template v-else>
        <p class="text-[13px] text-ink-2">Sem promoção</p>
        <p class="text-[16px] font-bold leading-tight text-ink" data-numeric>
          {{ brl(row.full_price) }}
          <span v-if="row.base" class="text-[13px] font-semibold" :class="marginTone(true, row.base.margin_pct)">{{ pct(row.base.margin_pct) }}</span>
        </p>
      </template>
    </td>

    <td v-if="np" data-test="motivo-sem-promocao">
      <span class="badge-warning !whitespace-normal">Sem promoção</span>
      <p class="mt-1 text-[13px] leading-snug text-ink-2">{{ np.text }}</p>
      <p v-if="canForce && np.blocked" class="mt-1 text-[12px] leading-snug text-ink-3" data-test="oferta-mesmo-assim">
        Mais perto: {{ np.blocked.name || np.blocked.label }} a {{ brl(np.blocked.price) }}<template v-if="np.blocked.margin_pct !== null"> ({{ pct(np.blocked.margin_pct) }})</template><template v-if="np.blocked.shortfall"> · {{ np.blocked.shortfall }}</template>
      </p>
    </td>
    <td v-else>
      <span :class="SIMPLE_BADGE[state]" class="!whitespace-normal" data-test="situacao-simples">{{ SIMPLE_LABEL[state] }}</span>
      <p v-if="note" class="mt-1 text-[13px] leading-snug text-ink-2">{{ note }}</p>
    </td>

    <td class="text-right">
      <div class="flex flex-col items-end gap-1.5">
        <button v-if="isAdmin && canResolve" type="button" class="nbtn-success nbtn-sm" :disabled="busy" data-test="resolvido-aplicar" @click.stop="emit('resolve')">
          <span v-if="busy" class="nbtn-spin" aria-hidden="true" />{{ busy ? 'Aplicando…' : 'Resolvido, aplicar promoção' }}
        </button>
        <button v-if="isAdmin && canBest" type="button" class="nbtn-success nbtn-sm" :disabled="busy" data-test="aplicar-melhor" @click.stop="emit('best')">
          <span v-if="busy" class="nbtn-spin" aria-hidden="true" />{{ busy ? 'Aplicando…' : 'Aplicar melhor oferta' }}
        </button>
        <button v-if="isAdmin && canForce" type="button" class="nbtn-primary nbtn-sm" :disabled="busy" data-test="aplicar-mesmo-assim" @click.stop="emit('force')">
          <span v-if="busy" class="nbtn-spin" aria-hidden="true" />{{ busy ? 'Aplicando…' : 'Aplicar mesmo assim' }}
        </button>
        <button v-if="isAdmin && canDismiss" type="button" class="nbtn-secondary nbtn-sm" :disabled="busy" data-test="ciente" @click.stop="emit('dismiss')">
          Ciente, nada a fazer
        </button>
        <button v-if="isAdmin && canUndo" type="button" class="text-[12px] font-semibold text-ink-2 hover:text-primary hover:underline" :disabled="busy" data-test="desfazer-ciente" @click.stop="emit('undismiss')">
          Voltar a mostrar
        </button>
        <button type="button" class="nbtn-ghost nbtn-sm" :aria-expanded="selected" data-test="linha-detalhes" @click.stop="emit('toggle')">
          {{ selected ? 'Fechar' : 'Detalhes' }}
          <ChevronDownIcon v-if="selected" class="h-4 w-4" aria-hidden="true" /><ChevronRightIcon v-else class="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </td>
  </tr>
</template>

<style scoped>
.row-nested {
  background: color-mix(in srgb, var(--surface-2) 45%, var(--surface));
}
</style>
