<script setup lang="ts">
import { ExclamationTriangleIcon } from '@heroicons/vue/24/outline'
import { computed, onMounted, ref } from 'vue'
import { brl } from '../../../lib/format'
import { LISTING_TYPE_LABELS, type PublicationData, type Slot } from '../../../lib/catalogPublications'

/** Confirmação antes de publicar no Mercado Livre: resume o que vai ser criado (30/11/2026). */
const props = defineProps<{ data: PublicationData; slots: Slot[]; account: string; userProducts: boolean; publishing?: boolean }>()
const emit = defineEmits<{ confirm: []; cancel: [] }>()

const variations = computed(() => props.slots.length > 1 || props.slots[0]?.name)
const items = computed(() => props.data.listings.length * (props.userProducts || !variations.value ? props.slots.length : 1))
const promo = computed(() => props.data.promotion)
const pct = (n: number | null | undefined) => (n === null || n === undefined ? null : `${String(n).replace('.', ',')}%`)
const limits = computed(() => {
  const p = promo.value
  if (p.mode === 'price') return p.min_price || p.max_price ? `valor mínimo ${p.min_price ? brl(p.min_price) : '—'} e máximo ${p.max_price ? brl(p.max_price) : '—'}` : 'margem padrão do Lunna'
  return p.min_margin_pct !== null || p.max_margin_pct !== null ? `margem mínima ${pct(p.min_margin_pct) ?? 'padrão'} e máxima ${pct(p.max_margin_pct) ?? 'padrão'}` : 'margem padrão do Lunna'
})
const cancelBtn = ref<HTMLButtonElement | null>(null)
onMounted(() => cancelBtn.value?.focus())
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" @keydown.esc="emit('cancel')" @click.self="emit('cancel')">
    <div class="card max-h-[90vh] w-full max-w-3xl space-y-4 overflow-y-auto p-5" role="dialog" aria-modal="true" aria-labelledby="publicar-titulo" data-test="publicar-confirmacao">
      <div class="flex items-center gap-3">
        <img src="/logistica/ml-oval.png" alt="" class="h-8 w-auto" />
        <div>
          <h2 id="publicar-titulo" class="text-[17px] font-semibold text-ink">Publicar no Mercado Livre</h2>
          <p class="text-[13px] text-ink-2">Conta {{ account }} · {{ data.category?.path || data.category?.name }}</p>
        </div>
      </div>

      <p class="text-[14px] text-ink">
        Serão criados <strong>{{ data.listings.length }} {{ data.listings.length === 1 ? 'anúncio' : 'anúncios' }}</strong>
        <template v-if="variations"> com {{ slots.length }} variações cada</template>
        ({{ items }} {{ items === 1 ? 'item' : 'itens' }} no Mercado Livre{{ userProducts && variations ? ', um por variação, como pede o modelo atual do ML' : '' }}).
      </p>

      <table class="w-full text-[13px]">
        <thead><tr class="border-b border-line text-left text-ink-3"><th class="py-1 pr-2">#</th><th class="py-1 pr-2">Título</th><th class="py-1 pr-2">Tipo</th><th class="py-1 pr-2 text-right">Preço</th></tr></thead>
        <tbody>
          <tr v-for="(l, i) in data.listings" :key="l.key" class="border-b border-line">
            <td class="py-1 pr-2 text-ink-3">{{ i + 1 }}</td><td class="py-1 pr-2">{{ l.title }}</td><td class="py-1 pr-2">{{ LISTING_TYPE_LABELS[l.type] }}</td>
            <td class="py-1 pr-2 text-right">{{ brl(l.price) }}</td>
          </tr>
        </tbody>
      </table>

      <ul class="list-disc space-y-1 pl-5 text-[13px] text-ink-2">
        <li>Fotos escolhidas em "Fotos do anúncio", na ordem definida (a primeira é a capa), SKU, EAN e estoque do Lunna de cada variação.</li>
        <li>Envio: {{ data.shipping.free ? 'frete grátis' : 'frete pago pelo comprador' }}{{ data.shipping.flex ? ' · Flex' : '' }}{{ data.shipping.pickup ? ' · retirada' : '' }}.
          Garantia: {{ data.warranty.type === 'sem' ? 'sem garantia' : `${data.warranty.type === 'fabrica' ? 'de fábrica' : 'do vendedor'}, ${data.warranty.time} ${data.warranty.unit}` }}.</li>
        <li v-if="promo.no_automation">Promoção: anúncios marcados como "Não automatizar" na seção Promoções.</li>
        <li v-else>Promoção pela rotina da seção Promoções, com {{ limits }}.</li>
      </ul>

      <p class="flex items-start gap-2 rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink">
        <ExclamationTriangleIcon class="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
        Os anúncios ficam ativos no Mercado Livre assim que o ML aprovar. Para tirar do ar depois, pause ou finalize o anúncio no Mercado Livre.
      </p>

      <div class="flex justify-end gap-2">
        <button ref="cancelBtn" type="button" class="btn-secondary h-10" :disabled="publishing" data-test="publicar-cancelar" @click="emit('cancel')">Cancelar</button>
        <button type="button" class="btn-primary h-10" :disabled="publishing" data-test="publicar-confirmar" @click="emit('confirm')">{{ publishing ? 'Enviando…' : 'Publicar no Mercado Livre' }}</button>
      </div>
    </div>
  </div>
</template>
