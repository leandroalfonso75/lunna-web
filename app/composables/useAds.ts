import { reactive, ref, watch } from 'vue'
import { buildAdsItemsQuery, createAdsClient } from '../lib/adsClient'
import { apiErrorMessage } from '../lib/apiErrors'
import { withTransientRetry } from '../lib/transientRetry'
import { useSessionStore } from '../stores/session'
import { useToast } from './useToast'
import type { AdsAnalysis, AdsDiagnosis, AdsItemsFilters, AdsItemsResponse, AdsRange, AdsResponse, AdsWeekly } from '../types/ads'
import { usePolling } from './usePolling'

const DEBOUNCE_MS = 300

/**
 * Dados e controles da seção Ads (`/ads`): período, campanhas e anúncios em campanha.
 * Toda a conta (ACOS, ROAS, totais, sinais) é feita na API; aqui só se decide quando pedir.
 */
export function useAds() {
  const { $api } = useNuxtApp()
  const client = createAdsClient($api)
  const session = useSessionStore()
  const toast = useToast()

  // ao entrar em Ads o período começa em Hoje (pedido do usuário em 04/11/2026)
  const range = reactive<AdsRange>({ period: 'today', from: '', to: '' })
  const tab = ref<'campanhas' | 'anuncios' | 'analise'>('campanhas')
  const overview = ref<AdsResponse | null>(null)
  const itemsResponse = ref<AdsItemsResponse | null>(null)
  const loading = ref(true)
  const itemsLoading = ref(false)
  const loadError = ref('')
  const stale = ref(false)
  const syncing = ref(false)
  const syncMessage = ref('')

  const filters = reactive<AdsItemsFilters>({ campaignId: '', status: '', flag: '', q: '', sort: 'cost', dir: 'desc', page: 1, perPage: 50 })

  let timer: ReturnType<typeof setTimeout> | null = null
  let overviewController: AbortController | null = null
  let itemsController: AbortController | null = null

  async function loadOverview() {
    const accountId = session.selectedAccountId
    if (!accountId) return
    overviewController?.abort()
    const mine = new AbortController()
    overviewController = mine
    loading.value = true
    try {
      const data = await withTransientRetry(() => client.overview(accountId, { ...range }, { signal: mine.signal }))
      if (mine.signal.aborted) return
      overview.value = data
      stale.value = false
      loadError.value = ''
    } catch (err) {
      if (mine.signal.aborted) return
      if (overview.value) stale.value = true
      else loadError.value = apiErrorMessage(err, 'Não foi possível carregar os dados de publicidade agora.')
    } finally {
      if (!mine.signal.aborted) loading.value = false
    }
  }

  async function loadItems() {
    const accountId = session.selectedAccountId
    if (!accountId) return
    itemsController?.abort()
    const mine = new AbortController()
    itemsController = mine
    itemsLoading.value = true
    try {
      const data = await withTransientRetry(() => client.items(buildAdsItemsQuery(accountId, { ...range }, filters), { signal: mine.signal }))
      if (mine.signal.aborted) return
      itemsResponse.value = data
    } catch (err) {
      if (mine.signal.aborted) return
      if (!itemsResponse.value) loadError.value = apiErrorMessage(err, 'Não foi possível carregar os anúncios agora.')
    } finally {
      if (!mine.signal.aborted) itemsLoading.value = false
    }
  }

  async function refreshAll() {
    await Promise.all([loadOverview(), loadItems()])
  }

  function scheduleItems(debounced: boolean) {
    if (timer) clearTimeout(timer)
    timer = null
    if (debounced) timer = setTimeout(loadItems, DEBOUNCE_MS)
    else loadItems()
  }

  // Evolução semanal por campanha (27/12/2026): lida ao abrir a campanha, guardada até trocar de conta ou atualizar.
  const weekly = ref<Record<number, { data: AdsWeekly | null; loading: boolean; error: string }>>({})
  async function loadWeekly(campaignId: number, force = false) {
    const accountId = session.selectedAccountId
    if (!accountId) return
    const current = weekly.value[campaignId]
    if (!force && current && (current.loading || current.data)) return
    weekly.value = { ...weekly.value, [campaignId]: { data: current?.data ?? null, loading: true, error: '' } }
    try {
      const data = await withTransientRetry(() => client.weekly(accountId, campaignId))
      weekly.value = { ...weekly.value, [campaignId]: { data, loading: false, error: '' } }
    } catch (err) {
      weekly.value = { ...weekly.value, [campaignId]: { data: null, loading: false, error: apiErrorMessage(err, 'Não foi possível carregar a evolução semanal agora.') } }
    }
  }

  const analysis = ref<AdsAnalysis | null>(null)
  const analysisLoading = ref(false)
  const analysisError = ref('')

  /** Aba Análise: lida ao abrir a aba e ao atualizar; independe do período da tela (sempre os últimos 7 dias fechados). */
  async function loadAnalysis() {
    const accountId = session.selectedAccountId
    if (!accountId || analysisLoading.value) return
    analysisLoading.value = true
    analysisError.value = ''
    try {
      analysis.value = await client.analysis(accountId)
    } catch (err) {
      analysisError.value = apiErrorMessage(err, 'Não foi possível montar a análise agora.')
    } finally {
      analysisLoading.value = false
    }
  }
  watch(tab, (t) => { if (t === 'analise' && !analysis.value) loadAnalysis() })

  const diagnosis = ref<AdsDiagnosis | null>(null)
  const diagnosisLoading = ref(false)
  const diagnosisError = ref('')
  async function diagnose(target: { family?: string; campaign_id?: number }) {
    const accountId = session.selectedAccountId
    if (!accountId) return
    diagnosisLoading.value = true
    diagnosisError.value = ''
    diagnosis.value = null
    try {
      diagnosis.value = await client.diagnosis(accountId, target)
    } catch (err) {
      diagnosisError.value = apiErrorMessage(err, 'Não foi possível montar o diagnóstico agora.')
    } finally {
      diagnosisLoading.value = false
    }
  }

  /** Feito/ignorado num item da fila; a análise volta relida com o item marcado. */
  async function decide(key: string, signal: string, status: 'feito' | 'ignorado', parentId?: number) {
    const accountId = session.selectedAccountId
    if (!accountId) return
    // Falha ao registrar não derruba a aba: avisa e relê a análise (a sugestão pode ter mudado desde que a tela abriu).
    try {
      await client.decide(accountId, key, signal, status, parentId)
      toast.success(status === 'feito' ? 'Marcado como feito: vai para o Histórico de Ações.' : 'Ignorado: sai da Análise por 15 dias.')
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Não foi possível registrar a decisão. A análise foi atualizada; tente de novo.'))
    }
    try {
      analysis.value = await client.analysis(accountId)
      analysisError.value = ''
    } catch {
      // mantém a análise que já está na tela
    }
  }
  /** Histórico de Ações: "Aguardar mais 7 dias" ou "Arquivar". */
  async function review(id: number, op: 'aguardar' | 'arquivar') {
    const accountId = session.selectedAccountId
    if (!accountId) return
    try {
      await client.review(accountId, id, op)
      toast.success(op === 'aguardar' ? 'A revisão volta em 7 dias.' : 'Arquivado.')
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Não foi possível registrar. O histórico foi atualizado; tente de novo.'))
    }
    try {
      analysis.value = await client.analysis(accountId)
      analysisError.value = ''
    } catch {
      // mantém a análise que já está na tela
    }
  }
  async function undecide(id: number) {
    const accountId = session.selectedAccountId
    if (!accountId) return
    try {
      await client.undecide(accountId, id)
    } catch (err) {
      toast.error(apiErrorMessage(err, 'Não foi possível desfazer a decisão. A análise foi atualizada; tente de novo.'))
    }
    try {
      analysis.value = await client.analysis(accountId)
      analysisError.value = ''
    } catch {
      // mantém a análise que já está na tela
    }
  }

  function setPeriod(value: string) {
    range.period = value
    filters.page = 1
    refreshAll()
  }

  /** Datas escolhidas: só consulta quando as duas estiverem preenchidas. */
  function setCustomRange(from: string, to: string) {
    Object.assign(range, { period: 'custom', from, to })
    filters.page = 1
    if (from && to) refreshAll()
  }

  function changeFilters(patch: Partial<AdsItemsFilters>, debounced = false) {
    Object.assign(filters, patch, { page: 1 })
    scheduleItems(debounced)
  }

  function sortBy(column: string) {
    const same = filters.sort === column
    filters.sort = column
    filters.dir = same ? (filters.dir === 'desc' ? 'asc' : 'desc') : column === 'title' ? 'asc' : 'desc'
    filters.page = 1
    scheduleItems(false)
  }

  function setPage(page: number) {
    filters.page = page
    scheduleItems(false)
  }

  /** "Ver anúncios desta campanha": troca de aba já filtrando. */
  function showCampaignItems(campaignId: number) {
    tab.value = 'anuncios'
    // abre já nos anúncios ativos (os pausados não gastam)
    changeFilters({ campaignId: String(campaignId), status: 'active', flag: '', q: '' })
  }

  async function syncNow() {
    const accountId = session.selectedAccountId
    if (!accountId || syncing.value) return
    syncing.value = true
    syncMessage.value = ''
    try {
      await client.sync(accountId)
      syncMessage.value = 'Pedido enviado. As campanhas e métricas estão sendo lidas do Mercado Livre; a tela se atualiza sozinha.'
      setTimeout(() => polling.refreshNow(), 20000)
    } catch (err) {
      syncMessage.value = apiErrorMessage(err, 'Não foi possível pedir a atualização agora.')
    } finally {
      syncing.value = false
    }
  }

  const polling = usePolling(refreshAll, { intervalMs: 5 * 60 * 1000 })

  watch(
    () => session.selectedAccountId,
    () => {
      overview.value = null
      itemsResponse.value = null
      weekly.value = {}
      filters.campaignId = ''
      filters.page = 1
      polling.refreshNow()
    }
  )

  return {
    range, tab, overview, itemsResponse, loading, itemsLoading, loadError, stale, syncing, syncMessage, filters,
    weekly, loadWeekly, analysis, analysisLoading, analysisError, loadAnalysis, diagnosis, diagnosisLoading, diagnosisError, diagnose, decide, review, undecide,
    setPeriod, setCustomRange, changeFilters, sortBy, setPage, showCampaignItems, syncNow, ...polling
  }
}
