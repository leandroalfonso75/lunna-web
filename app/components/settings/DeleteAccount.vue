<script setup lang="ts">
import { computed, ref } from 'vue'
import { apiErrorMessage } from '../../lib/apiErrors'
import type { SettingsClient } from '../../lib/settingsClient'
import { useSessionStore } from '../../stores/session'

/**
 * Excluir conta (Configurações › Empresa, só administradores veem; só o usuário principal pode excluir). Explica tudo o
 * que se perde e pede três confirmações: marcar "entendo", digitar o nome exato da empresa e a própria senha.
 * A API confere de novo (DELETE /api/company) e apaga tudo; depois a pessoa sai do Lunna.
 */
const props = defineProps<{ settingsApi: SettingsClient }>()
const session = useSessionStore()

const company = computed(() => session.company)
const isOwner = computed(() => !!session.user && company.value?.owner_user_id === session.user.id)
const deletable = computed(() => company.value?.deletable !== false)

const open = ref(false)
const understood = ref(false)
const confirmName = ref('')
const password = ref('')
const deleting = ref(false)
const error = ref('')

const nameMatches = computed(() => confirmName.value.trim() === (company.value?.name ?? '').trim())
const canDelete = computed(() => understood.value && nameMatches.value && password.value.length > 0 && !deleting.value)

function cancel() {
  open.value = false
  understood.value = false
  confirmName.value = ''
  password.value = ''
  error.value = ''
}

async function confirmDelete() {
  if (!canDelete.value) return
  const { $token } = useNuxtApp() // antes de qualquer await (o contexto do Nuxt se perde depois)
  deleting.value = true
  error.value = ''
  try {
    await props.settingsApi.deleteCompany({ password: password.value, confirm_name: confirmName.value })
    ;($token as { value: string | null }).value = null
    session.clear()
    await navigateTo('/login?motivo=conta_excluida')
  } catch (err) {
    error.value = apiErrorMessage(err, 'Não foi possível excluir a conta agora. Tente de novo.')
    deleting.value = false
  }
}
</script>

<template>
  <section class="card space-y-4 border-danger p-6" data-test="excluir-conta">
    <div>
      <h2 class="section-title text-danger">Excluir conta</h2>
      <p class="text-[14px] text-ink-2">Apaga a conta da empresa no Lunna e todos os dados dela, para sempre.</p>
    </div>

    <p v-if="!deletable" class="text-[14px] text-ink-2">Esta conta é usada pela administração do Lunna e não pode ser excluída por aqui.</p>
    <p v-else-if="!isOwner" class="text-[14px] text-ink-2" data-test="so-usuario-principal">
      Só o usuário principal da conta (quem a criou) pode excluí-la.
    </p>

    <button v-else-if="!open" type="button" class="btn-danger-solid" data-test="abrir-excluir-conta" @click="open = true">
      Quero excluir a conta
    </button>

    <form v-else class="space-y-4" @submit.prevent="confirmDelete">
      <div role="alert" class="space-y-2 rounded-card bg-danger-soft p-4 text-[14px] text-danger" data-test="consequencias">
        <p class="font-semibold">Leia com atenção. Isto não pode ser desfeito.</p>
        <ul class="list-disc space-y-1 pl-5">
          <li><strong>Todos os dados da empresa no Lunna serão apagados para sempre</strong> e não há como recuperá-los, nem pelo suporte:
            vendas, anúncios, custos, Ads, promoções e os limites por anúncio, reclamações, perguntas, mensagens, financeiro
            e despesas, produtos criados no Lunna e as fotos geradas, pesquisas do Radar e todo o histórico.</li>
          <li><strong>Todos os usuários da empresa perdem o acesso</strong> imediatamente, inclusive você.</li>
          <li>As conexões com o Mercado Livre e com o ERP são desfeitas. Nada é apagado <strong>no</strong> Mercado Livre nem no ERP:
            seus anúncios, vendas e produtos continuam lá.</li>
          <li>A rotina automática de promoções e as demais rotinas do Lunna param.</li>
          <li>A assinatura é encerrada. Valores já pagos não são devolvidos automaticamente.</li>
          <li>Se quiser voltar depois, será preciso criar uma conta nova e conectar tudo de novo, começando do zero.</li>
        </ul>
        <p>Se você só quer parar de usar por um tempo, fale com o suporte antes: dá para pausar sem perder os dados.</p>
      </div>

      <label class="flex items-start gap-2 text-[14px] text-ink">
        <input v-model="understood" type="checkbox" data-test="entendo" class="mt-1" />
        Entendo que todos os dados da empresa serão apagados para sempre e que isso não pode ser desfeito.
      </label>

      <div class="space-y-1">
        <label for="confirmar-nome" class="field-label">Digite o nome da empresa: <strong>{{ company?.name }}</strong></label>
        <input id="confirmar-nome" v-model="confirmName" data-test="confirmar-nome" type="text" autocomplete="off" class="input" />
      </div>

      <div class="space-y-1">
        <label for="confirmar-senha-exclusao" class="field-label">Sua senha</label>
        <input id="confirmar-senha-exclusao" v-model="password" data-test="senha-exclusao" type="password" autocomplete="current-password" class="input" />
      </div>

      <p v-if="error" role="alert" class="text-[14px] text-danger">{{ error }}</p>

      <div class="flex flex-wrap justify-end gap-3">
        <button type="button" class="btn-secondary" @click="cancel">Cancelar</button>
        <button type="submit" class="btn-danger-solid" data-test="confirmar-exclusao" :disabled="!canDelete">
          {{ deleting ? 'Excluindo...' : 'Excluir a conta e todos os dados' }}
        </button>
      </div>
    </form>
  </section>
</template>
