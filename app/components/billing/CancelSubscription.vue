<script setup lang="ts">
import { ref } from 'vue'
import { brl, dateBR } from '../../lib/subscription'
import type { Subscription } from '../../types/api'

/**
 * Cancelar assinatura (administrador da conta): explica o que acontece e pede confirmação. Não apaga nada: para as
 * cobranças e o acesso segue até o fim do período pago (ou do teste). Excluir a conta é outra coisa (logo abaixo).
 */
const props = defineProps<{ subscription: Subscription; cancelling: boolean }>()
const emit = defineEmits<{ confirm: [] }>()
const open = ref(false)

function accessEnd(sub: Subscription): string {
  return dateBR(sub.status === 'trialing' ? sub.trial_ends_at : sub.current_period_ends_at)
}
</script>

<template>
  <section class="card space-y-3 p-6" data-test="cancelar-assinatura">
    <p class="section-title">Cancelar assinatura</p>
    <p class="text-[14px] text-ink-2">Para as cobranças. Você continua usando o Lunna até o fim do período já pago (ou do teste) e seus dados ficam guardados.</p>

    <button v-if="!open" type="button" class="btn-secondary" data-test="abrir-cancelar" @click="open = true">Quero cancelar a assinatura</button>

    <div v-else class="space-y-3">
      <div role="alert" class="space-y-1 rounded-card bg-warning-soft p-4 text-[14px] text-warning" data-test="consequencias-cancelar">
        <p class="font-semibold">O que acontece ao cancelar:</p>
        <ul class="list-disc space-y-1 pl-5">
          <li>Nenhuma nova cobrança será feita no cartão{{ props.subscription.price ? ` (hoje ${brl(props.subscription.price)} por ${props.subscription.cycle === 'annual' ? 'ano' : 'mês'})` : '' }}.</li>
          <li>Você e sua equipe continuam usando o Lunna até <strong>{{ accessEnd(props.subscription) }}</strong>. Depois disso, o acesso é bloqueado.</li>
          <li>Os dados <strong>não</strong> são apagados: para voltar, é só cadastrar o cartão de novo nesta página.</li>
          <li>Valores já pagos não são devolvidos automaticamente.</li>
          <li>Se quiser apagar tudo de vez, use "Excluir conta", logo abaixo.</li>
        </ul>
      </div>
      <div class="flex flex-wrap justify-end gap-3">
        <button type="button" class="btn-secondary" @click="open = false">Manter assinatura</button>
        <button type="button" class="btn-danger-solid" data-test="confirmar-cancelar" :disabled="cancelling" @click="emit('confirm')">
          {{ cancelling ? 'Cancelando...' : 'Sim, cancelar a assinatura' }}
        </button>
      </div>
    </div>
  </section>
</template>
