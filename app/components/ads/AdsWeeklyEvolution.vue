<script setup lang="ts">
import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/vue/24/outline'
import { computed, ref } from 'vue'
import { brl, int, num, pct } from '../../lib/format'
import type { AdsWeekly, AdsWeeklyCell, AdsWeeklyRow } from '../../types/ads'

/**
 * Evolução semanal da campanha (27/12/2026): 4 semanas de 7 dias até hoje e o total de 28 dias, para a campanha
 * inteira e para cada anúncio dela (agrupado pelo anúncio pai). Todos os números vêm prontos da API
 * (`GET /api/ads/campaigns/:id/weekly`); aqui só se formata e se pinta o fundo conforme o investimento.
 */
const props = defineProps<{ data: AdsWeekly | null; loading: boolean; error: string }>()

const opened = ref<Record<string, boolean>>({})
const showIdle = ref(false)

function hasActivity(r: AdsWeeklyRow): boolean {
  return r.total.cost > 0 || r.total.total_amount > 0
}
const activeRows = computed(() => props.data?.rows.filter(hasActivity) ?? [])
const idleRows = computed(() => props.data?.rows.filter((r) => !hasActivity(r)) ?? [])

type Line = { row: AdsWeeklyRow; key: string; child: boolean }
const lines = computed<Line[]>(() => [...activeRows.value, ...(showIdle.value ? idleRows.value : [])].flatMap((row) => {
  const own = { row, key: row.key, child: false }
  if (!row.group || !opened.value[row.key]) return [own]
  return [own, ...row.variations.map((v) => ({ row: v, key: `${row.key}/${v.key}`, child: true }))]
}))

function toggle(row: AdsWeeklyRow) {
  opened.value = { ...opened.value, [row.key]: !opened.value[row.key] }
}

function dmy(iso: string): string {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${(y ?? '').slice(2)}`
}

// Fundo do azul claro ao forte conforme o investimento da semana, em relação à maior semana da mesma linha.
function heat(cells: AdsWeeklyCell[], cell: AdsWeeklyCell): Record<string, string> {
  const max = Math.max(0, ...cells.map((c) => c.cost))
  if (max <= 0 || cell.cost <= 0) return {}
  const alpha = 0.08 + (cell.cost / max) * 0.5
  return { backgroundColor: `rgba(59, 130, 246, ${alpha.toFixed(2)})` }
}
const TOTAL_BG = { backgroundColor: 'rgba(59, 130, 246, 0.35)' }

function roas(v: number | null): string {
  return v === null ? '—' : `${num(v, 2)}x`
}
</script>

<template>
  <div class="card mt-4 overflow-hidden" data-test="ads-weekly">
    <div class="flex flex-wrap items-baseline justify-between gap-2 border-b border-line px-4 py-3">
      <p class="font-semibold text-ink">Evolução semanal</p>
      <p class="text-[12px] text-ink-3">
        Investimento em Ads a cada 7 dias, terminando hoje (não depende do período escolhido no topo). TACOS = investimento ÷ faturamento total do anúncio (Ads + orgânico), pelas vendas reais.
      </p>
    </div>

    <div v-if="loading && !data" class="space-y-2 p-4">
      <div v-for="i in 3" :key="i" class="h-10 animate-pulse rounded bg-surface-2" />
    </div>
    <p v-else-if="error" class="p-4 text-[13px] text-danger" role="alert">{{ error }}</p>

    <template v-else-if="data">
      <p v-if="data.days_missing > 0" class="border-b border-line bg-warning-soft px-4 py-2 text-[12px] text-warning" role="status">
        {{ data.days_missing }} {{ data.days_missing === 1 ? 'dia das 4 semanas ainda não foi lido' : 'dias das 4 semanas ainda não foram lidos' }} por anúncio; os números dos anúncios podem estar incompletos.
      </p>
      <p v-if="!data.tacos_available" class="border-b border-line px-4 py-2 text-[12px] text-ink-3">Sem pedidos lidos nessas semanas: o TACOS fica "—".</p>

      <table class="w-full table-fixed border-collapse text-[11px]">
        <thead>
          <tr class="border-b border-line text-ink-2">
            <th class="w-[24%] px-2 py-2 text-left font-semibold max-xl:w-[20%]" scope="col">Anúncio</th>
            <th class="w-[8%] px-2 py-2 text-left font-semibold max-xl:hidden" scope="col">Conta</th>
            <th v-for="w in data.weeks" :key="w.label" class="w-[13.6%] px-1 py-2 text-center font-semibold" scope="col" data-test="weekly-week-head">
              <span class="block uppercase">{{ w.label }}</span>
              <span class="block font-normal text-ink-3">{{ dmy(w.from) }} - {{ dmy(w.to) }}</span>
            </th>
            <th class="w-[13.6%] px-1 py-2 text-center font-semibold" scope="col">
              <span class="block uppercase">Total {{ data.total.label }}</span>
              <span class="block font-normal text-ink-3">{{ dmy(data.total.from) }} - {{ dmy(data.total.to) }}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr class="border-b-2 border-line bg-surface-2 font-semibold" data-test="weekly-campaign-row">
            <td class="px-2 py-2 align-middle">
              <p class="text-[12px] text-ink">Campanha inteira</p>
              <p class="truncate font-normal text-ink-3" :title="data.campaign.name">{{ data.campaign.name }}</p>
            </td>
            <td class="px-2 py-2 align-middle font-normal text-ink-2 max-xl:hidden">{{ data.account }}</td>
            <td v-for="(c, i) in data.summary.weeks" :key="i" class="px-1 py-1.5 text-center align-middle" :style="heat(data.summary.weeks, c)" data-test="weekly-cell">
              <span class="block text-[12px] font-semibold text-ink" data-numeric>
                {{ brl(c.cost) }}
                <span v-if="c.trend === 'up'" title="Subiu em relação à semana anterior" data-test="weekly-up">↑</span>
                <span v-else-if="c.trend === 'down'" title="Caiu em relação à semana anterior" data-test="weekly-down">↓</span>
              </span>
              <span class="block font-normal" data-numeric>Vendas Ads: {{ brl(c.total_amount) }}</span>
              <span class="block font-normal" data-numeric>ACOS: {{ pct(c.acos) }}</span>
              <span class="block font-normal" data-numeric>ROAS: {{ roas(c.roas) }}</span>
              <span class="block font-normal" data-numeric data-test="weekly-tacos">TACOS: {{ pct(c.tacos) }}</span>
            </td>
            <td class="px-1 py-1.5 text-center align-middle" :style="TOTAL_BG" data-test="weekly-total">
              <span class="block text-[12px] font-semibold text-ink" data-numeric>{{ brl(data.summary.total.cost) }}</span>
              <span class="block font-normal" data-numeric>Vendas Ads: {{ brl(data.summary.total.total_amount) }}</span>
              <span class="block font-normal" data-numeric>ACOS: {{ pct(data.summary.total.acos) }}</span>
              <span class="block font-normal" data-numeric>ROAS: {{ roas(data.summary.total.roas) }}</span>
              <span class="block font-normal" data-numeric>TACOS: {{ pct(data.summary.total.tacos) }}</span>
            </td>
          </tr>

          <tr v-for="line in lines" :key="line.key" class="border-b border-line" :class="line.child ? 'bg-surface-2/60' : ''" :data-test="line.child ? 'weekly-variation-row' : 'weekly-row'">
            <td class="px-2 py-2 align-middle">
              <div class="flex items-center gap-2" :class="line.child ? 'pl-6' : ''">
                <button
                  v-if="line.row.group && !line.child"
                  type="button"
                  class="shrink-0 rounded p-0.5 text-ink-2 hover:bg-surface-2 hover:text-ink"
                  :aria-expanded="!!opened[line.row.key]"
                  :aria-label="opened[line.row.key] ? 'Fechar as variações' : 'Ver as variações'"
                  data-test="weekly-toggle"
                  @click="toggle(line.row)"
                >
                  <ChevronDownIcon v-if="opened[line.row.key]" class="h-4 w-4" aria-hidden="true" />
                  <ChevronRightIcon v-else class="h-4 w-4" aria-hidden="true" />
                </button>
                <img v-if="line.row.thumbnail" :src="line.row.thumbnail" alt="" class="shrink-0 rounded object-cover max-lg:hidden" :class="line.child ? 'h-8 w-8' : 'h-11 w-11'" loading="lazy" />
                <div class="min-w-0">
                  <template v-if="line.row.group">
                    <p class="truncate text-[12px] font-semibold text-ink" :title="line.row.title ?? ''">{{ line.row.title }}</p>
                    <button type="button" class="font-semibold text-primary hover:underline" @click="toggle(line.row)">{{ int(line.row.variations_count) }} variações</button>
                  </template>
                  <template v-else>
                    <p class="truncate text-[12px] font-semibold text-ink">
                      <a :href="line.row.permalink ?? '#'" target="_blank" rel="noopener" class="hover:underline">{{ line.row.item_id }}</a>
                      <span v-if="line.row.skus.length" class="font-normal text-ink-3" :title="line.row.skus.join(', ')"> | SKU: {{ line.row.skus.join(', ') }}</span>
                    </p>
                    <p class="truncate text-ink-2" :title="line.row.title ?? ''">{{ line.row.title }}</p>
                  </template>
                  <p v-if="!line.row.in_campaign" class="text-ink-3">Hoje fora desta campanha</p>
                </div>
              </div>
            </td>
            <td class="px-2 py-2 align-middle text-ink-2 max-xl:hidden">{{ data.account }}</td>
            <td v-for="(c, i) in line.row.weeks" :key="i" class="px-1 py-1.5 text-center align-middle" :style="heat(line.row.weeks, c)">
              <span class="block text-[12px] font-semibold text-ink" data-numeric>
                {{ brl(c.cost) }}
                <span v-if="c.trend === 'up'" title="Subiu em relação à semana anterior">↑</span>
                <span v-else-if="c.trend === 'down'" title="Caiu em relação à semana anterior">↓</span>
              </span>
              <span class="block" data-numeric>Vendas Ads: {{ brl(c.total_amount) }}</span>
              <span class="block" data-numeric>ACOS: {{ pct(c.acos) }}</span>
              <span class="block" data-numeric>ROAS: {{ roas(c.roas) }}</span>
              <span class="block" data-numeric>TACOS: {{ pct(c.tacos) }}</span>
            </td>
            <td class="px-1 py-1.5 text-center align-middle" :style="TOTAL_BG">
              <span class="block text-[12px] font-semibold text-ink" data-numeric>{{ brl(line.row.total.cost) }}</span>
              <span class="block" data-numeric>Vendas Ads: {{ brl(line.row.total.total_amount) }}</span>
              <span class="block" data-numeric>ACOS: {{ pct(line.row.total.acos) }}</span>
              <span class="block" data-numeric>ROAS: {{ roas(line.row.total.roas) }}</span>
              <span class="block" data-numeric>TACOS: {{ pct(line.row.total.tacos) }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="idleRows.length" class="border-t border-line px-4 py-2 text-[12px]">
        <button type="button" class="btn-link" data-test="weekly-idle" @click="showIdle = !showIdle">
          {{ showIdle ? 'Esconder' : 'Mostrar' }} {{ int(idleRows.length) }} {{ idleRows.length === 1 ? 'anúncio' : 'anúncios' }} sem investimento nem vendas por Ads nas 4 semanas
        </button>
      </div>
    </template>
  </div>
</template>
