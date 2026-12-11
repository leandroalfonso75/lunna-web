<script setup lang="ts">
import { ExclamationTriangleIcon, EyeIcon, EyeSlashIcon } from '@heroicons/vue/24/outline'
import { computed, onMounted, ref } from 'vue'
import { useToast } from '../../composables/useToast'
import type { AdminAiResponse, AdminClient } from '../../lib/adminClient'
import { apiErrorMessage } from '../../lib/apiErrors'

/**
 * Painel do Lunna › Inteligência artificial (10/12/2026): a IA única do Lunna. Uma chave da OpenRouter (da Lunna) e os
 * modelos valem para todos os clientes; eles não contratam IA. Ao salvar, a API confere cada modelo na OpenRouter.
 * Mostra o alerta quando um modelo sai do ar e o consumo/custo de IA por empresa (mês atual e anterior).
 */
const props = defineProps<{ admin: AdminClient }>()
const toast = useToast()

const data = ref<AdminAiResponse | null>(null)
const loadError = ref('')
const keyInput = ref('')
const showKey = ref(false)
const text = ref('')
const vision = ref('')
const image = ref('')
const saving = ref(false)
const saveError = ref('')
const confirmingRemove = ref(false)
const month = ref<'atual' | 'anterior'>('atual')

function fill(d: AdminAiResponse) {
  data.value = d
  text.value = d.ai.text_model
  vision.value = d.ai.vision_model ?? ''
  image.value = d.ai.image_model
  keyInput.value = ''
  confirmingRemove.value = false
}

async function load() {
  loadError.value = ''
  try {
    fill(await props.admin.ai())
  } catch {
    loadError.value = 'Não foi possível carregar a configuração da IA.'
  }
}
onMounted(load)

async function save() {
  saving.value = true
  saveError.value = ''
  try {
    const body: Record<string, unknown> = { ai_text_model: text.value.trim(), ai_vision_model: vision.value.trim() || null, ai_image_model: image.value.trim() }
    if (keyInput.value.trim()) body.openrouter_api_key = keyInput.value.trim()
    fill(await props.admin.updateAi(body))
    toast.success('IA do Lunna salva.')
  } catch (err) {
    saveError.value = apiErrorMessage(err, 'Não foi possível salvar agora.')
  } finally {
    saving.value = false
  }
}

async function removeKey() {
  saving.value = true
  try {
    fill(await props.admin.updateAi({ remove_openrouter_api_key: true }))
    toast.success('Chave removida: as funções de IA ficam indisponíveis até cadastrar outra.')
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível remover a chave agora.'))
  } finally {
    saving.value = false
  }
}

const usage = computed(() => data.value?.usage[month.value])
const when = (iso: string) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const usd = (v: number) => `US$ ${v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`
</script>

<template>
  <div class="space-y-5" data-test="admin-ia">
    <div v-if="loadError" class="card p-6 text-center text-danger" role="alert">{{ loadError }}</div>

    <div v-if="data?.ai.alert" class="card flex gap-3 border-danger p-4" role="alert" data-test="alerta-ia">
      <ExclamationTriangleIcon class="h-6 w-6 shrink-0 text-danger" aria-hidden="true" />
      <div class="text-[14px]">
        <p class="font-semibold text-danger">A IA está com problema desde {{ when(data.ai.alert.at) }}</p>
        <p class="text-ink-2">{{ data.ai.alert.message }}</p>
        <p class="text-ink-3">Os clientes veem "A IA está indisponível no momento". Troque o modelo (ou a chave) abaixo e salve: o alerta some.</p>
      </div>
    </div>

    <form v-if="data" class="card max-w-3xl space-y-4 p-6" data-test="form-ia" @submit.prevent="save">
      <div>
        <p class="section-title">Inteligência artificial do Lunna</p>
        <p class="text-[14px] text-ink-2">
          Uma chave da OpenRouter (conta da Lunna) e os modelos valem para todos os clientes: eles não contratam IA. O custo de cada
          chamada fica registrado por empresa, abaixo.
          <a href="https://openrouter.ai/keys" target="_blank" rel="noopener" class="btn-link">Chaves</a> ·
          <a href="https://openrouter.ai/models" target="_blank" rel="noopener" class="btn-link">Modelos</a>
        </p>
      </div>

      <div>
        <span v-if="data.ai.configured" class="pill-success" data-test="ia-status">Configurada (chave {{ data.ai.key_hint }})</span>
        <span v-else class="pill-danger" data-test="ia-status">Sem chave: as funções de IA estão indisponíveis</span>
      </div>

      <div class="space-y-1.5">
        <label for="ia-chave" class="field-label">Chave da OpenRouter</label>
        <div class="relative">
          <input id="ia-chave" v-model="keyInput" :type="showKey ? 'text' : 'password'" autocomplete="off" class="input pr-11" data-test="ia-chave"
            :placeholder="data.ai.configured ? 'Deixe em branco para manter a chave atual' : 'sk-or-…'" />
          <button type="button" class="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-ink-3 hover:text-ink"
            :aria-label="showKey ? 'Ocultar chave' : 'Mostrar chave'" @click="showKey = !showKey">
            <component :is="showKey ? EyeSlashIcon : EyeIcon" class="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div class="grid gap-4 md:grid-cols-3">
        <div class="space-y-1.5">
          <label for="ia-texto" class="field-label">Modelo de texto</label>
          <input id="ia-texto" v-model="text" type="text" class="input" placeholder="anthropic/claude-sonnet-5" data-test="ia-modelo-texto" />
          <p class="text-[12px] text-ink-3">Rascunhos, títulos, ficha técnica, respostas, contestações, plano de ação.</p>
        </div>
        <div class="space-y-1.5">
          <label for="ia-visao" class="field-label">Modelo para ler fotos</label>
          <input id="ia-visao" v-model="vision" type="text" class="input" :placeholder="`vazio = o de texto (${text || 'modelo de texto'})`" data-test="ia-modelo-visao" />
          <p class="text-[12px] text-ink-3">Quando a IA olha fotos (Criar Produto, conferência das fotos, capa). Precisa ler imagens.</p>
        </div>
        <div class="space-y-1.5">
          <label for="ia-imagem" class="field-label">Modelo de imagens</label>
          <input id="ia-imagem" v-model="image" type="text" class="input" placeholder="google/gemini-3-pro-image" data-test="ia-modelo-imagem" />
          <p class="text-[12px] text-ink-3">Gera as fotos e artes (Criar Produto e Curva ABC). Precisa gerar imagens.</p>
        </div>
      </div>
      <p class="text-[13px] text-ink-3">Ao salvar, o Lunna confere na OpenRouter se cada modelo existe e faz o que precisa (sem custo).</p>
      <p v-if="saveError" class="text-[14px] text-danger" role="alert">{{ saveError }}</p>

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <div v-if="data.ai.configured">
          <button v-if="!confirmingRemove" type="button" class="text-[13px] font-semibold text-danger hover:underline" @click="confirmingRemove = true">Remover chave</button>
          <span v-else class="flex flex-wrap items-center gap-2 text-[14px]">
            Remover? A IA fica indisponível para todos os clientes.
            <button type="button" class="btn-secondary" @click="confirmingRemove = false">Cancelar</button>
            <button type="button" class="btn-danger-solid" :disabled="saving" @click="removeKey">Sim, remover</button>
          </span>
        </div>
        <span v-else />
        <button type="submit" class="btn-primary" :disabled="saving" data-test="salvar-ia">{{ saving ? 'Conferindo e salvando…' : 'Salvar' }}</button>
      </div>
      <p v-if="data.ai.updated_by" class="text-[12px] text-ink-3">Última alteração por {{ data.ai.updated_by }}<template v-if="data.ai.updated_at"> em {{ when(data.ai.updated_at) }}</template>.</p>
    </form>

    <section v-if="data" class="card max-w-3xl space-y-3 p-6" data-test="consumo-ia">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="section-title">Consumo de IA por empresa</p>
        <div class="flex gap-1">
          <button type="button" :class="month === 'atual' ? 'chip-active' : 'chip'" @click="month = 'atual'">Mês atual</button>
          <button type="button" :class="month === 'anterior' ? 'chip-active' : 'chip'" @click="month = 'anterior'">Mês anterior</button>
        </div>
      </div>
      <p class="text-[13px] text-ink-3">Custo real informado pela OpenRouter, em dólar (texto, leitura de fotos e imagens geradas).</p>
      <p v-if="!usage?.companies.length" class="text-[14px] text-ink-2">Nenhum uso de IA neste mês.</p>
      <table v-else class="w-full text-[14px]">
        <thead><tr class="text-left text-[12px] text-ink-3"><th class="py-1">Empresa</th><th class="py-1 text-right">Chamadas</th><th class="py-1 text-right">Custo</th></tr></thead>
        <tbody>
          <tr v-for="c in usage.companies" :key="c.company_id ?? 'sem'" class="border-t border-line">
            <td class="py-1.5">{{ c.company }}</td>
            <td class="py-1.5 text-right" data-numeric>{{ c.calls }}</td>
            <td class="py-1.5 text-right font-semibold" data-numeric>{{ usd(c.cost_usd) }}</td>
          </tr>
          <tr class="border-t border-line font-semibold">
            <td class="py-1.5">Total</td>
            <td class="py-1.5 text-right" data-numeric>{{ usage.calls }}</td>
            <td class="py-1.5 text-right" data-numeric>{{ usd(usage.total_cost_usd) }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
