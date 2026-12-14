<script setup lang="ts">
import { computed, ref } from 'vue'
import { apiErrorMessage } from '../../lib/apiErrors'
import { useSessionStore } from '../../stores/session'

/**
 * "Replicar para outra conta" (14/12/2026, pedido do dono): escolhe a conta de destino e monta, para cada anúncio
 * selecionado, o rascunho do Anunciar nessa conta (fotos, título, categoria, ficha, descrição, garantia vindos do
 * anúncio de origem; as fotos ficam guardadas no produto). Nada vai ao Mercado Livre aqui: cada rascunho é conferido
 * e publicado no Anunciar, onde ficam os dados próprios da conta (SKU, EAN, estoque, preço, tipo, frete).
 */
const props = defineProps<{ itemIds: string[] }>()
const emit = defineEmits<{ close: [] }>()

const { $api } = useNuxtApp()
const session = useSessionStore()
const targets = computed(() => session.mlAccounts.filter((a) => a.id !== session.selectedAccountId))
// uma ou mais contas de destino (14/12/2026): a primeira recebe o rascunho; as outras entram como contas da mesma publicação
const chosen = ref<string[]>(targets.value[0] ? [targets.value[0].id] : [])
const target = computed(() => chosen.value[0] ?? '')
function toggle(id: string, on: boolean) { chosen.value = on ? [...chosen.value, id] : chosen.value.filter((x) => x !== id) }
const running = ref(false)
interface Done { itemId: string; productId?: number; photos?: number; warnings?: string[]; error?: string }
const done = ref<Done[]>([])

async function run() {
  if (!target.value) return
  running.value = true
  done.value = []
  for (const itemId of props.itemIds) {
    try {
      const r = await $api<{ product_id: number; publication_id: number; photos_imported: number; warnings: string[] }>(`/api/items/${itemId}/replicate`, {
        method: 'POST', query: { account_id: session.selectedAccountId }, body: { target_account_id: target.value }
      })
      for (const other of chosen.value.slice(1)) {
        await $api(`/api/catalog_publications/${r.publication_id}/accounts`, { method: 'POST', body: { account_id: other } })
      }
      done.value = [...done.value, { itemId, productId: r.product_id, photos: r.photos_imported, warnings: r.warnings }]
    } catch (err) {
      done.value = [...done.value, { itemId, error: apiErrorMessage(err, 'Não foi possível montar o rascunho.') }]
    }
  }
  running.value = false
  const only = done.value.length === 1 ? done.value[0] : null
  if (only?.productId) await navigateTo(`/produtos/anunciar/${only.productId}?canal=mercado_livre`)
}
const targetName = computed(() => targets.value.filter((a) => chosen.value.includes(a.id)).map((a) => a.nickname).join(', '))
</script>

<template>
  <div class="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Replicar para outra conta" data-test="replicar-dialogo" @click.self="!running && emit('close')">
    <div class="card w-full max-w-lg space-y-4 p-5">
      <div>
        <p class="text-[16px] font-semibold text-ink">Replicar para outra conta</p>
        <p class="text-[13px] text-ink-2">{{ itemIds.length }} anúncio(s). O Lunna monta o rascunho no Anunciar da outra conta com fotos, título, categoria, ficha técnica, descrição e garantia do anúncio de origem. Lá você confere e informa o que é desta conta (SKU, EAN, estoque, preço, tipo de anúncio e frete) antes de publicar.</p>
      </div>
      <p v-if="!targets.length" class="text-[13px] text-ink-2">Conecte outra conta do Mercado Livre para replicar.</p>
      <fieldset v-else class="space-y-1 text-[13px] text-ink-2" data-test="replicar-conta">
        <legend class="mb-1">Conta(s) de destino</legend>
        <label v-for="a in targets" :key="a.id" class="flex items-center gap-2">
          <input type="checkbox" :checked="chosen.includes(a.id)" :disabled="running || done.length > 0" :data-test="`replicar-conta-${a.id}`" @change="toggle(a.id, ($event.target as HTMLInputElement).checked)" /> {{ a.nickname }}
        </label>
      </fieldset>
      <p class="rounded-card border border-warning bg-warning-soft p-2 text-[12px] text-ink" data-test="replicar-aviso">
        Atenção: o Mercado Livre tem regras para anúncios iguais do mesmo vendedor em contas diferentes. Confira se as duas contas podem vender o mesmo produto e, se puder, varie o título e as fotos.
      </p>
      <ul v-if="done.length" class="space-y-1 text-[13px]" data-test="replicar-resultado">
        <li v-for="d in done" :key="d.itemId">
          <template v-if="d.productId">
            <NuxtLink :to="`/produtos/anunciar/${d.productId}?canal=mercado_livre`" class="btn-link">{{ d.itemId }}: abrir o rascunho em {{ targetName }}</NuxtLink>
            <span class="text-ink-3"> · {{ d.photos }} foto(s)</span>
            <span v-for="w in d.warnings ?? []" :key="w" class="block text-[12px] text-warning">{{ w }}</span>
          </template>
          <span v-else class="text-danger">{{ d.itemId }}: {{ d.error }}</span>
        </li>
      </ul>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" :disabled="running" @click="emit('close')">{{ done.length ? 'Fechar' : 'Cancelar' }}</button>
        <button v-if="!done.length && targets.length" type="button" class="btn-primary" :disabled="running || !target" data-test="replicar-confirmar" @click="run">{{ running ? 'Montando…' : 'Montar rascunho' }}</button>
      </div>
    </div>
  </div>
</template>
