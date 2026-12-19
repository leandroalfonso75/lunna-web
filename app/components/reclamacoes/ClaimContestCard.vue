<script setup lang="ts">
import AiBrands from '../ui/AiBrands.vue'
import LogisticBadge from '../ui/LogisticBadge.vue'
import { ClipboardDocumentIcon, ClockIcon, SparklesIcon } from '@heroicons/vue/24/outline'
import { computed, ref, watch } from 'vue'
import { dateShort } from '../../lib/format'
import type { ContestClaim, ContestStatus } from '../../types/claims'

/**
 * Cartão do assistente de contestação: grupo e força do argumento, prazo dos 60 dias, provas reunidas dos dados do
 * ML e o texto sugerido (editável) para o vendedor colar na contestação no Mercado Livre. O Lunna não envia nada:
 * só guarda o andamento (pendente/contestada/aceita/negada) e o texto usado.
 */
const props = defineProps<{ claim: ContestClaim; canEdit: boolean; saving: boolean; regenerating?: boolean }>()
const emit = defineEmits<{ save: [claimId: number, status: ContestStatus, text: string]; regenerate: [claimId: number] }>()

const saved = () => props.claim.contest.text || props.claim.draft
const text = ref(saved())
const status = ref<ContestStatus>(props.claim.contest.status)
watch(() => props.claim.contest, (c) => { status.value = c.status })
// texto novo da IA: troca o da caixa (se o usuário não estava editando)
watch(() => props.claim.draft, (d, old) => { if (!props.claim.contest.text && text.value === old) text.value = d })
const edited = computed(() => text.value !== saved())
const copied = ref(false)

const STATUS_LABEL: Record<ContestStatus, string> = {
  pendente: 'Pendente', contestada: 'Contestada (aguardando o ML)', aceita: 'Aceita pelo ML', negada: 'Negada pelo ML'
}
// Situação na guia Contestadas: azul = aceita, vermelho = negada, âmbar = aguardando o ML (pedido de 04/11/2026)
const SITUATION: Record<ContestStatus, string> = {
  pendente: 'border-line bg-surface-2 text-ink-2',
  contestada: 'border-amber-500 bg-amber-100 text-amber-800',
  aceita: 'border-blue-600 bg-blue-100 text-blue-800',
  negada: 'border-danger bg-danger-soft text-danger'
}
const contested = computed(() => props.claim.contest.status !== 'pendente')
const STRENGTH: Record<string, string> = { alta: 'pill-success', média: 'pill-warning', baixa: 'pill-neutral' }
const urgency = computed(() => {
  if (props.claim.days_left <= 3) return 'border-danger bg-danger-soft text-danger'
  if (props.claim.days_left <= 7) return 'border-warning bg-warning-soft text-warning'
  return 'border-line bg-surface-2 text-ink-2'
})
const daysText = computed(() => {
  const d = props.claim.days_left
  if (d <= 0) return 'último dia para contestar'
  return `${d} dia${d === 1 ? '' : 's'} para contestar`
})

async function copy() {
  try {
    await navigator.clipboard.writeText(text.value)
    copied.value = true
    setTimeout(() => { copied.value = false }, 2000)
  } catch {
    copied.value = false
  }
}
function restore() { text.value = props.claim.draft }
function save(next?: ContestStatus) {
  if (next) status.value = next
  emit('save', props.claim.claim_id, status.value, text.value)
}
</script>

<template>
  <article class="card overflow-hidden" data-test="contestar-cartao">
    <header class="flex flex-wrap items-start gap-3 border-b border-line p-3">
      <div class="min-w-0 flex-1">
        <p class="flex flex-wrap items-center gap-2">
          <span class="rounded-full bg-primary px-2 py-0.5 text-[11px] font-bold uppercase text-white" data-test="contestar-grupo">{{ claim.group_label }}</span>
          <span class="pill" :class="STRENGTH[claim.strength] ?? 'pill-neutral'">argumento {{ claim.strength }}</span>
          <span class="text-[12px] text-ink-3">#{{ claim.claim_id }} · aberta em {{ dateShort(claim.opened_at) }}</span>
        </p>
        <p class="truncate text-[13px] text-ink" :title="claim.title ?? ''">{{ claim.title ?? 'Venda fora do Lunna' }}</p>
        <p class="text-[12px] text-ink-3">
          <template v-if="claim.order_id">Venda #{{ claim.order_id }} · </template>{{ claim.sku ?? 'sem SKU' }}<template v-if="claim.logistic"> · <LogisticBadge :label="claim.logistic" /></template> · motivo: {{ claim.reason }}
        </p>
      </div>
      <div v-if="!contested" class="rounded-card border px-3 py-1.5 text-right" :class="urgency" data-test="contestar-prazo">
        <p class="flex items-center justify-end gap-1 text-[13px] font-bold"><ClockIcon class="h-4 w-4" aria-hidden="true" />{{ daysText }}</p>
        <p class="text-[11px]">até {{ dateShort(claim.deadline) }}</p>
      </div>
    </header>

    <p v-if="claim.open_with_mediator && !contested" class="mx-3 mt-3 rounded-card bg-warning-soft p-2 text-[12px] text-warning">
      A mediação ainda está aberta. O Mercado Livre costuma analisar a contestação depois que ela termina; conteste quando encerrar, ainda dentro do prazo.
    </p>

    <div class="grid gap-3 p-3 md:grid-cols-2">
      <div class="text-[12px]">
        <p class="mb-1 font-semibold text-ink">Provas reunidas</p>
        <ul class="list-disc space-y-0.5 pl-4 text-ink-2" data-test="contestar-provas">
          <li v-for="(e, i) in claim.evidence" :key="i">{{ e }}</li>
        </ul>
      </div>
      <div class="space-y-2 text-[12px]">
        <p class="flex items-center gap-2 font-semibold text-ink">
          Texto sugerido <span class="font-normal text-ink-3">(revise antes de usar)</span>
          <button v-if="text !== claim.draft" type="button" class="btn-link ml-auto text-[11px]" @click="restore">Voltar ao sugerido</button>
        </p>
        <p v-if="claim.model && !contested" class="rounded-card border border-blue-600 bg-blue-100 px-2 py-1 text-[11px] text-blue-800" data-test="contestar-modelo">
          Texto baseado na contestação <strong>aceita pelo ML</strong> #{{ claim.model.claim_id }}
          (mesmo grupo e motivo), ajustado aos fatos deste caso.
          <button v-if="claim.generic_draft && text !== claim.generic_draft" type="button" class="btn-link text-[11px]" @click="text = claim.generic_draft!">Usar o texto padrão</button>
        </p>
        <div v-if="claim.model && !contested" class="rounded-card border border-warning bg-warning-soft px-2 py-1 text-[11px] text-ink" data-test="contestar-peculiaridades">
          <p class="font-semibold">Peculiaridades deste caso (revise o texto)</p>
          <ul v-if="claim.model.peculiarities?.length" class="list-disc pl-4">
            <li v-for="(n, i) in claim.model.peculiarities" :key="i">{{ n }}</li>
          </ul>
          <p v-else>Os fatos que o Lunna compara são iguais aos do caso-modelo. Confira mesmo assim o relato do comprador e as provas ao lado.</p>
        </div>
        <div v-if="claim.ai && !contested" class="rounded-card border border-primary/40 bg-surface-2 px-2 py-1 text-[11px] text-ink-2" data-test="contestar-ia">
          <p><SparklesIcon class="inline h-3.5 w-3.5 text-primary" aria-hidden="true" /> Escrita pela IA lendo o relato e todas as mensagens da reclamação.</p>
          <p v-if="claim.ai.argument"><strong>Argumento:</strong> {{ claim.ai.argument }}</p>
          <p v-if="claim.ai.attach.length"><strong>Anexe no ML, se tiver:</strong> {{ claim.ai.attach.join(' · ') }}</p>
          <p v-if="claim.ai.weak_points.length" class="text-warning"><strong>Pontos fracos:</strong> {{ claim.ai.weak_points.join(' · ') }}</p>
        </div>
        <textarea v-model="text" class="input h-[260px] w-full resize-y py-2 text-[12px] leading-relaxed" data-test="contestar-texto" />
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="btn-secondary h-8" data-test="contestar-copiar" @click="copy">
            <ClipboardDocumentIcon class="h-4 w-4" aria-hidden="true" /> {{ copied ? 'Copiado!' : 'Copiar texto' }}
          </button>
          <button v-if="!contested" type="button" class="btn-secondary h-8" :disabled="regenerating" data-test="contestar-ia-refazer" @click="emit('regenerate', claim.claim_id)">
            <SparklesIcon class="h-4 w-4" aria-hidden="true" /> {{ regenerating ? 'Lendo o caso…' : claim.ai ? 'Refazer com IA' : 'Escrever com IA' }}
          </button>
          <AiBrands v-if="!contested" use="text" />
          <a v-if="claim.link" :href="claim.link" target="_blank" rel="noopener" class="btn-link text-[12px]">Abrir a venda no Mercado Livre</a>
        </div>
      </div>
    </div>

    <footer v-if="contested" class="flex flex-wrap items-center gap-3 border-t border-line p-3 text-[12px]" data-test="contestada-situacao">
      <span class="text-[13px] font-semibold text-ink">Situação</span>
      <span class="rounded-card border-2 px-3 py-1 text-[14px] font-bold" :class="SITUATION[claim.contest.status]">{{ STATUS_LABEL[claim.contest.status] }}</span>
      <template v-if="canEdit">
        <label class="ml-2 flex items-center gap-2">
          <span class="text-ink-3">Atualizar</span>
          <select v-model="status" class="input h-8 w-auto" :disabled="saving" data-test="contestar-status">
            <option v-for="(label, k) in STATUS_LABEL" :key="k" :value="k">{{ label }}</option>
          </select>
        </label>
        <button
          type="button"
          class="btn-primary h-8"
          :disabled="saving || (status === claim.contest.status && !edited)"
          data-test="contestar-salvar"
          @click="save()"
        >{{ saving ? 'Salvando…' : 'Salvar' }}</button>
      </template>
      <span v-if="claim.contest.contested_at" class="ml-auto text-ink-3">contestada em {{ dateShort(claim.contest.contested_at) }}<template v-if="claim.contest.user"> por {{ claim.contest.user }}</template></span>
    </footer>
    <footer v-else class="flex flex-wrap items-center gap-2 border-t border-line p-3 text-[12px]">
      <template v-if="canEdit">
        <label class="flex items-center gap-2">
          <span class="text-ink-2">Andamento</span>
          <select v-model="status" class="input h-8 w-auto" :disabled="saving" data-test="contestar-status">
            <option v-for="(label, k) in STATUS_LABEL" :key="k" :value="k">{{ label }}</option>
          </select>
        </label>
        <button
          type="button"
          class="btn-primary h-8"
          :disabled="saving || (status === claim.contest.status && !edited)"
          data-test="contestar-salvar"
          @click="save()"
        >{{ saving ? 'Salvando…' : 'Salvar' }}</button>
        <button v-if="claim.contest.status === 'pendente'" type="button" class="btn-link" :disabled="saving" data-test="contestar-marcar" @click="save('contestada')">Marcar como contestada</button>
      </template>
      <span v-else class="text-ink-3">Só administradores registram o andamento.</span>
      <span v-if="claim.contest.contested_at" class="ml-auto text-ink-3">contestada em {{ dateShort(claim.contest.contested_at) }}<template v-if="claim.contest.user"> por {{ claim.contest.user }}</template></span>
      <span v-else class="ml-auto text-ink-3">O Lunna não envia a contestação: cole o texto no Mercado Livre e registre aqui.</span>
    </footer>
  </article>
</template>
