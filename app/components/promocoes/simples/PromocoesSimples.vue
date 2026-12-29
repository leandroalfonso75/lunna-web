<script setup lang="ts">
import { ArrowDownTrayIcon, ArrowPathIcon, ChevronDownIcon, ChevronRightIcon, Cog6ToothIcon, MagnifyingGlassIcon, XMarkIcon } from '@heroicons/vue/24/outline'
import { BeakerIcon, CheckBadgeIcon, ExclamationTriangleIcon, SparklesIcon, TagIcon } from '@heroicons/vue/24/solid'
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import EmptyAccountState from '../../painel/EmptyAccountState.vue'
import PromotionRoutinePanel from '../PromotionRoutinePanel.vue'
import PromoPanelNovo from '../novo/PromoPanelNovo.vue'
import PromoRowSimples from './PromoRowSimples.vue'
import VariationsDialog from './VariationsDialog.vue'
import { useToast } from '../../../composables/useToast'
import { apiErrorMessage } from '../../../lib/apiErrors'
import { usePageHeader } from '../../../composables/usePageHeader'
import { usePromotions } from '../../../composables/usePromotions'
import { brl, dateTimeShort, int, pct } from '../../../lib/format'
import { NEED_LABEL, SIMPLE_BADGE, SIMPLE_LABEL, simpleState } from '../../../lib/promotionStatus'
import { useSessionStore } from '../../../stores/session'
import type { PromotionGroupRow, PromotionItemRow, PromotionOverview } from '../../../types/promotions'

/**
 * `/promocoes` (09/12/2026, pedido do usuário: "mais soluções do que problemas"). Três guias:
 * - Resumo: o que o Lunna resolveu sozinho, o que só você resolve e as últimas mudanças;
 * - Anúncios: uma linha por produto e uma situação só; o detalhe completo (ofertas, custos, limites) abre ao clicar;
 * - Histórico: cada mudança e as rodadas da rotina.
 * Mesmos dados e ações da API (`usePromotions`); a rotina diária aplica a regra, a tela não pede decisão.
 */
const session = useSessionStore()
const promos = usePromotions()
const { filters, response, loading, stale, loadError, syncing, syncMessage, exporting, selected, detail, detailLoading, detailError, saving, saveError, acting, actionResult, history, historyLoading, reviewBusy } = promos
const route = useRoute()
const router = useRouter()

const header = usePageHeader()
watchEffect(() => {
  header.state.title = 'Promoções'
  header.state.subtitle = session.selectedAccount ? `Mercado Livre · ${session.selectedAccount.nickname}` : 'Mercado Livre'
  header.state.sync = null
  header.state.generatedAt = null
  header.state.refreshing = promos.refreshing.value
  header.state.onRefresh = promos.refreshNow
})

type Tab = 'resumo' | 'anuncios' | 'historico'
const TABS: { key: Tab; label: string }[] = [{ key: 'resumo', label: 'Resumo' }, { key: 'anuncios', label: 'Anúncios' }, { key: 'historico', label: 'Histórico' }]
const tab = ref<Tab>('resumo')
const chip = ref('')
const histView = ref<'mudancas' | 'rodadas'>('mudancas')

const CHIPS = [
  { value: '', label: 'Todos' },
  { value: 'precisa_voce', label: 'Precisa de você', tone: 'bg-danger' },
  { value: 'sem_promo', label: 'Sem promoção', tone: 'bg-warning' },
  { value: 'programado', label: 'Programados', tone: 'bg-accent' },
  { value: 'preco_cheio', label: 'Fica no preço cheio' },
  { value: 'catalogo', label: 'Catálogo' },
  { value: 'campanhas', label: 'Campanhas do ML' },
  { value: 'revisar_ciente', label: 'Ciente' }
]
/** Subfiltros de "Precisa de você": os mesmos tipos e contagens do Resumo (uma fonte só, `needs` da API). */
const NEED_CHIPS = ['limites', 'sem_custo', 'prejuizo', 'catalogo'].map((k) => ({ value: `precisa_${k}`, key: k, label: NEED_LABEL[k] ?? k }))
const inNeeds = computed(() => chip.value.startsWith('precisa_'))
/** Situações que a Visão geral abre já filtradas (29/12/2026; cards de "Precisa da sua atenção"): chip removível. */
const FROM_DASHBOARD: Record<string, string> = { abaixo_minima: 'Abaixo da margem mínima', para_revisar: 'Para revisar', trocar: 'Oferta melhor disponível' }
const dashboardChip = computed(() => FROM_DASHBOARD[chip.value] ?? null)

function syncUrl() {
  const query: Record<string, string> = { aba: tab.value }
  if (tab.value === 'anuncios' && chip.value) query.filtro = chip.value
  if (tab.value === 'historico' && histView.value === 'rodadas') query.filtro = 'rodadas'
  router.replace({ query }).catch(() => {})
}
function openTab(key: Tab, wanted = '') {
  tab.value = key
  promos.close()
  if (key === 'anuncios') return applyChip(wanted)
  if (key === 'historico') { histView.value = wanted === 'rodadas' ? 'rodadas' : 'mudancas'; promos.loadHistory() }
  if (key === 'resumo') loadOverview()
  syncUrl()
}
function applyChip(value: string) {
  chip.value = value
  if (value !== 'campanhas') promos.change({ status: value, promotionId: '', q: filters.q })
  syncUrl()
}

// ---- resumo ----
const overview = ref<PromotionOverview | null>(null)
async function loadOverview() {
  const id = session.selectedAccountId
  if (!id) return
  try {
    overview.value = await promos.client.overview(id)
  } catch {
    overview.value = null
  }
}

onMounted(() => {
  const q = route.query as Record<string, string | undefined>
  const wanted = (['resumo', 'anuncios', 'historico'] as Tab[]).includes(q.aba as Tab) ? (q.aba as Tab) : 'resumo'
  tab.value = wanted
  if (wanted === 'anuncios') { chip.value = q.filtro ?? ''; Object.assign(filters, { status: chip.value === 'campanhas' ? '' : chip.value, page: 1 }) }
  if (wanted === 'historico') histView.value = q.filtro === 'rodadas' ? 'rodadas' : 'mudancas'
  syncUrl()
  promos.start()
  promos.loadHistory()
  loadOverview()
})
onBeforeUnmount(promos.stop)
watch(() => session.selectedAccountId, () => loadOverview())
/** A conta pode chegar depois da montagem (ou a API estar reiniciando): tenta de novo quando a lista carrega. */
watch(() => response.value, (r) => { if (r && !overview.value) loadOverview() })

const needs = computed(() => response.value?.summary.needs_you ?? { total: 0, no_cost: 0, review: 0, loss: 0, catalog: 0 })
/** Anúncios distintos que precisam de você: o mesmo número do filtro "Precisa de você" em Anúncios. */
const needsTotal = computed(() => needs.value.total ?? response.value?.counts.precisa_voce ?? 0)
const resolved = computed(() => {
  const w = overview.value?.week
  if (!w) return null
  const sum = (o: Record<string, number>) => (o.aderir ?? 0) + (o.trocar ?? 0) + (o.ajustar_preco ?? 0) + (o.agendar ?? 0)
  return { done: sum(w.done), simulated: sum(w.simulated), detail: w.done, refused: w.refused }
})
const needItems = computed(() => [
  { key: 'review', count: needs.value.review, title: NEED_LABEL.limites, text: 'Os limites do produto não deixam nenhuma oferta nem o preço cheio. Ajuste a margem ou o valor nos limites, ou marque "Ciente".', go: () => openTab('anuncios', 'precisa_limites') },
  { key: 'no_cost', count: needs.value.no_cost, title: NEED_LABEL.sem_custo, text: 'Cadastre o custo no ERP, aguarde até 3 minutos e use "Resolvido, aplicar promoção".', go: () => openTab('anuncios', 'precisa_sem_custo') },
  { key: 'loss', count: needs.value.loss, title: NEED_LABEL.prejuizo, text: 'Nem o preço cheio cobre os custos. Reveja o preço cheio ou o custo, ou marque "Ciente".', go: () => openTab('anuncios', 'precisa_prejuizo') },
  { key: 'catalog', count: needs.value.catalog ?? 0, title: NEED_LABEL.catalogo, text: 'Mesmo voltando ao preço anterior, não estão ganhando o catálogo.', go: () => openTab('anuncios', 'precisa_catalogo') }
].filter((n) => n.count > 0))

// ---- ações por anúncio, com a pergunta das outras variações (09/12/2026) ----
const toast = useToast()
type Pending = { kind: 'dismiss' | 'undismiss' | 'resolve' | 'best' | 'force'; row: PromotionItemRow; siblings: { item_id: string; title: string }[]; noPromo?: boolean }
/** Guia "Sem promoção" (16/12/2026): motivo e ações próprias (melhor oferta, mesmo assim, ciente). */
const inNoPromo = computed(() => chip.value === 'sem_promo')
const pending = ref<Pending | null>(null)
const busyIds = ref<string[]>([])
/** Outras variações do mesmo produto (mesmo grupo) na mesma situação. */
function siblingsOf(row: PromotionItemRow, kind: Pending['kind'], noPromo = false) {
  const group = (response.value?.items ?? []).find((r) => 'group' in r && r.children.some((c) => c.item_id === row.item_id)) as PromotionGroupRow | undefined
  if (!group) return []
  const same = (c: PromotionItemRow) => {
    // guia "Sem promoção": só as outras variações que também estão sem promoção (nunca as que já têm uma)
    // (e, nas ações de aplicar, só as que têm o que aplicar: a melhor oferta; no "mesmo assim", também a mais perto)
    if (noPromo) {
      if (c.current || !c.no_promo || c.review_dismissed) return false
      if (kind === 'best') return !!c.best
      if (kind === 'force') return !!c.best || !!c.no_promo.blocked
      return true
    }
    if (kind === 'resolve') return (c.needs ?? []).includes('sem_custo')
    if (kind === 'undismiss') return simpleState(c) === 'dismissed'
    const mine: string[] = (row.needs ?? []).filter((n) => n === 'limites' || n === 'prejuizo' || n === 'catalogo')
    return (c.needs ?? []).some((n) => mine.includes(n))
  }
  return group.children.filter((c) => c.item_id !== row.item_id && same(c)).map((c) => ({ item_id: c.item_id, title: c.title }))
}
function ask(kind: Pending['kind'], row: PromotionItemRow) {
  const noPromo = kind === 'best' || kind === 'force' || (kind === 'dismiss' && inNoPromo.value)
  const siblings = siblingsOf(row, kind, noPromo)
  // sem outras variações na mesma situação, não pergunta nada (o "Resolvido" sempre mostra o aviso do custo)
  if (!siblings.length && kind !== 'resolve') return run({ kind, row, siblings, noPromo }, false)
  pending.value = { kind, row, siblings, noPromo }
}
const NO_PROMO_QUESTION = 'Aplicar às demais variações sem promoção deste anúncio?'
const dialogLabels = computed(() => {
  const p = pending.value
  if (!p?.noPromo) return { question: undefined, only: undefined, all: undefined }
  return { question: NO_PROMO_QUESTION, only: 'Só esta variação', all: `Sim, também às ${p.siblings.length} sem promoção` }
})
const dialogText = computed(() => {
  const p = pending.value
  if (!p) return { title: '', message: '', warning: undefined as string | undefined }
  if (p.kind === 'resolve') {
    return { title: 'Resolvido, aplicar promoção', message: 'O Lunna relê o custo do produto e já tenta aderir à melhor promoção pelas suas regras.',
      warning: 'Depois de informar o custo no ERP, aguarde até 3 minutos para a sincronização antes de confirmar. Se o custo ainda não tiver chegado, o Lunna avisa e não aplica nada.' }
  }
  if (p.kind === 'undismiss') return { title: 'Voltar a mostrar', message: 'O anúncio volta para "Precisa de você".', warning: undefined }
  if (p.kind === 'best') return { title: 'Aplicar melhor oferta', message: 'Cada variação entra na melhor oferta que cabe nos limites dela. O preço muda no Mercado Livre na hora.', warning: undefined }
  if (p.kind === 'force') {
    return { title: 'Aplicar mesmo assim', message: 'Cada variação entra na oferta mais perto dos limites dela, mesmo ferindo a regra (fica registrado no Histórico). Variação em que alguma oferta cabe entra na melhor que cabe. O preço muda no Mercado Livre na hora.', warning: undefined }
  }
  if (p.noPromo) return { title: 'Ciente, nada a ser feito', message: 'O anúncio sai da guia "Sem promoção" até entrar numa promoção.', warning: undefined }
  return { title: 'Ciente, nada a ser feito', message: 'O anúncio sai de "Precisa de você" enquanto continuar na mesma promoção. Quando ela acabar e entrar outra, ele pode voltar a aparecer.', warning: undefined }
})
async function run(p: Pending, all: boolean) {
  const accountId = session.selectedAccountId
  if (!accountId) return
  const also = all ? p.siblings.map((s) => s.item_id) : []
  const ids = [p.row.item_id, ...also]
  busyIds.value = [...busyIds.value, ...ids]
  try {
    if (p.kind === 'best' || p.kind === 'force') {
      const { results } = await promos.client.noPromoApply(accountId, p.row.item_id, p.kind, also)
      const ok = results.filter((r) => r.ok).length
      const first = results[0]
      if (results.length === 1 && first) toast[first.ok ? 'success' : 'error'](first.message)
      else toast.show(ok === results.length ? 'success' : 'error', `${ok} de ${results.length} variações aplicadas. ${results.find((r) => !r.ok)?.message ?? ''}`.trim(), 10000)
    } else if (p.kind === 'resolve') {
      const { results } = await promos.client.costResolved(accountId, p.row.item_id, also)
      const ok = results.filter((r) => r.ok).length
      const first = results[0]
      if (results.length === 1 && first) toast[first.ok ? 'success' : 'error'](first.message)
      else toast.show(ok === results.length ? 'success' : 'error', `${ok} de ${results.length} anúncios resolvidos. ${results.find((r) => !r.ok)?.message ?? ''}`.trim(), 10000)
    } else {
      await promos.client.setReviewDismissed(accountId, p.row.item_id, p.kind === 'dismiss', also)
      toast.success(p.kind === 'dismiss'
        ? p.noPromo
          ? `Ciente: ${ids.length === 1 ? 'o anúncio saiu' : `${ids.length} anúncios saíram`} de "Sem promoção" até entrar numa promoção.`
          : `Ciente: ${ids.length === 1 ? 'o anúncio saiu' : `${ids.length} anúncios saíram`} de "Precisa de você" enquanto durar a promoção.`
        : `${ids.length === 1 ? 'O anúncio voltou' : `${ids.length} anúncios voltaram`} para "Precisa de você".`)
    }
    pending.value = null
    promos.refreshNow()
  } catch (err) {
    toast.error(apiErrorMessage(err, 'Não foi possível concluir agora. Tente de novo.'))
  } finally {
    busyIds.value = busyIds.value.filter((x) => !ids.includes(x))
  }
}

const routineLine = computed(() => {
  const r = overview.value?.routine
  if (!r) return ''
  if (!r.enabled) return 'Rotina diária desligada: nada muda sozinho. Ligue em Configurações › Promoções.'
  const hour = `${String(r.hour).padStart(2, '0')}:00`
  const mode = r.mode === 'apply' ? 'aplica no Mercado Livre' : 'modo de teste (só registra o que faria)'
  return `Rotina diária às ${hour}, ${mode}${r.next_at ? ` · próxima ${dateTimeShort(r.next_at)}` : ''}${r.last_run ? ` · última ${dateTimeShort(r.last_run.at)}` : ''}`
})
const KIND_DOT: Record<string, string> = { aderir: 'bg-success', trocar: 'bg-success', ajustar_preco: 'bg-primary', agendar: 'bg-accent', sair: 'bg-warning' }

// ---- anúncios ----
const expanded = ref<Set<string>>(new Set())
const groupPanel = ref<string | null>(null)
function toggleGroup(g: PromotionGroupRow) {
  const next = new Set(expanded.value)
  if (next.has(g.key)) next.delete(g.key)
  else next.add(g.key)
  expanded.value = next
}
const isOpen = (g: PromotionGroupRow) => expanded.value.has(g.key) || (!!(filters.status || filters.q) && g.matched !== undefined)
function openGroupPanel(g: PromotionGroupRow) {
  if (groupPanel.value === g.key) { groupPanel.value = null; promos.close(); return }
  groupPanel.value = g.key
  promos.open(g.item_id)
}
function toggle(row: PromotionItemRow) {
  groupPanel.value = null
  if (selected.value === row.item_id) promos.close()
  else promos.open(row.item_id)
}
/** Situação do produto: a mais urgente entre as variações, na língua da regra de escolha. */
function groupState(g: PromotionGroupRow) {
  const order = ['needs_you', 'no_cost', 'next_run', 'scheduled', 'manual', 'unreachable', 'dismissed', 'full_price', 'ok'] as const
  const states = g.children.map((c) => simpleState(c))
  const top = order.find((s) => states.includes(s)) ?? 'ok'
  const counts = order.map((s) => [s, states.filter((x) => x === s).length] as const).filter(([, n]) => n > 0)
  return { top, text: counts.map(([s, n]) => `${n} ${SIMPLE_LABEL[s].toLowerCase()}`).join(' · ') }
}
const pages = computed(() => (response.value ? Math.max(1, Math.ceil(response.value.total / response.value.per_page)) : 1))
const promotionName = computed(() => response.value?.promotions.find((p) => p.promotion_id === filters.promotionId)?.name ?? filters.promotionId)
function showPromotion(promotionId: string) {
  chip.value = ''
  promos.showPromotion(promotionId)
  syncUrl()
}
function openAlert(itemId: string) {
  tab.value = 'anuncios'
  chip.value = ''
  promos.change({ q: itemId, status: '', promotionId: '' })
  promos.open(itemId)
  syncUrl()
}
</script>

<template>
  <EmptyAccountState v-if="!session.selectedAccount" />
  <div v-else class="page-new space-y-5" data-test="promocoes-simples">
    <!-- cabeçalho -->
    <section class="relative overflow-hidden rounded-panel border border-line bg-surface px-5 py-4 shadow-panel md:px-6">
      <div class="relative flex flex-wrap items-start justify-between gap-4 xl:flex-nowrap">
        <div class="min-w-0">
          <p class="eyebrow">Promoções do Mercado Livre</p>
          <h1 class="mt-1 text-[26px] font-bold tracking-tight text-ink">O Lunna escolhe e aplica; você só acompanha</h1>
          <div class="mt-2 flex flex-wrap items-center gap-2 text-[14px] text-ink-2">
            <span v-if="response" class="badge-info">Margem {{ pct(response.rules.min_margin_pct) }}<template v-if="response.rules.max_margin_pct !== null"> a {{ pct(response.rules.max_margin_pct) }}</template></span>
            <span v-if="response?.automation" class="badge-info">Alvo na {{ response.automation.price_target === 'max' ? 'máxima' : 'mínima' }}</span>
            <span v-if="response?.synced_at" class="text-[13px] text-ink-3">Ofertas lidas em {{ dateTimeShort(response.synced_at) }} · atualiza a cada hora</span>
          </div>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button type="button" class="nbtn-ghost" :disabled="exporting" data-test="exportar-csv" @click="promos.exportCsv">
            <span v-if="exporting" class="nbtn-spin" aria-hidden="true" /><ArrowDownTrayIcon v-else class="h-5 w-5" aria-hidden="true" />
            {{ exporting ? 'Exportando…' : 'Exportar CSV' }}
          </button>
          <button v-if="session.isAdmin" type="button" class="nbtn-secondary" :disabled="syncing" data-test="atualizar-ml" @click="promos.syncNow">
            <ArrowPathIcon class="h-5 w-5" :class="syncing ? 'animate-spin' : ''" aria-hidden="true" />
            {{ syncing ? 'Pedindo…' : 'Atualizar do ML' }}
          </button>
          <NuxtLink v-if="session.isAdmin" to="/configuracoes?aba=promocoes" class="nbtn-secondary" data-test="configurar-promocoes">
            <Cog6ToothIcon class="h-5 w-5" aria-hidden="true" /> Regras
          </NuxtLink>
        </div>
      </div>
      <p v-if="syncMessage" class="relative mt-3 text-[14px] text-ink-2" role="status">{{ syncMessage }}</p>
    </section>

    <p v-if="overview?.writes_blocked" class="flex items-start gap-2 rounded-panel border border-accent bg-accent-soft px-4 py-3 text-[14px] text-ink" role="status" data-test="modo-teste">
      <BeakerIcon class="mt-0.5 h-5 w-5 shrink-0 text-accent-ink" aria-hidden="true" />
      <span><strong>Modo de teste neste ambiente:</strong> o Lunna só simula. Nenhuma promoção é enviada ao Mercado Livre daqui (nem pela rotina, nem pelos botões).</span>
    </p>
    <p v-if="stale" role="status" class="rounded-panel border border-warning bg-warning-soft px-4 py-3 text-[14px] text-warning">Não foi possível atualizar agora — mostrando os últimos dados.</p>

    <div v-if="loadError" class="panel p-8 text-center" role="alert">
      <p class="text-[16px] font-semibold text-danger">{{ loadError }}</p>
      <button type="button" class="nbtn-secondary mt-4" @click="promos.refreshNow"><ArrowPathIcon class="h-5 w-5" aria-hidden="true" /> Tentar de novo</button>
    </div>

    <template v-else>
      <div class="ntabs" role="tablist" aria-label="Guias de Promoções">
        <button v-for="t in TABS" :key="t.key" type="button" role="tab" :aria-selected="tab === t.key" :class="tab === t.key ? 'ntab-active' : 'ntab'" :data-test="`guia-${t.key}`" @click="openTab(t.key)">
          {{ t.label }}
          <span v-if="t.key === 'anuncios' && response" class="ntab-count" data-numeric>{{ int(response.summary.items) }}</span>
          <span v-if="t.key === 'resumo' && needsTotal" class="ntab-count ntab-count-alert" data-numeric :title="`${needsTotal} precisam de você`">{{ int(needsTotal) }}</span>
        </button>
      </div>

      <!-- ===== RESUMO ===== -->
      <div v-if="tab === 'resumo'" class="space-y-5" data-test="aba-resumo">
        <p v-if="routineLine" class="panel flex flex-wrap items-center gap-2 px-4 py-3 text-[14px] text-ink-2" data-test="rotina-linha">
          <span class="h-2.5 w-2.5 rounded-full" :class="overview?.routine.enabled ? 'bg-success' : 'bg-line'" aria-hidden="true" />
          {{ routineLine }}
        </p>

        <div class="grid gap-3 md:grid-cols-3">
          <button type="button" class="panel p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-lift" data-test="kpi-resolvido" @click="openTab('historico')">
            <p class="flex items-center gap-2 text-[14px] font-semibold text-ink-2"><SparklesIcon class="h-5 w-5 text-success" aria-hidden="true" /> Resolvido pelo Lunna</p>
            <p class="kpi-value mt-1" data-numeric>{{ resolved ? int(resolved.done) : '—' }}</p>
            <p class="text-[13px] text-ink-3">
              <template v-if="resolved">nos últimos 7 dias: {{ int(resolved.detail.aderir ?? 0) }} entraram · {{ int(resolved.detail.trocar ?? 0) }} trocaram · {{ int(resolved.detail.ajustar_preco ?? 0) }} ajustaram · {{ int(resolved.detail.agendar ?? 0) }} programados</template>
              <template v-if="resolved?.simulated"> · {{ int(resolved.simulated) }} simulados</template>
            </p>
          </button>
          <button type="button" class="panel p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-lift" data-test="kpi-em-promocao" @click="openTab('anuncios')">
            <p class="flex items-center gap-2 text-[14px] font-semibold text-ink-2"><TagIcon class="h-5 w-5 text-accent-ink" aria-hidden="true" /> Em promoção</p>
            <p class="kpi-value mt-1" data-numeric>{{ response ? int(response.summary.with_promotion) : '—' }}</p>
            <p class="text-[13px] text-ink-3">
              <template v-if="response">de {{ int(response.summary.items) }} anúncios ativos<template v-if="response.summary.scheduled"> · {{ int(response.summary.scheduled) }} com troca programada</template></template>
            </p>
          </button>
          <button type="button" class="panel p-5 text-left transition-all hover:-translate-y-0.5 hover:shadow-lift" data-test="kpi-precisa" @click="openTab('anuncios', 'precisa_voce')">
            <p class="flex items-center gap-2 text-[14px] font-semibold text-ink-2">
              <ExclamationTriangleIcon class="h-5 w-5" :class="needsTotal ? 'text-danger' : 'text-ink-3'" aria-hidden="true" /> Precisa de você
            </p>
            <p class="kpi-value mt-1" :class="needsTotal ? 'text-danger' : ''" data-numeric>{{ response ? int(needsTotal) : '—' }}</p>
            <p class="text-[13px] text-ink-3">{{ needsTotal ? 'só o que o Lunna não pode resolver sozinho' : 'nada pendente' }}</p>
          </button>
        </div>

        <div class="grid gap-5 xl:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
          <section class="panel p-5" data-test="precisa-de-voce">
            <h2 class="section-title">Precisa de você</h2>
            <p v-if="!needItems.length" class="mt-3 flex items-center gap-2 text-[14px] text-ink-2">
              <CheckBadgeIcon class="h-6 w-6 text-success" aria-hidden="true" /> Tudo resolvido. A rotina cuida do resto.
            </p>
            <ul class="mt-2 divide-y divide-line">
              <li v-for="n in needItems" :key="n.key" class="flex flex-wrap items-start gap-3 py-3">
                <span class="flex h-9 min-w-9 items-center justify-center rounded-full bg-danger-soft px-2 text-[15px] font-bold text-danger" data-numeric>{{ int(n.count) }}</span>
                <div class="min-w-0 flex-1">
                  <p class="font-semibold text-ink">{{ n.title }}</p>
                  <p class="text-[13px] text-ink-3">{{ n.text }}</p>
                </div>
                <button type="button" class="nbtn-secondary nbtn-sm" :data-test="`ver-${n.key}`" @click="n.go()">Ver <ChevronRightIcon class="h-4 w-4" aria-hidden="true" /></button>
              </li>
              <li v-if="response?.catalog_alerts?.length" class="py-3" data-test="avisos-catalogo">
                <details>
                  <summary class="cursor-pointer text-[13px] font-semibold text-primary">Avisos do catálogo ({{ response.catalog_alerts.length }}): ver e marcar como visto</summary>
                  <ul class="mt-2 space-y-1.5 pl-12">
                    <li v-for="a in response.catalog_alerts" :key="a.id" class="flex flex-wrap items-center gap-2 text-[14px]">
                      <button type="button" class="font-semibold text-primary hover:underline" @click="openAlert(a.item_id)">{{ a.title || a.item_id }}</button>
                      <span class="text-[13px] text-ink-3">{{ a.message }}<template v-if="a.checked_at"> · {{ dateTimeShort(a.checked_at) }}</template></span>
                      <button v-if="session.isAdmin" type="button" class="nbtn-ghost nbtn-sm ml-auto" @click="promos.dismissCatalogAlert(a.id)">Marcar como visto</button>
                    </li>
                  </ul>
                </details>
              </li>
            </ul>
          </section>

          <section class="panel p-5" data-test="ultimas-mudancas">
            <div class="flex items-center justify-between gap-2">
              <h2 class="section-title">O que mudou</h2>
              <button type="button" class="btn-link text-[13px]" @click="openTab('historico')">Ver histórico</button>
            </div>
            <p v-if="overview && !overview.recent.length" class="mt-3 text-[14px] text-ink-3">Nenhuma mudança ainda.</p>
            <ul class="mt-2 space-y-2.5">
              <li v-for="r in overview?.recent ?? []" :key="r.id" class="flex items-start gap-2.5 text-[14px]">
                <span class="mt-1.5 h-2 w-2 shrink-0 rounded-full" :class="KIND_DOT[r.kind] ?? 'bg-line'" aria-hidden="true" />
                <span class="min-w-0">
                  <span class="block truncate font-semibold text-ink" :title="r.title ?? r.item_id">{{ r.title ?? r.item_id }}</span>
                  <span class="text-ink-2">{{ r.text }}</span>
                  <span class="text-[12px] text-ink-3"> · {{ dateTimeShort(r.at) }}<template v-if="r.simulated"> · simulado</template></span>
                </span>
              </li>
            </ul>
          </section>
        </div>

        <details class="panel p-5 text-[14px] text-ink-2" data-test="como-escolhe">
          <summary class="cursor-pointer font-semibold text-ink">Como o Lunna escolhe a promoção</summary>
          <ol class="mt-3 list-decimal space-y-1.5 pl-5">
            <li>Junta as promoções que o Mercado Livre oferece para o anúncio (campanhas, co-participação com rebate, relâmpago se autorizado).</li>
            <li>Fica com as que cabem entre a sua margem mínima e máxima (ou entre o valor mínimo e máximo) e que o Mercado Livre aceita.</li>
            <li>Escolhe a mais perto do alvo (mínima ou máxima), comparando o lucro por unidade em reais, sem os centavos. Empate: vence o menor preço.</li>
            <li>Enquanto a promoção atual vale, só troca se baixar o preço e continuar nos limites; o que subiria o preço espera ela acabar.</li>
            <li>Se nenhuma promoção do Mercado Livre cabe, cria o desconto por porcentagem no preço exato do alvo.</li>
          </ol>
        </details>
      </div>

      <!-- ===== ANÚNCIOS ===== -->
      <div v-else-if="tab === 'anuncios'" class="space-y-3" data-test="aba-anuncios">
        <div class="flex flex-wrap items-center gap-2">
          <button v-for="c in CHIPS" :key="c.value" type="button" :class="chip === c.value || (c.value === 'precisa_voce' && inNeeds) ? 'chip-active' : 'chip'" :data-test="`filtro-${c.value || 'todos'}`" @click="applyChip(c.value)">
            <span v-if="c.tone" class="h-2 w-2 rounded-full" :class="c.tone" aria-hidden="true" />{{ c.label }}
            <span v-if="c.value === 'campanhas' && response" class="chip-count" data-numeric>{{ int(response.promotions.length) }}</span>
            <span v-else-if="response && c.value && response.counts[c.value] !== undefined" class="chip-count" data-numeric>{{ int(response.counts[c.value] ?? 0) }}</span>
          </button>
          <div v-if="chip !== 'campanhas'" class="relative ml-auto w-full max-w-sm md:w-auto md:min-w-[320px]">
            <MagnifyingGlassIcon class="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input :value="filters.q" type="search" class="input h-10 w-full pl-10" placeholder="Buscar anúncio, título ou SKU" aria-label="Buscar anúncios"
              @input="promos.change({ q: ($event.target as HTMLInputElement).value }, true)" />
          </div>
        </div>
        <div v-if="inNeeds" class="flex flex-wrap items-center gap-2 rounded-panel bg-danger-soft/40 px-3 py-2" data-test="subfiltros-precisa">
          <span class="text-[13px] font-semibold text-ink-2">Tipo:</span>
          <button type="button" :class="chip === 'precisa_voce' ? 'chip-active' : 'chip'" data-test="filtro-precisa_voce-todos" @click="applyChip('precisa_voce')">
            Todos os tipos<span v-if="response" class="chip-count" data-numeric>{{ int(response.counts.precisa_voce ?? 0) }}</span>
          </button>
          <button v-for="n in NEED_CHIPS" :key="n.value" type="button" :class="chip === n.value ? 'chip-active' : 'chip'" :data-test="`filtro-${n.value}`" @click="applyChip(n.value)">
            {{ n.label }}<span v-if="response" class="chip-count" data-numeric>{{ int(response.counts[n.value] ?? 0) }}</span>
          </button>
        </div>
        <span v-if="dashboardChip" class="badge-info !py-1.5 !text-[14px]" data-test="filtro-visao-geral">
          {{ dashboardChip }}<span v-if="response?.counts[chip] !== undefined" class="ml-1 font-semibold" data-numeric>{{ int(response.counts[chip] ?? 0) }}</span>
          <button type="button" class="ml-1" aria-label="Tirar filtro" @click="applyChip('')"><XMarkIcon class="h-4 w-4" /></button>
        </span>
        <span v-if="filters.promotionId && chip !== 'campanhas'" class="badge-info !py-1.5 !text-[14px]">
          Campanha: {{ promotionName }}
          <button type="button" class="ml-1" aria-label="Tirar filtro de campanha" @click="promos.change({ promotionId: '' })"><XMarkIcon class="h-4 w-4" /></button>
        </span>

        <!-- campanhas do ML -->
        <div v-if="chip === 'campanhas'" class="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <div v-for="p in response?.promotions ?? []" :key="p.promotion_id" class="panel flex flex-col p-5">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="truncate text-[16px] font-bold text-ink" :title="p.name || p.label">{{ p.name || p.label }}</p>
                <p class="text-[13px] text-ink-3">{{ p.label }}</p>
              </div>
              <span :class="p.status === 'started' ? 'badge-success' : p.status === 'pending' ? 'badge-accent' : 'badge-neutral'">{{ p.status === 'started' ? 'Ativa' : p.status === 'pending' ? 'Programada' : p.status }}</span>
            </div>
            <p class="mt-2 text-[13px] text-ink-2">{{ p.start_date ? dateTimeShort(p.start_date) : '' }}<template v-if="p.finish_date"> até {{ dateTimeShort(p.finish_date) }}</template></p>
            <p class="mt-2 text-[13px] text-ink-2">{{ int(p.active_items) }} anúncios nela · {{ int(p.candidate_items) }} candidatos</p>
            <button type="button" class="nbtn-secondary mt-4 w-full" @click="showPromotion(p.promotion_id)">Ver anúncios <ChevronRightIcon class="h-4 w-4" aria-hidden="true" /></button>
          </div>
          <p v-if="!response?.promotions.length" class="panel col-span-full p-10 text-center text-ink-3">Nenhuma campanha lida da Central ainda.</p>
        </div>

        <div v-else class="panel overflow-clip">
          <table class="ntable table-fixed" style="--mt: 900px">
            <thead>
              <tr>
                <th scope="col" class="sticky top-16 z-10 w-[38%]">Anúncio</th>
                <th scope="col" class="sticky top-16 z-10 w-[18%]">Hoje</th>
                <th scope="col" class="sticky top-16 z-10 w-[24%]">Situação</th>
                <th scope="col" class="sticky top-16 z-10 w-[20%] !text-right"><span class="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              <template v-if="loading && !response">
                <tr v-for="i in 6" :key="i"><td colspan="4"><div class="h-12 animate-pulse rounded-[10px] bg-surface-2" /></td></tr>
              </template>
              <tr v-else-if="!response?.items.length">
                <td colspan="4" class="!py-14 text-center">
                  <CheckBadgeIcon class="mx-auto h-10 w-10 text-success" aria-hidden="true" />
                  <p class="mt-2 text-[16px] font-semibold text-ink">{{ filters.q ? `Nada encontrado para “${filters.q}”` : 'Nenhum anúncio neste filtro' }}</p>
                </td>
              </tr>
              <template v-for="row in response?.items ?? []" v-else :key="'group' in row ? row.key : row.item_id">
                <template v-if="'group' in row">
                  <tr class="cursor-pointer transition-colors hover:bg-surface-2" data-test="promo-group" @click="toggleGroup(row)">
                    <td>
                      <div class="flex items-start gap-3">
                        <button type="button" class="mt-3 shrink-0 rounded-md p-0.5 text-ink-2 hover:bg-surface-2" :aria-expanded="isOpen(row)" :aria-label="isOpen(row) ? 'Recolher variações' : 'Ver variações'">
                          <ChevronDownIcon v-if="isOpen(row)" class="h-5 w-5" aria-hidden="true" /><ChevronRightIcon v-else class="h-5 w-5" aria-hidden="true" />
                        </button>
                        <img v-if="row.thumbnail" :src="row.thumbnail" alt="" class="h-12 w-12 shrink-0 rounded-[10px] border border-line object-cover" loading="lazy" />
                        <div class="min-w-0">
                          <p class="line-clamp-2 text-[15px] font-semibold leading-snug text-ink" :title="row.title">{{ row.title }}</p>
                          <p class="mt-0.5 truncate text-[13px] text-ink-3">
                            {{ row.sku ?? 'produto' }} · {{ int(row.variations) }} {{ row.variations === 1 ? 'variação' : 'variações' }} · {{ int(row.count) }} anúncios
                            <template v-if="row.matched !== undefined && row.matched < row.count"> ({{ int(row.matched) }} no filtro)</template>
                          </p>
                          <button v-if="session.isAdmin" type="button" class="mt-1 text-[13px] font-semibold text-primary hover:underline" @click.stop="openGroupPanel(row)">
                            {{ groupPanel === row.key ? 'Fechar limites do produto' : 'Limites do produto' }}
                          </button>
                        </div>
                      </div>
                    </td>
                    <td>
                      <p class="text-[13px] text-ink-2">preço cheio</p>
                      <p class="text-[16px] font-bold text-ink" data-numeric>{{ brl(row.price_min) }}<template v-if="row.price_max > row.price_min"> a {{ brl(row.price_max) }}</template></p>
                    </td>
                    <td>
                      <span :class="SIMPLE_BADGE[groupState(row).top]">{{ SIMPLE_LABEL[groupState(row).top] }}</span>
                      <p class="mt-1 text-[12px] text-ink-3">{{ groupState(row).text }}</p>
                    </td>
                    <td class="text-right">
                      <button type="button" class="nbtn-ghost nbtn-sm" :aria-expanded="isOpen(row)" @click.stop="toggleGroup(row)">
                        {{ isOpen(row) ? 'Recolher' : `Ver ${row.count}` }}
                      </button>
                    </td>
                  </tr>
                  <tr v-if="groupPanel === row.key">
                    <td colspan="4" class="!bg-bg !p-4 shadow-[inset_4px_0_0_var(--primary)]">
                      <PromoPanelNovo
                        :detail="detail" :loading="detailLoading" :error="detailError" :is-admin="session.isAdmin" :saving="saving" :save-error="saveError"
                        :acting="acting" :action-result="actionResult" group-mode :group-count="row.count"
                        @save="promos.saveSettings" @apply="(t, sp) => promos.apply(t, sp)" @leave="() => promos.leave()" @automation="promos.setAutomation"
                      />
                    </td>
                  </tr>
                  <template v-if="isOpen(row)">
                    <template v-for="child in row.children" :key="child.item_id">
                      <PromoRowSimples :row="child" :selected="selected === child.item_id" nested :is-admin="session.isAdmin" :busy="busyIds.includes(child.item_id)" :no-promo="inNoPromo"
                        @best="ask('best', child)" @force="ask('force', child)"
                        @toggle="toggle(child)" @dismiss="ask('dismiss', child)" @undismiss="ask('undismiss', child)" @resolve="ask('resolve', child)" />
                      <tr v-if="selected === child.item_id && groupPanel !== row.key">
                        <td colspan="4" class="!bg-bg !p-4 shadow-[inset_4px_0_0_var(--primary)]">
                          <PromoPanelNovo
                            :detail="detail" :loading="detailLoading" :error="detailError" :is-admin="session.isAdmin" :saving="saving" :save-error="saveError"
                            :acting="acting" :action-result="actionResult" :review-busy="reviewBusy.includes(child.item_id)"
                            @save="promos.saveSettings" @apply="(t, sp) => promos.apply(t, sp)" @leave="() => promos.leave()" @automation="promos.setAutomation"
                            @review="(d) => promos.setReviewDismissed(child.item_id, d)"
                          />
                        </td>
                      </tr>
                    </template>
                  </template>
                </template>
                <template v-else>
                  <PromoRowSimples :row="row" :selected="selected === row.item_id" :is-admin="session.isAdmin" :busy="busyIds.includes(row.item_id)" :no-promo="inNoPromo"
                    @best="ask('best', row)" @force="ask('force', row)"
                    @toggle="toggle(row)" @dismiss="ask('dismiss', row)" @undismiss="ask('undismiss', row)" @resolve="ask('resolve', row)" />
                  <tr v-if="selected === row.item_id">
                    <td colspan="4" class="!bg-bg !p-4 shadow-[inset_4px_0_0_var(--primary)]">
                      <PromoPanelNovo
                        :detail="detail" :loading="detailLoading" :error="detailError" :is-admin="session.isAdmin" :saving="saving" :save-error="saveError"
                        :acting="acting" :action-result="actionResult" :review-busy="reviewBusy.includes(row.item_id)"
                        @save="promos.saveSettings" @apply="(t, sp) => promos.apply(t, sp)" @leave="() => promos.leave()" @automation="promos.setAutomation"
                        @review="(d) => promos.setReviewDismissed(row.item_id, d)"
                      />
                    </td>
                  </tr>
                </template>
              </template>
            </tbody>
          </table>
          <div v-if="response && response.total > 0" class="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-[14px] text-ink-2">
            <span>{{ int(response.total) }} {{ response.total === 1 ? 'linha' : 'linhas' }} · página {{ response.page }} de {{ pages }}</span>
            <div class="flex gap-2">
              <button type="button" class="nbtn-secondary nbtn-sm" :disabled="response.page <= 1" @click="promos.setPage(response.page - 1)">← Anterior</button>
              <button type="button" class="nbtn-secondary nbtn-sm" :disabled="response.page >= pages" @click="promos.setPage(response.page + 1)">Próxima →</button>
            </div>
          </div>
        </div>
      </div>

      <!-- ===== HISTÓRICO ===== -->
      <div v-else class="space-y-3" data-test="aba-historico">
        <div class="flex flex-wrap gap-2">
          <button type="button" :class="histView === 'mudancas' ? 'chip-active' : 'chip'" @click="histView = 'mudancas'; syncUrl()">Mudanças</button>
          <button type="button" :class="histView === 'rodadas' ? 'chip-active' : 'chip'" data-test="filtro-rodadas" @click="histView = 'rodadas'; syncUrl()">Rodadas da rotina</button>
        </div>
        <PromotionRoutinePanel v-if="histView === 'rodadas' && session.selectedAccountId" :client="promos.client" :account-id="session.selectedAccountId" :is-admin="session.isAdmin" />
        <div v-else class="panel overflow-x-auto">
          <table class="ntable">
            <thead>
              <tr>
                <th scope="col">Quando</th>
                <th scope="col">Anúncio</th>
                <th scope="col">O que fez</th>
                <th scope="col">De</th>
                <th scope="col">Para</th>
                <th scope="col">Resultado</th>
              </tr>
            </thead>
            <tbody>
              <tr v-if="historyLoading && !history.length"><td colspan="6" class="!py-8 text-center text-ink-3"><span class="nbtn-spin mr-2 align-middle text-primary" aria-hidden="true" />Carregando…</td></tr>
              <tr v-else-if="!history.length"><td colspan="6" class="!py-12 text-center text-ink-3">Nenhuma ação ainda.</td></tr>
              <tr v-for="a in history" :key="a.id">
                <td class="whitespace-nowrap text-[13px]">{{ dateTimeShort(a.created_at) }}<span class="block text-ink-3">{{ a.source_label }}<template v-if="a.user"> · {{ a.user }}</template></span></td>
                <td><span class="block max-w-[280px] truncate font-semibold text-ink" :title="a.title ?? ''">{{ a.title ?? a.item_id }}</span><span class="text-[13px] text-ink-3">{{ a.item_id }}</span></td>
                <td>{{ a.kind_label }}</td>
                <td class="text-[13px]">{{ a.from ? `${a.from.name} · ${brl(a.from.price)} · ${pct(a.from.margin_pct)}` : '—' }}</td>
                <td class="text-[13px]">{{ a.to ? `${a.to.name} · ${brl(a.to.price)} · ${pct(a.to.margin_pct)}` : '—' }}</td>
                <td>
                  <span :class="a.ok ? 'badge-success' : 'badge-danger'">{{ a.ok ? '✓ Feito' : '✕ Não feito' }}</span>
                  <span v-if="a.error" class="mt-1 block max-w-[320px] truncate text-[12px] text-ink-3" :title="a.error">{{ a.error }}</span>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="border-t border-line px-4 py-3 text-right"><button type="button" class="nbtn-ghost nbtn-sm" @click="promos.loadHistory"><ArrowPathIcon class="h-4 w-4" aria-hidden="true" /> Atualizar</button></div>
        </div>
      </div>
    </template>

    <VariationsDialog v-if="pending" :title="dialogText.title" :message="dialogText.message" :warning="dialogText.warning" :siblings="pending.siblings"
      :question="dialogLabels.question" :only-label="dialogLabels.only" :all-label="dialogLabels.all"
      :busy="busyIds.includes(pending.row.item_id)" @choose="(all) => pending && run(pending, all)" @cancel="pending = null" />
  </div>
</template>
