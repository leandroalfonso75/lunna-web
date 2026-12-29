<script setup lang="ts">
import { ExclamationTriangleIcon, PrinterIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, onMounted, ref } from 'vue'
import { apiErrorMessage } from '../../lib/apiErrors'
import { int } from '../../lib/format'
import type { SalesClient } from '../../lib/salesClient'
import type { LabelContent, LabelFormat, LabelsOutcome, ShippingLabelsPreview } from '../../types/sales'

/**
 * "Gerar etiquetas" (pedido do dono em 28/12/2026), aba Faturado/Declarado. A API relê cada envio no Mercado Livre e diz
 * o que sai (uma etiqueta por envio; as vendas do carrinho dividem a mesma) e o que não sai, com o motivo. No "Gerar", o
 * Lunna baixa um arquivo só com todas (PDF ou ZPL para impressora Zebra) e o ML passa os envios para "etiqueta gerada":
 * as vendas vão para Preparando envio.
 *
 * Contas com DC-e (29/12/2026): o ML manda a DACE junto com cada etiqueta. A janela pergunta "Gerar somente etiqueta de
 * envio" (marcada na primeira vez) ou "Gerar etiqueta e DC-e"; a última escolha fica na conta. Se o Lunna não conseguir
 * separar com segurança, o arquivo vem completo e a janela avisa.
 */
const props = defineProps<{ client: SalesClient; accountId: string; orderIds: number[] }>()
const emit = defineEmits<{ close: [changed: boolean] }>()

const preview = ref<ShippingLabelsPreview | null>(null)
const loading = ref(true)
const loadError = ref('')
const format = ref<LabelFormat>('pdf')
const content = ref<LabelContent>('label')
const outcome = ref<LabelsOutcome | null>(null)
const sending = ref(false)
const sendError = ref('')
const done = ref(false)

onMounted(async () => {
  try {
    preview.value = await props.client.shippingLabelsPreview(props.accountId, props.orderIds)
    if (preview.value.format) format.value = preview.value.format
    if (preview.value.content) content.value = preview.value.content
  } catch (err) {
    loadError.value = apiErrorMessage(err, 'Não foi possível conferir as vendas agora.')
  } finally {
    loading.value = false
  }
})

const carts = computed(() => preview.value?.carts ?? [])
const reprints = computed(() => carts.value.filter((c) => c.reprint).length)

function readText(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result ?? ''))
    reader.onerror = () => reject(reader.error)
    reader.readAsText(blob)
  })
}

/** O erro de um pedido com resposta em arquivo chega como Blob: lê o JSON de dentro. */
async function errorFrom(err: unknown): Promise<string> {
  const data = (err as { data?: unknown })?.data as Blob | undefined
  if (data && typeof data === 'object' && 'size' in data) {
    try {
      const text = typeof data.text === 'function' ? await data.text() : await readText(data)
      const parsed = JSON.parse(text) as { errors?: string[]; blocked?: { order_id: number; reason: string }[] }
      if (parsed.blocked?.length) return parsed.blocked.map((b) => `Venda #${b.order_id}: ${b.reason}`).join(' · ')
      if (parsed.errors?.length) return parsed.errors.join(' ')
    } catch { /* segue para a mensagem padrão */ }
  }
  return apiErrorMessage(err, 'Não foi possível gerar as etiquetas agora.')
}

async function generate() {
  sending.value = true
  sendError.value = ''
  try {
    const dce = preview.value?.dce_option === true
    const { blob, labels } = await props.client.shippingLabels(props.accountId, props.orderIds, format.value, dce ? content.value : undefined)
    outcome.value = labels
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `etiquetas.${format.value === 'pdf' ? 'pdf' : 'zip'}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
    done.value = true
  } catch (err) {
    sendError.value = await errorFrom(err)
  } finally {
    sending.value = false
  }
}

function close() {
  if (sending.value) return
  emit('close', done.value)
}

const cartLabel = (c: ShippingLabelsPreview['carts'][number]) =>
  c.order_ids.length > 1 ? `Carrinho #${c.pack_id ?? c.order_ids[0]} · ${c.order_ids.length} vendas` : `Venda #${c.order_ids[0]}`
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4" data-test="etiquetas-dialog" @click.self="close">
    <div class="panel my-6 w-full max-w-2xl p-5" role="dialog" aria-modal="true" aria-label="Gerar etiquetas">
      <div class="flex items-start justify-between gap-3">
        <div>
          <h2 class="text-[18px] font-bold text-ink">Gerar etiquetas de envio</h2>
          <p class="text-[13px] text-ink-2">{{ int(orderIds.length) }} {{ orderIds.length === 1 ? 'venda' : 'vendas' }}</p>
        </div>
        <button type="button" class="nbtn-ghost nbtn-sm" aria-label="Fechar" :disabled="sending" @click="close"><XMarkIcon class="h-5 w-5" /></button>
      </div>

      <p v-if="loading" class="mt-4 text-[14px] text-ink-2">Conferindo os envios no Mercado Livre…</p>
      <p v-else-if="loadError" class="mt-4 text-[14px] text-danger" role="alert">{{ loadError }}</p>

      <template v-else-if="preview && !preview.ok">
        <p class="mt-4 flex items-center gap-1.5 text-[14px] font-semibold text-ink" data-test="etiquetas-bloqueado">
          <ExclamationTriangleIcon class="h-5 w-5 text-warning" aria-hidden="true" />Há vendas sem etiqueta a gerar agora. Desmarque estas e tente de novo:
        </p>
        <ul class="mt-2 space-y-1 text-[13px]">
          <li v-for="b in preview.blocked" :key="b.order_id" class="text-ink-2" data-test="etiquetas-motivo">Venda #{{ b.order_id }}: {{ b.reason }}</li>
        </ul>
      </template>

      <template v-else-if="preview && done">
        <p class="mt-4 text-[15px] font-semibold text-success" data-test="etiquetas-ok">
          {{ carts.length === 1 ? 'Etiqueta gerada' : `${carts.length} etiquetas geradas` }}: o arquivo foi baixado.
        </p>
        <p v-if="outcome === 'label_only'" class="mt-1 text-[13px] text-ink-2" data-test="etiquetas-sem-dce">Somente as etiquetas de envio, sem a DC-e.</p>
        <p v-else-if="outcome === 'full_fallback'" class="mt-2 rounded-[10px] border border-warning bg-warning-soft px-3 py-2 text-[13px] text-warning" role="alert" data-test="etiquetas-completo">
          Não consegui tirar a DC-e deste arquivo com segurança, então ele foi baixado completo, como veio do Mercado Livre: todas as etiquetas estão nele, junto com a DC-e.
        </p>
        <p class="mt-1 text-[13px] text-ink-2">As vendas passam para Preparando envio em até 5 minutos.</p>
        <div class="mt-4 flex justify-end"><button type="button" class="nbtn-primary nbtn-sm" @click="close">Fechar</button></div>
      </template>

      <template v-else-if="preview">
        <p class="mt-4 text-[14px] text-ink">
          {{ carts.length === 1 ? 'Uma etiqueta' : `${carts.length} etiquetas` }}, uma por envio (as vendas do mesmo carrinho dividem a mesma), num arquivo só.
        </p>
        <ul class="mt-3 space-y-1 text-[13px] text-ink-2">
          <li v-for="c in carts" :key="c.shipping_id" data-test="etiquetas-envio">
            {{ cartLabel(c) }}<span v-if="c.reprint" class="ml-1 pill-warning">reimpressão</span>
          </li>
        </ul>
        <p v-if="reprints" class="mt-2 rounded-[10px] border border-warning bg-warning-soft px-3 py-2 text-[13px] text-warning" data-test="etiquetas-reimpressao">
          {{ reprints === 1 ? '1 envio já teve' : `${reprints} envios já tiveram` }} a etiqueta gerada: será uma reimpressão.
        </p>
        <fieldset class="mt-4">
          <legend class="text-[13px] font-semibold text-ink">Formato</legend>
          <label class="mr-4 inline-flex items-center gap-1.5 text-[13px]"><input v-model="format" type="radio" value="pdf" data-test="etiquetas-pdf" /> PDF (impressora comum)</label>
          <label class="inline-flex items-center gap-1.5 text-[13px]"><input v-model="format" type="radio" value="zpl" data-test="etiquetas-zpl" /> ZPL (impressora Zebra, em .zip)</label>
        </fieldset>
        <fieldset v-if="preview.dce_option" class="mt-4" data-test="etiquetas-conteudo">
          <legend class="text-[13px] font-semibold text-ink">O que gerar</legend>
          <label class="flex items-center gap-1.5 text-[13px]"><input v-model="content" type="radio" value="label" data-test="etiquetas-so-etiqueta" /> Gerar somente etiqueta de envio</label>
          <label class="mt-1 flex items-center gap-1.5 text-[13px]"><input v-model="content" type="radio" value="label_dce" data-test="etiquetas-com-dce" /> Gerar etiqueta e DC-e</label>
        </fieldset>
        <p v-if="sendError" class="mt-3 text-[13px] text-danger" role="alert" data-test="etiquetas-erro">{{ sendError }}</p>
        <div class="mt-4 flex justify-end gap-2">
          <button type="button" class="nbtn-secondary nbtn-sm" :disabled="sending" @click="close">Cancelar</button>
          <button type="button" class="nbtn-primary nbtn-sm inline-flex items-center gap-1" :disabled="sending" data-test="etiquetas-gerar" @click="generate">
            <PrinterIcon class="h-4 w-4" aria-hidden="true" />{{ sending ? 'Gerando…' : carts.length === 1 ? 'Gerar etiqueta' : `Gerar ${carts.length} etiquetas` }}
          </button>
        </div>
      </template>
    </div>
  </div>
</template>
