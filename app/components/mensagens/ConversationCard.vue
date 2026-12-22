<script setup lang="ts">
import { computed, ref } from 'vue'
import QuestionTemplatesMenu from '../perguntas/QuestionTemplatesMenu.vue'
import AiBrands from '../ui/AiBrands.vue'
import { readAsDataUrl } from '../../lib/imageUpload'
import { ATTACH_HINT, attachProblem, MAX_ATTACHMENTS } from '../../lib/messageAttachments'
import { saleLink } from '../../lib/saleLink'
import { useToast } from '../../composables/useToast'
import { apiErrorMessage } from '../../lib/apiErrors'
import { brl, dateTimeShort } from '../../lib/format'
import { useSessionStore } from '../../stores/session'
import type { Conversation } from '../../types/messages'
import type { QuestionTemplate } from '../../types/questions'

/**
 * Uma conversa de pós-venda (pedido do usuário em 08/11/2026): as mensagens com o comprador, o campo de resposta (até
 * 350 caracteres, regra do Mercado Livre), "Respostas padrão" (mesmo sistema das Perguntas) e "Enviar mensagem"
 * (com confirmação). Conversa bloqueada pelo ML (pedido cancelado, reclamação, prazo) mostra o motivo e não envia.
 */
const props = defineProps<{ conversation: Conversation; templates: QuestionTemplate[] }>()
const emit = defineEmits<{ sent: [c: Conversation]; templatesChanged: []; deleted: [pack: number] }>()

const { $api } = useNuxtApp()
const session = useSessionStore()
const toast = useToast()

const text = ref('')
const confirming = ref(false)
const sending = ref(false)
const expanded = ref(false)
const max = computed(() => props.conversation.max_length || 350)
const tooLong = computed(() => text.value.length > max.value)
const confirmingDelete = ref(false)
const deleting = ref(false)

/** Exclui a conversa do Lunna (o ML não apaga mensagens de pós-venda); volta se o comprador escrever de novo. */
async function remove() {
  deleting.value = true
  try {
    const res = await $api<{ message: string }>(`/api/messages/${props.conversation.pack_id}`, {
      method: 'DELETE', query: { account_id: session.selectedAccountId }
    })
    toast.success(res.message)
    emit('deleted', props.conversation.pack_id)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível excluir a conversa.'))
  } finally {
    deleting.value = false
    confirmingDelete.value = false
  }
}
// "Sugerir resposta com IA" (21/12/2026): lê a conversa inteira, a venda, o envio e o produto; o texto vem para o campo
const suggesting = ref(false)
const suggestion = ref<{ sources: string[]; confidence: string | null; too_long: boolean } | null>(null)
async function suggest() {
  suggesting.value = true
  try {
    const res = await $api<{ answer: string; sources: string[]; confidence: string | null; too_long: boolean }>(`/api/messages/${props.conversation.pack_id}/suggest`, {
      method: 'POST', query: { account_id: session.selectedAccountId }
    })
    text.value = res.answer
    suggestion.value = res
  } catch (err) {
    toast.error(apiErrorMessage(err, 'A IA não conseguiu sugerir agora.'))
  } finally {
    suggesting.value = false
  }
}

// anexos (21/12/2026): sobem ao Mercado Livre ao escolher e vão junto da mensagem ao enviar
const files = ref<{ id: string; name: string; size: number }[]>([])
const uploading = ref(false)
async function attach(ev: Event) {
  const input = ev.target as HTMLInputElement
  const picked = Array.from(input.files ?? [])
  input.value = ''
  uploading.value = true
  try {
    for (const f of picked) {
      const problem = attachProblem(f, files.value.length)
      if (problem) { toast.error(problem); continue }
      try {
        const res = await $api<{ id: string; name: string; size: number }>(`/api/messages/${props.conversation.pack_id}/attachments`, {
          method: 'POST', query: { account_id: session.selectedAccountId }, body: { data: await readAsDataUrl(f), name: f.name }
        })
        files.value = [...files.value, res]
      } catch (err) { toast.error(apiErrorMessage(err, `Não foi possível anexar ${f.name}.`)) }
    }
  } finally { uploading.value = false }
}
const removeFile = (id: string) => { files.value = files.value.filter((f) => f.id !== id) }
const kb = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.max(1, Math.round(n / 1024))} KB`)

const shown = computed(() => (expanded.value ? props.conversation.messages : props.conversation.messages.slice(-4)))

async function send() {
  sending.value = true
  try {
    const res = await $api<{ message: string; conversation: Conversation }>(`/api/messages/${props.conversation.pack_id}/send`, {
      method: 'POST', query: { account_id: session.selectedAccountId }, body: { text: text.value.trim(), confirm: true, attachments: files.value.map((f) => ({ id: f.id, name: f.name })) }
    })
    toast.success(res.message)
    text.value = ''
    files.value = []
    suggestion.value = null
    emit('sent', res.conversation)
  } catch (err) {
    toast.error(apiErrorMessage(err, 'O Mercado Livre não aceitou a mensagem.'))
  } finally {
    sending.value = false
    confirming.value = false
  }
}
</script>

<template>
  <article class="card space-y-3 p-4 text-[13px]" data-test="conversa">
    <header class="flex flex-wrap items-start gap-3">
      <div class="min-w-0 flex-1">
        <p class="font-medium text-ink">
          {{ conversation.buyer?.name || conversation.buyer?.nickname || `Comprador ${conversation.buyer_id ?? ''}` }}
          <span v-if="conversation.buyer?.nickname && conversation.buyer?.name" class="font-normal text-ink-3">· {{ conversation.buyer.nickname }}</span>
        </p>
        <p class="text-ink-3">
          <a v-if="conversation.order" :href="saleLink(conversation.order.order_id)" target="_blank" rel="noopener" class="btn-link p-0" title="Abrir a venda no Lunna, em outra guia" data-test="conversa-venda">Venda #{{ conversation.order.order_id }}</a>
          <template v-else>Venda #{{ conversation.pack_id }}</template>
          <template v-if="conversation.order"> · {{ dateTimeShort(conversation.order.date) }} · {{ brl(conversation.order.total) }}</template>
          <template v-if="conversation.buyer?.city"> · <span data-test="conversa-cidade">{{ conversation.buyer.city }}</span></template>
        </p>
        <p v-if="conversation.order?.items.length" class="truncate text-ink-2" :title="conversation.order.items.map((i) => i.title).join(' · ')">
          {{ conversation.order.items.map((i) => `${i.quantity}× ${i.title}`).join(' · ') }}
        </p>
      </div>
      <div class="flex shrink-0 flex-col items-end gap-1">
        <span v-if="conversation.awaiting" class="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-semibold text-warning">Aguardando você</span>
        <span v-else class="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">Respondida</span>
        <span v-if="!conversation.can_send" class="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-semibold text-danger">Bloqueada: {{ conversation.block_reason }}</span>
        <span v-if="conversation.claim_ids.length" class="text-[11px] text-ink-3">tem reclamação (veja em Reclamações)</span>
        <button v-if="!confirmingDelete" type="button" class="btn-link text-[12px] text-danger" data-test="conversa-excluir" @click="confirmingDelete = true">Excluir conversa</button>
        <span v-else class="flex flex-wrap items-center justify-end gap-2 text-[12px]">
          <span class="text-ink">Sai da lista do Lunna (o ML não apaga mensagens). Volta se o comprador escrever de novo.</span>
          <button type="button" class="btn-danger h-7 px-2 text-[11px]" :disabled="deleting" data-test="conversa-excluir-confirmar" @click="remove">{{ deleting ? 'Excluindo…' : 'Sim, excluir' }}</button>
          <button type="button" class="btn-secondary h-7 px-2 text-[11px]" :disabled="deleting" @click="confirmingDelete = false">Cancelar</button>
        </span>
      </div>
    </header>

    <div class="space-y-2 rounded-card bg-surface-2 p-3" data-test="conversa-mensagens">
      <button v-if="conversation.messages.length > 4 && !expanded" type="button" class="btn-link text-[12px]" @click="expanded = true">
        Ver as {{ conversation.messages.length - 4 }} mensagens anteriores
      </button>
      <div v-for="m in shown" :key="m.id" class="flex" :class="m.mine ? 'justify-end' : 'justify-start'">
        <div class="max-w-[80%] rounded-card px-3 py-2" :class="m.mine ? 'bg-primary text-white' : m.from === 'mercado_livre' ? 'border border-line bg-warning-soft text-ink' : 'bg-surface text-ink'">
          <p class="whitespace-pre-line break-words">{{ m.text }}</p>
          <p v-if="m.attachments?.length" class="mt-1 text-[11px] opacity-80">📎 {{ m.attachments.map((a) => a.original_filename || a.filename).join(', ') }}</p>
          <p class="mt-1 text-[10px] opacity-70">{{ m.mine ? 'Você' : m.from === 'mercado_livre' ? 'Mercado Livre' : 'Comprador' }} · {{ dateTimeShort(m.date) }}</p>
        </div>
      </div>
    </div>

    <template v-if="conversation.can_send">
      <div>
        <textarea v-model="text" rows="2" class="input w-full py-2" :maxlength="max + 50" placeholder="Escreva a mensagem ou aplique uma resposta padrão" data-test="conversa-resposta" />
        <p class="mt-1 text-[11px]" :class="tooLong ? 'text-danger' : 'text-ink-3'" data-numeric>{{ text.length }}/{{ max }} (limite do Mercado Livre)</p>
        <p v-if="suggestion" class="mt-1 text-[11px] text-ink-3" data-test="conversa-sugestao-info">
          Sugestão da IA com base na conversa inteira, na venda e no produto<template v-if="suggestion.confidence"> · confiança {{ suggestion.confidence }}</template>. Confira antes de enviar.
          <template v-if="suggestion.too_long"> Passou do limite: encurte antes de enviar.</template>
        </p>
      </div>
      <div class="space-y-1" data-test="conversa-anexos">
        <div class="flex flex-wrap items-center gap-2">
          <label v-if="session.isAdmin && files.length < MAX_ATTACHMENTS" class="btn-secondary h-8 cursor-pointer px-3 text-[12px]" :class="{ 'pointer-events-none opacity-50': uploading }">
            {{ uploading ? 'Anexando…' : 'Anexar arquivo' }}
            <input type="file" accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf" multiple class="hidden" :disabled="uploading" data-test="conversa-anexar" @change="attach" />
          </label>
          <span v-for="f in files" :key="f.id" class="inline-flex items-center gap-1 rounded-full border border-line bg-surface px-2 py-0.5 text-[12px]" data-test="conversa-anexo">
            📎 {{ f.name }} <span class="text-ink-3">{{ kb(f.size) }}</span>
            <button type="button" class="text-ink-3 hover:text-danger" :aria-label="`Tirar ${f.name}`" @click="removeFile(f.id)">✕</button>
          </span>
        </div>
        <p class="text-[11px] text-ink-3" data-test="conversa-anexos-regra">{{ ATTACH_HINT }}</p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <QuestionTemplatesMenu kind="mensagem" :templates="templates" can-apply :draft="text" @apply="(t) => (text = t.body)" @changed="emit('templatesChanged')" />
        <button type="button" class="btn-secondary h-9" :disabled="suggesting" title="A IA lê a conversa inteira, a venda e o produto e sugere a resposta; nada é enviado sem você" data-test="conversa-sugerir" @click="suggest">
          {{ suggesting ? 'Escrevendo…' : 'Sugerir resposta com IA' }}
        </button>
        <AiBrands use="text" />
        <template v-if="!confirming">
          <button type="button" class="btn-primary h-9" :disabled="!text.trim() || tooLong || !session.isAdmin" data-test="conversa-enviar" @click="confirming = true">Enviar mensagem</button>
          <span v-if="!session.isAdmin" class="text-[12px] text-ink-3">Só administradores enviam mensagens no Mercado Livre.</span>
        </template>
        <template v-else>
          <span class="text-ink">A mensagem vai para o comprador agora. Confirmar?</span>
          <button type="button" class="btn-primary h-9" :disabled="sending" data-test="conversa-confirmar" @click="send">{{ sending ? 'Enviando…' : 'Sim, enviar' }}</button>
          <button type="button" class="btn-secondary h-9" :disabled="sending" @click="confirming = false">Cancelar</button>
        </template>
      </div>
    </template>
  </article>
</template>
