import { computed, onBeforeUnmount, ref } from 'vue'
import { apiErrorMessage } from '../lib/apiErrors'
import type { SalesClient } from '../lib/salesClient'
import type { ContentDeclarationResult, DceEmission } from '../types/sales'

const POLL_MS = 3000
const MAX_POLLS = 220 // ~11 minutos (o servidor desiste em ~10)

/**
 * Emissão da DC-e e o acompanhamento até o ML confirmar (28/12/2026). Usado por "Emitir DC-e" e por "Emitir NF-e e
 * DC-e". onFinished: alguma emissão terminou (a lista de Vendas se atualiza na hora).
 */
export function useDceEmission(client: () => SalesClient, accountId: () => string, onFinished: () => void = () => {}) {
  const sending = ref(false)
  const sendError = ref('')
  const blocked = ref<ContentDeclarationResult['blocked']>([])
  const emissions = ref<DceEmission[] | null>(null)
  let ids: number[] = []
  let timer: ReturnType<typeof setTimeout> | null = null
  let polls = 0

  const pending = computed(() => (emissions.value ?? []).filter((e) => e.status === 'processando').length)
  const okCount = computed(() => (emissions.value ?? []).filter((e) => e.status === 'emitida').length)

  async function send(orderIds: number[]) {
    ids = orderIds
    sending.value = true
    sendError.value = ''
    try {
      const res = await client().contentDeclarations(accountId(), orderIds)
      emissions.value = res.carts.map((c) => c.emission).filter((e): e is DceEmission => !!e)
      blocked.value = res.blocked
      schedule()
    } catch (err) {
      const data = (err as { data?: Partial<ContentDeclarationResult> })?.data
      if (data && Array.isArray(data.blocked) && data.blocked.length) blocked.value = data.blocked
      else sendError.value = apiErrorMessage(err, 'Não foi possível pedir a emissão da DC-e agora.')
    } finally {
      sending.value = false
    }
  }

  function schedule() {
    if (timer) clearTimeout(timer)
    if (!pending.value || polls >= MAX_POLLS) return
    timer = setTimeout(poll, POLL_MS)
  }

  async function poll() {
    polls += 1
    try {
      const { emissions: list } = await client().contentDeclarationStatus(accountId(), ids)
      const mine = new Set((emissions.value ?? []).map((e) => e.id))
      const before = (emissions.value ?? []).filter((e) => e.status !== 'processando').length
      emissions.value = list.filter((e) => mine.has(e.id))
      if (emissions.value.filter((e) => e.status !== 'processando').length > before) onFinished()
    } catch {
      // tenta de novo na próxima volta
    }
    schedule()
  }

  onBeforeUnmount(() => { if (timer) clearTimeout(timer) })

  return { sending, sendError, blocked, emissions, pending, okCount, send }
}
