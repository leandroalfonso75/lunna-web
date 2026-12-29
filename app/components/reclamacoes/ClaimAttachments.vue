<script lang="ts">
/** Arquivos já baixados nesta aba (a mesma foto aparece no cartão e no detalhe): baixa uma vez só. */
const cache = new Map<string, Promise<string | null>>()
</script>

<script setup lang="ts">
import { DocumentTextIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { useSessionStore } from '../../stores/session'
import type { ClaimMessage } from '../../types/claims'

/**
 * Fotos e PDFs anexados numa mensagem da reclamação (29/12/2026). O Lunna busca cada arquivo no Mercado Livre
 * (GET /api/claims/:id/attachments/:filename, com o login do Lunna; o token do ML não chega ao navegador).
 * Foto: miniatura que abre grande ao clicar. PDF e outros: link que abre o arquivo numa nova guia.
 */
const props = defineProps<{ claimId: number; attachments: ClaimMessage['attachments'] }>()

const { $api } = useNuxtApp()
const session = useSessionStore()
const getBlob = $api as unknown as (path: string, options: Record<string, unknown>) => Promise<Blob>

type Attachment = ClaimMessage['attachments'][number]
const files = computed(() => (props.attachments ?? []).filter((a) => a.filename))
const key = (a: Attachment) => a.filename ?? ''
const name = (a: Attachment) => a.original_filename || a.filename || 'anexo'
const isImage = (a: Attachment) => (a.type ? a.type.startsWith('image/') : /\.(jpe?g|png|gif|webp)$/i.test(a.filename ?? ''))

const urls = reactive<Record<string, string | null>>({})
const opening = ref<string | null>(null)
const big = ref<{ url: string; name: string } | null>(null)

function load(a: Attachment): Promise<string | null> {
  const path = `/api/claims/${props.claimId}/attachments/${encodeURIComponent(a.filename ?? '')}`
  const key = `${session.selectedAccountId}:${path}`
  if (!cache.has(key)) {
    const p = getBlob(path, { query: { account_id: session.selectedAccountId }, responseType: 'blob' })
      .then((blob) => URL.createObjectURL(blob))
      .catch(() => { cache.delete(key); return null })
    cache.set(key, p)
  }
  return cache.get(key) ?? Promise.resolve(null)
}

onMounted(() => {
  for (const a of files.value) {
    if (isImage(a)) void load(a).then((u) => { urls[key(a)] = u })
  }
})

async function openFile(a: Attachment) {
  opening.value = key(a)
  const url = urls[key(a)] ?? (await load(a))
  opening.value = null
  if (!url) { urls[key(a)] = null; return }
  if (isImage(a)) big.value = { url, name: name(a) }
  else window.open(url, '_blank', 'noopener')
}

function onKey(e: KeyboardEvent) { if (e.key === 'Escape') big.value = null }
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
</script>

<template>
  <div v-if="files.length" class="mt-1 flex flex-wrap items-center gap-2" data-test="reclamacao-anexos">
    <template v-for="a in files" :key="a.filename">
      <button
        v-if="isImage(a)" type="button" class="h-16 w-16 overflow-hidden rounded border border-line bg-surface-2"
        :title="`${name(a)}: clique para ver grande`" data-test="anexo-foto" @click="openFile(a)"
      >
        <img v-if="urls[key(a)]" :src="urls[key(a)] ?? ''" :alt="name(a)" class="h-full w-full object-cover" />
        <span v-else-if="urls[key(a)] === null" class="block p-1 text-[10px] leading-tight text-ink-3">não carregou</span>
        <span v-else class="block p-1 text-[10px] leading-tight text-ink-3">carregando…</span>
      </button>
      <button
        v-else type="button" class="btn-link inline-flex items-center gap-1 p-0 text-[12px]" :disabled="opening === a.filename"
        :title="`Abrir ${name(a)} numa nova guia`" data-test="anexo-arquivo" @click="openFile(a)"
      >
        <DocumentTextIcon class="h-4 w-4" aria-hidden="true" />{{ opening === a.filename ? 'Abrindo…' : name(a) }}
      </button>
    </template>

    <div v-if="big" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" data-test="anexo-grande" @click.self="big = null">
      <figure class="relative max-h-full max-w-5xl">
        <button type="button" class="absolute -right-2 -top-2 rounded-full bg-surface p-1 text-ink shadow" aria-label="Fechar" @click="big = null">
          <XMarkIcon class="h-5 w-5" aria-hidden="true" />
        </button>
        <img :src="big.url" :alt="big.name" class="max-h-[85vh] max-w-full rounded object-contain" />
        <figcaption class="mt-1 flex items-center justify-between gap-3 text-[12px] text-white">
          <span class="truncate">{{ big.name }}</span>
          <a :href="big.url" target="_blank" rel="noopener" class="underline">Abrir em nova guia</a>
        </figcaption>
      </figure>
    </div>
  </div>
</template>
