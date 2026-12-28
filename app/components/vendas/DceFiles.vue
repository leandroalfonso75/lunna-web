<script setup lang="ts">
import { ArrowDownTrayIcon } from '@heroicons/vue/24/outline'
import { ref } from 'vue'
import { apiErrorMessage } from '../../lib/apiErrors'
import type { SalesClient } from '../../lib/salesClient'
import type { DceEmission } from '../../types/sales'

/** Links para baixar o PDF e o XML da DC-e (e do CT-e) de uma emissão, pelo Lunna (o ML exige o acesso da conta). */
const props = defineProps<{ client: SalesClient; accountId: string; emission: DceEmission }>()
const error = ref('')
const busy = ref('')

async function download(f: DceEmission['files'][number]) {
  busy.value = `${f.key}-${f.format}`
  error.value = ''
  try {
    const blob = await props.client.contentDeclarationFile(props.accountId, props.emission.id, f.key, f.format)
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${f.document === 'DCE' ? 'dce' : f.document.toLowerCase()}-${props.emission.order_ids[0]}.${f.format}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 5000)
  } catch (err) {
    error.value = apiErrorMessage(err, 'Não foi possível baixar o arquivo.')
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1" data-test="dce-arquivos">
    <button v-for="f in emission.files" :key="`${f.key}-${f.format}`" type="button" class="btn-link inline-flex items-center gap-0.5 text-[12px]"
      :disabled="!!busy" :data-test="`dce-baixar-${f.document.toLowerCase()}-${f.format}`" @click.stop="download(f)">
      <ArrowDownTrayIcon class="h-3.5 w-3.5" aria-hidden="true" />{{ f.document === 'DCE' ? 'DC-e' : f.document === 'CTE' ? 'CT-e' : f.document }} {{ f.format.toUpperCase() }}
    </button>
    <span v-if="error" class="text-[12px] text-danger">{{ error }}</span>
  </span>
</template>
