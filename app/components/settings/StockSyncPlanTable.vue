<script setup lang="ts">
import { int } from '../../lib/format'
import type { StockPlanRow } from './stockSync'

/** Lista do que muda no estoque dos anúncios (Estoque no anúncio do Mercado Livre). */
defineProps<{ rows: StockPlanRow[]; testId: string }>()
</script>

<template>
  <div class="max-h-72 overflow-y-auto rounded-[10px] border border-line">
    <table class="w-full" :data-test="testId">
      <thead class="sticky top-0 bg-surface"><tr class="text-left text-[12px] text-ink-3"><th class="px-2 py-1 font-medium">Anúncio</th><th class="px-2 py-1 text-right font-medium">No ML</th><th class="px-2 py-1 text-right font-medium">Vai para</th></tr></thead>
      <tbody><tr v-for="p in rows" :key="p.item_id + (p.variation_id ?? '')" class="border-t border-line">
        <td class="px-2 py-1">
          <p class="line-clamp-1 text-ink">{{ p.title }}</p>
          <p class="flex flex-wrap items-center gap-x-1.5 text-[12px] text-ink-3">
            <span>{{ p.item_id }}<template v-if="p.variation_id"> · variação {{ p.variation_id }}</template> · {{ p.sku }}</span>
            <span class="rounded-full px-1.5 text-[11px] font-semibold" :class="p.source === 'erp' ? 'bg-info-soft text-info' : 'bg-accent-soft text-accent'">{{ p.source === 'erp' ? 'ERP' : 'Lunna' }}</span>
            <span v-if="p.paused" class="rounded-full bg-warning-soft px-1.5 text-[11px] font-semibold text-ink">pausado sem estoque{{ p.target > 0 ? ' · volta a ficar ativo' : '' }}</span>
          </p>
        </td>
        <td class="px-2 py-1 text-right" data-numeric>{{ int(p.current) }}</td>
        <td class="px-2 py-1 text-right font-semibold" data-numeric :class="p.target < p.current ? 'text-danger' : 'text-success'">{{ int(p.target) }}</td>
      </tr></tbody>
    </table>
  </div>
</template>
