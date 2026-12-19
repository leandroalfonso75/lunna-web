<script setup lang="ts">
import AiBrands from '../../../components/ui/AiBrands.vue'
import { ArrowLeftIcon, ArrowPathIcon, ArrowTopRightOnSquareIcon, ArrowUturnLeftIcon, ExclamationTriangleIcon, MegaphoneIcon, PencilSquareIcon, PhotoIcon } from '@heroicons/vue/24/outline'
import StockLedger from '../../../components/produtos/StockLedger.vue'
import ErpProductEditor from '../../../components/produtos/ErpProductEditor.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue'
import { usePageHeader } from '../../../composables/usePageHeader'
import { apiErrorMessage } from '../../../lib/apiErrors'
import { KIND_LABELS, catalogClient, type ErpCatalogProduct, type ErpExportPreview, type ErpStockInfo } from '../../../lib/catalogProducts'
import { brl, dateTimeShort } from '../../../lib/format'
import { useToast } from '../../../composables/useToast'
import { useSessionStore } from '../../../stores/session'

/**
 * `/produtos/ficha/:erpId` — ficha completa de um produto vindo do ERP (migração de 27/11/2026), aberta pelo id dele (ou
 * de uma variação) no ERP. Estoque e custo vêm da cópia sincronizada: o custo é o PEPS do histórico de entradas e o
 * estoque do kit é o do componente que acaba primeiro (não editáveis).
 * 28/11/2026: anúncios vinculados por canal de venda e "Editar" (salvar apenas no Lunna ou no Lunna e no ERP); campo
 * salvo só no Lunna aparece como "ajustado no Lunna", com o valor do ERP e a opção de voltar a ele.
 * 11/12/2026 (pedido do dono): o produto criado no Lunna, depois de pronto, usa esta mesma ficha
 * (`/produtos/ficha/lunna-<id>`), com estoque e custo do Lunna e "Salvar" só no Lunna enquanto não estiver no ERP.
 */
const route = useRoute()
const { $api } = useNuxtApp()
const client = catalogClient($api as never)
const header = usePageHeader()

const product = ref<ErpCatalogProduct | null>(null)
const error = ref('')
const loading = ref(true)
const thumbs = ref<Record<number, string>>({})
const big = ref<number | null>(null)
const session = useSessionStore()
const toast = useToast()
const reimporting = ref(false)
const editing = ref(false)
const resetting = ref('')

function loadThumbs() {
  for (const a of (product.value?.assets ?? []).filter((x) => x.kind === 'foto' && !thumbs.value[x.id])) {
    client.assetBlob(a.id).then((b) => { thumbs.value = { ...thumbs.value, [a.id]: URL.createObjectURL(b) } }).catch(() => {})
  }
}
function onSaved(saved: ErpCatalogProduct) {
  product.value = saved
  editing.value = false
  loadThumbs()
}

/** Campos salvos só no Lunna: o valor do ERP fica guardado; "voltar ao do ERP" restaura. */
const overrides = computed(() => product.value?.local_overrides ?? {})
const isAdjusted = (key: string) => key in overrides.value
const OVERRIDE_LABELS: Record<string, string> = {
  name: 'Nome', sku: 'SKU', gtin: 'GTIN / EAN', unit: 'Unidade', ncm: 'NCM', cest: 'CEST', icms_origin: 'Origem', brand: 'Marca', category: 'Categoria',
  warranty: 'Garantia', supplier: 'Fornecedor', notes: 'Observações', description: 'Descrição', price: 'Preço de venda', weight_net: 'Peso líquido',
  weight_gross: 'Peso bruto', package_width: 'Largura', package_height: 'Altura', package_length: 'Comprimento', stock_control: 'Controla estoque',
  min_stock: 'Estoque mínimo', max_stock: 'Estoque máximo', location: 'Localização', preparation_days: 'Dias para preparar', seo_title: 'Título SEO',
  seo_description: 'Descrição SEO', keywords: 'Palavras-chave', video_url: 'Vídeo', kit_components: 'Componentes do kit', variations: 'Variações', images: 'Fotos'
}
const erpValueText = (key: string) => {
  const v = overrides.value[key]?.erp_value
  if (key === 'images') return 'as fotos do ERP'
  if (key === 'variations' || key === 'kit_components') return 'o cadastro do ERP'
  if (v === null || v === undefined || v === '') return 'vazio'
  if (typeof v === 'boolean') return v ? 'Sim' : 'Não'
  if (key === 'price') return brl(Number(v))
  const s = String(v)
  return s.length > 80 ? `${s.slice(0, 80)}…` : s
}
async function resetField(key: string) {
  if (!product.value || resetting.value) return
  resetting.value = key
  try {
    product.value = await client.resetOverride(product.value.id, key)
    if (key === 'images') { Object.values(thumbs.value).forEach((u) => URL.revokeObjectURL(u)); thumbs.value = {} }
    loadThumbs()
    toast.success(`${OVERRIDE_LABELS[key] ?? key}: voltou ao valor do ${product.value.erp_name ?? 'ERP'}.`)
  } catch (e) {
    toast.error(apiErrorMessage(e, 'Não foi possível voltar ao valor do ERP.'))
  } finally {
    resetting.value = ''
  }
}

/** "Reimportar do ERP": relê agora a ficha (dados, fotos, variações e kit); a atualização automática também roda sozinha. */
// Exportar para o ERP (produto criado no Lunna, 11/12/2026): prévia com confirmação; SKU já existente → vincular.
const exportPreview = ref<ErpExportPreview | null>(null)
const exporting = ref(false)
/** Motivo da recusa, dentro da própria confirmação (11/12/2026: o aviso sumia e parecia que nada tinha acontecido). */
const exportError = ref('')
async function openExport() {
  if (!product.value) return
  exporting.value = true
  try {
    exportError.value = ''
    exportPreview.value = await client.erpExportPreview(product.value.id)
  } catch (e) {
    toast.error(apiErrorMessage(e, 'Não foi possível preparar a exportação agora.'))
  } finally {
    exporting.value = false
  }
}
async function confirmExport() {
  if (!product.value || !exportPreview.value || exporting.value) return
  exporting.value = true
  exportError.value = ''
  const link = exportPreview.value.status === 'exists'
  try {
    const r = await client.erpExport(product.value.id, link)
    exportPreview.value = null
    toast.success(link ? `Produto vinculado ao cadastro do ERP (código ${r.olist_id}).` : `Produto criado no ERP (código ${r.olist_id}).`)
    r.warnings.forEach((w) => toast.error(w))
    product.value = r.product
    await navigateTo(`/produtos/ficha/${r.olist_id}`, { replace: true })
  } catch (e) {
    exportError.value = apiErrorMessage(e, 'O ERP não aceitou a exportação. Nada foi criado.')
    toast.error(exportError.value)
  } finally {
    exporting.value = false
  }
}

// vindo de Produtos › Criados no Lunna › Editar (14/12/2026): abre direto o editor
watch(product, (v) => { if (v && route.query.editar === '1') editing.value = true }, { once: true })
// vindo do Criar Produto com IA ("Exportar para o ERP"): abre a confirmação assim que a ficha carregar
watch(product, (v) => { if (v && lunna.value && route.query.exportar === '1' && !exportPreview.value && !exporting.value) openExport() }, { once: true })

async function reimport() {
  if (!product.value || reimporting.value) return
  reimporting.value = true
  try {
    product.value = await client.reimport(product.value.id)
    Object.values(thumbs.value).forEach((u) => URL.revokeObjectURL(u))
    thumbs.value = {}
    for (const a of product.value.assets.filter((x) => x.kind === 'foto')) {
      client.assetBlob(a.id).then((b) => { thumbs.value = { ...thumbs.value, [a.id]: URL.createObjectURL(b) } }).catch(() => {})
    }
    toast.success('Ficha relida do ERP.')
  } catch (e) {
    toast.error(apiErrorMessage(e, 'Não foi possível reimportar agora.'))
  } finally {
    reimporting.value = false
  }
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const param = String(route.params.erpId)
    product.value = param.startsWith('lunna-')
      ? (await client.get(param.slice(6))) as unknown as ErpCatalogProduct
      : await client.byErp(param)
    loadThumbs()
  } catch (e) {
    error.value = apiErrorMessage(e, 'Não foi possível abrir a ficha.')
  } finally {
    loading.value = false
  }
}
onMounted(load)
onBeforeUnmount(() => Object.values(thumbs.value).forEach((u) => URL.revokeObjectURL(u)))

watchEffect(() => {
  header.state.title = product.value?.name ?? 'Ficha do produto'
  header.state.subtitle = product.value ? (lunna.value ? 'Produtos · criado no Lunna' : `Produtos · ficha do ${product.value.erp_name ?? 'ERP'}`) : 'Produtos'
  header.state.sync = null
  header.state.generatedAt = null
  header.state.refreshing = loading.value
  header.state.onRefresh = load
})

const p = computed(() => product.value)
/** Custo e estoque controlados no Lunna (Configurações › Empresa, 14/12/2026): "Lançar estoque" na ficha. */
const ledgerOpen = ref(false)
/** Produto criado no Lunna (ainda fora do ERP): mesma ficha, estoque e custo do Lunna. */
const lunna = computed(() => (product.value as unknown as { source?: string } | null)?.source === 'lunna')
const photos = computed(() => (p.value?.assets ?? []).filter((a) => a.kind === 'foto' && !a.variation_key))
const variationPhotos = (key?: string) => (p.value?.assets ?? []).filter((a) => a.kind === 'foto' && a.variation_key === key)
const stockOf = (key?: string): ErpStockInfo | null => (key && p.value?.erp_stock?.variations[key]) || null
const qty = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 }))
const num = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v))
const ORIGIN: Record<number, string> = {
  0: '0 · Nacional', 1: '1 · Estrangeira (importação direta)', 2: '2 · Estrangeira (mercado interno)', 3: '3 · Nacional, conteúdo importado > 40%',
  4: '4 · Nacional (processos básicos)', 5: '5 · Nacional, conteúdo importado ≤ 40%', 6: '6 · Estrangeira sem similar (importação direta)',
  7: '7 · Estrangeira sem similar (mercado interno)', 8: '8 · Nacional, conteúdo importado > 70%'
}
/** O componente que limita o kit (o que acaba primeiro). */
const limiting = (s: ErpStockInfo | null) => (s?.parts.length ? [...s.parts].sort((a, b) => a.kits - b.kits)[0] : null)

const facts = computed(() => {
  const x = p.value
  if (!x) return []
  const dims = x.package_width || x.package_height || x.package_length ? `${x.package_width ?? '—'} × ${x.package_height ?? '—'} × ${x.package_length ?? '—'} cm (L × A × C)` : null
  return [
    ['SKU', x.sku, ['sku']], ['GTIN / EAN', x.gtin, ['gtin']], ['Unidade', x.unit, ['unit']], ['NCM', x.ncm, ['ncm']], ['CEST', x.cest, ['cest']],
    ['Origem', x.icms_origin !== null && x.icms_origin !== undefined ? ORIGIN[x.icms_origin] ?? String(x.icms_origin) : null, ['icms_origin']],
    ['Marca', x.brand, ['brand']], ['Categoria', x.category, ['category']], ['Garantia', x.warranty, ['warranty']], ['Fornecedor', x.supplier, ['supplier']],
    ['Peso líquido', num(x.weight_net) ? `${qty(num(x.weight_net))} kg` : null, ['weight_net']], ['Peso bruto', num(x.weight_gross) ? `${qty(num(x.weight_gross))} kg` : null, ['weight_gross']],
    ['Embalagem', dims, ['package_width', 'package_height', 'package_length']], ['Controla estoque', x.stock_control ? 'Sim' : 'Não', ['stock_control']],
    ['Estoque mínimo', num(x.min_stock) ? qty(num(x.min_stock)) : null, ['min_stock']], ['Estoque máximo', num(x.max_stock) ? qty(num(x.max_stock)) : null, ['max_stock']],
    ['Localização', x.location, ['location']], ['Dias para preparar', x.preparation_days, ['preparation_days']], ['Vídeo', x.video_url, ['video_url']],
    ['Título SEO', x.seo_title, ['seo_title']], ['Descrição SEO', x.seo_description, ['seo_description']], ['Palavras-chave', x.keywords, ['keywords']], ['Observações', x.notes, ['notes']]
  ] as [string, string | number | null, string[]][]
})

/** A descrição do ERP às vezes vem em HTML (copiada de editor): a ficha mostra o texto, com as quebras dos parágrafos. */
const descriptionText = computed(() => {
  const d = p.value?.description ?? ''
  if (!/<[a-z][\s\S]*>/i.test(d)) return d
  const withBreaks = d.replace(/<\s*br\s*\/?>/gi, '\n').replace(/<\/(p|div|li|h[1-6])\s*>/gi, '\n').replace(/<li[^>]*>/gi, '• ')
  if (typeof DOMParser === 'undefined') return withBreaks.replace(/<[^>]+>/g, '')
  const text = new DOMParser().parseFromString(withBreaks, 'text/html').body.textContent ?? ''
  return text.replace(/\n{3,}/g, '\n\n').trim()
})

/** Campos do ERP sem lugar próprio na ficha (para conferência). */
const extras = computed(() => {
  const raw = p.value?.erp_payload ?? {}
  const pick: [string, string][] = [['unidadePorCaixa', 'Unidades por caixa'], ['tags', 'Tags'], ['tributacao', 'Tributação'], ['codigoListaServicos', 'Código de serviço']]
  return pick.map(([k, label]) => [label, JSON.stringify(raw[k] ?? null)] as [string, string]).filter(([, v]) => v !== 'null' && v !== '""' && v !== '[]')
})
</script>

<template>
  <div class="page space-y-5" data-test="ficha-erp">
    <header class="flex flex-wrap items-start justify-between gap-4">
      <div class="min-w-0">
        <NuxtLink to="/produtos" class="btn-link inline-flex items-center gap-1"><ArrowLeftIcon class="h-4 w-4" aria-hidden="true" /> Produtos</NuxtLink>
        <h1 class="page-title mt-2">{{ p?.name ?? 'Ficha do produto' }}</h1>
        <div v-if="p" class="mt-2 flex flex-wrap items-center gap-2 text-[13px] text-ink-2">
          <span class="pill-primary">{{ KIND_LABELS[p.kind] }}</span>
          <span class="pill-neutral font-mono">{{ p.sku }}</span>
          <span v-if="lunna">Criado no Lunna · ainda não exportado para o ERP</span>
          <span v-else>Copiado do {{ p.erp_name ?? 'ERP' }} (id {{ p.erp_id }})<template v-if="p.erp_synced_at"> em {{ dateTimeShort(p.erp_synced_at) }}</template> · o ERP manda nos dados; atualiza sozinha quando o produto muda lá</span>
        </div>
      </div>
      <div v-if="p && session.isAdmin && !editing" class="flex shrink-0 flex-wrap gap-2">
        <NuxtLink v-if="lunna" :to="`/produtos/ia/${p.id}`" class="btn-secondary" data-test="ficha-abrir-ia">Fotos e textos com IA</NuxtLink>
        <AiBrands v-if="lunna" use="image" />
        <button v-if="lunna" type="button" class="btn-secondary" data-test="ficha-lancar-estoque" @click="ledgerOpen = !ledgerOpen">Lançar estoque</button>
        <button v-if="lunna" type="button" class="btn-secondary" :disabled="exporting" data-test="ficha-exportar-erp" @click="openExport">Exportar para o ERP</button>
        <button v-else type="button" class="btn-secondary" :disabled="reimporting" data-test="reimportar-erp" @click="reimport">
          <ArrowPathIcon class="h-4 w-4" :class="{ 'animate-spin': reimporting }" aria-hidden="true" />
          {{ reimporting ? 'Relendo no ERP…' : `Reimportar do ${p.erp_name ?? 'ERP'}` }}
        </button>
        <button type="button" class="btn-primary" data-test="ficha-editar-botao" @click="editing = true">
          <PencilSquareIcon class="h-4 w-4" aria-hidden="true" /> Editar
        </button>
        <!-- Anunciar / Publicar (30/11/2026) -->
        <NuxtLink :to="`/produtos/anunciar/${p.id}`" class="btn-primary" data-test="ficha-anunciar">Anunciar</NuxtLink>
      </div>
    </header>

    <StockLedger v-if="ledgerOpen && p" :product-id="p.id" :can-edit="session.isAdmin" @close="ledgerOpen = false" @changed="load" />

    <section v-if="exportPreview && p" class="card space-y-3 border-primary p-5" role="dialog" aria-label="Exportar para o ERP" data-test="exportar-erp-confirmar">
      <template v-if="exportPreview.status === 'exists' && exportPreview.existing">
        <p class="text-[15px] font-semibold text-ink">O SKU {{ exportPreview.existing.sku }} já existe no ERP</p>
        <p class="text-[13px] text-ink-2">Cadastro encontrado: <strong>{{ exportPreview.existing.name }}</strong> (código {{ exportPreview.existing.id }}). Para não duplicar, nada será criado: o produto do Lunna passa a usar esse cadastro (estoque e custo vêm do ERP).</p>
      </template>
      <template v-else>
        <p class="text-[15px] font-semibold text-ink">Criar este produto no ERP?</p>
        <p class="text-[13px] text-ink-2"><strong>Vai para o ERP:</strong> {{ exportPreview.preview.sends.join(', ') }}.</p>
        <p v-if="exportPreview.preview.ignored.length" class="text-[13px] text-ink-3"><strong>Fica só no Lunna</strong> (o ERP não tem esse campo): {{ exportPreview.preview.ignored.join('; ') }}.</p>
        <p v-for="w in exportPreview.preview.warnings ?? []" :key="w" class="rounded-card border border-warning bg-warning-soft px-3 py-2 text-[13px] text-ink" data-test="exportar-erp-aviso">{{ w }}</p>
        <p class="text-[12px] text-ink-3">Depois de criado, estoque e custo passam a vir do ERP, como nos demais produtos.</p>
      </template>
      <p v-if="exporting" class="text-[13px] text-ink-2" role="status" data-test="exportar-erp-enviando">Enviando ao ERP… pode levar alguns segundos; não feche a página.</p>
      <p v-if="exportError" class="rounded-card border border-danger bg-danger-soft p-3 text-[13px] text-danger" role="alert" data-test="exportar-erp-erro">{{ exportError }}</p>
      <div class="flex gap-2">
        <button type="button" class="btn-primary" :disabled="exporting" data-test="exportar-erp-ok" @click="confirmExport">{{ exporting ? 'Enviando…' : exportPreview.status === 'exists' ? 'Vincular ao cadastro do ERP' : 'Criar no ERP' }}</button>
        <button type="button" class="btn-secondary" :disabled="exporting" @click="exportPreview = null; exportError = ''">Cancelar</button>
      </div>
    </section>

    <p v-if="loading && !p" class="card p-8 text-center text-ink-3">Carregando a ficha…</p>
    <div v-else-if="error" class="card p-8 text-center" role="alert">
      <p class="text-[15px] font-semibold text-ink">{{ error }}</p>
      <NuxtLink to="/produtos" class="btn-secondary mt-4 inline-flex">Voltar para Produtos</NuxtLink>
    </div>

    <ErpProductEditor v-else-if="p && editing" :product="p" :thumbs="thumbs" @saved="onSaved" @cancel="editing = false" @thumb="(id, url) => (thumbs = { ...thumbs, [id]: url })" />

    <template v-else-if="p">
      <!-- ajustes feitos só no Lunna -->
      <div v-if="Object.keys(overrides).length" class="rounded-panel border border-warning bg-warning-soft px-4 py-3 text-[14px] text-ink" data-test="ficha-ajustes">
        <p class="font-semibold">Ajustado no Lunna ({{ Object.keys(overrides).length }}) — diferente do {{ p.erp_name ?? 'ERP' }}</p>
        <p class="text-[13px] text-ink-2">A atualização automática e o "Reimportar" não sobrescrevem estes campos.</p>
        <ul class="mt-2 space-y-1 text-[13px]">
          <li v-for="(ov, key) in overrides" :key="key" class="flex flex-wrap items-center gap-x-2">
            <strong>{{ OVERRIDE_LABELS[key] ?? key }}</strong>
            <span class="text-ink-2">no {{ p.erp_name ?? 'ERP' }}: {{ erpValueText(String(key)) }}</span>
            <span v-if="ov.user || ov.at" class="text-ink-3">· {{ ov.user ?? '' }} {{ ov.at ? dateTimeShort(ov.at) : '' }}</span>
            <button v-if="session.isAdmin" type="button" class="btn-link inline-flex items-center gap-1" :disabled="!!resetting" :data-test="`voltar-erp-${key}`" @click="resetField(String(key))">
              <ArrowUturnLeftIcon class="h-3.5 w-3.5" aria-hidden="true" /> {{ resetting === key ? 'Voltando…' : `voltar ao do ${p.erp_name ?? 'ERP'}` }}
            </button>
          </li>
        </ul>
      </div>

      <!-- indicadores -->
      <div class="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div class="card p-4"><p class="text-[13px] font-semibold text-ink-2">Preço de venda</p><p class="mt-1 text-[24px] font-bold text-ink" data-numeric>{{ p.price !== null ? brl(Number(p.price)) : '—' }}</p><p class="text-[13px] text-ink-3"><span v-if="isAdjusted('price')" class="pill-warning !py-0 text-[11px]">ajustado no Lunna</span><template v-else>{{ lunna ? 'no Lunna' : `no ${p.erp_name ?? 'ERP'}` }}</template></p></div>
        <div class="card p-4" data-test="ficha-estoque">
          <p class="text-[13px] font-semibold text-ink-2">{{ p.kind === 'kit' ? 'Estoque do kit' : 'Estoque disponível' }}</p>
          <p class="mt-1 text-[24px] font-bold text-ink" data-numeric>{{ qty(p.kind === 'variations' ? p.erp_stock?.total_stock : p.erp_stock?.stock) }}</p>
          <p class="text-[13px] text-ink-3">{{ lunna ? 'cadastrado no Lunna (usado no Anunciar)' : p.kind === 'kit' ? 'o do componente que acaba primeiro' : p.kind === 'variations' ? 'somando as variações (kits pelo componente)' : 'no depósito do ERP' }}</p>
        </div>
        <div class="card p-4" data-test="ficha-custo">
          <p class="text-[13px] font-semibold text-ink-2">{{ lunna ? 'Custo' : 'Custo (PEPS)' }}</p>
          <p class="mt-1 text-[24px] font-bold text-ink" data-numeric>{{ p.erp_stock?.cost !== null && p.erp_stock?.cost !== undefined ? brl(p.erp_stock.cost) : '—' }}</p>
          <p class="text-[13px] text-ink-3">{{ lunna ? 'cadastrado no Lunna' : p.kind === 'kit' ? 'soma dos componentes' : p.kind === 'variations' ? 'por variação, na tabela abaixo' : 'custo das entradas de estoque' }}</p>
        </div>
        <div class="card p-4"><p class="text-[13px] font-semibold text-ink-2">Fotos</p><p class="mt-1 text-[24px] font-bold text-ink" data-numeric>{{ p.assets.filter((a) => a.kind === 'foto').length }}</p><p class="text-[13px] text-ink-3"><span v-if="isAdjusted('images')" class="pill-warning !py-0 text-[11px]">ajustadas no Lunna</span><template v-else>{{ lunna ? 'aprovadas no Criar Produto com IA' : 'baixadas para o Lunna, na ordem do ERP' }}</template></p></div>
      </div>

      <div v-if="p.erp_warnings?.length" class="flex gap-3 rounded-panel border border-warning bg-warning-soft px-4 py-3 text-[14px] text-ink" data-test="ficha-avisos">
        <ExclamationTriangleIcon class="h-5 w-5 shrink-0 text-warning" aria-hidden="true" />
        <div><p class="font-semibold">Pontos para conferir no cadastro do ERP</p><ul class="mt-1 list-disc pl-5"><li v-for="w in p.erp_warnings" :key="w">{{ w }}</li></ul></div>
      </div>

      <!-- anúncios vinculados, por canal de venda -->
      <section class="card p-5" data-test="ficha-anuncios">
        <h2 class="section-title mb-1 flex items-center gap-2"><MegaphoneIcon class="h-5 w-5 text-primary" aria-hidden="true" /> Anúncios vinculados</h2>
        <p class="mb-3 text-[13px] text-ink-3">Ligados pelo SKU do produto e das variações. Anúncio com variações aparece uma vez (o anúncio principal).</p>
        <div class="space-y-4">
          <div v-for="ch in p.channels ?? []" :key="ch.key" :data-test="`canal-${ch.key}`">
            <div class="flex flex-wrap items-baseline gap-2">
              <h3 class="text-[15px] font-semibold text-ink">{{ ch.name }}</h3>
              <span class="text-[13px] text-ink-3">{{ !ch.connected ? 'canal não conectado' : `${ch.listings.length} ${ch.listings.length === 1 ? 'anúncio' : 'anúncios'}` }}</span>
            </div>
            <p v-if="ch.connected && !ch.listings.length" class="mt-1 text-[14px] text-ink-3">Nenhum anúncio vinculado neste canal.</p>
            <table v-else-if="ch.listings.length" class="mt-2 w-full text-[13px]">
              <thead><tr class="border-b border-line text-left text-ink-2"><th class="px-3 py-2">Anúncio</th><th class="px-3 py-2">Código</th><th class="px-3 py-2">Status</th><th class="px-3 py-2">Conta</th><th class="px-3 py-2">SKUs vinculados</th><th class="px-3 py-2"></th></tr></thead>
              <tbody>
                <tr v-for="l in ch.listings" :key="l.id" class="border-b border-line align-middle">
                  <td class="px-3 py-2">
                    <div class="flex items-center gap-2">
                      <img v-if="l.thumbnail" :src="l.thumbnail" alt="" class="h-10 w-10 shrink-0 rounded border border-line bg-white object-contain" />
                      <span class="min-w-0">{{ l.title ?? '—' }}<span v-if="l.variations" class="ml-1 text-ink-3">· {{ l.variations }} variações</span><span v-if="l.catalog" class="pill-neutral ml-1 !py-0">catálogo</span></span>
                    </div>
                  </td>
                  <td class="px-3 py-2 font-mono">{{ l.id }}</td>
                  <td class="px-3 py-2"><span :class="l.status === 'active' ? 'pill-success' : l.status === 'paused' ? 'pill-warning' : 'pill-neutral'">{{ l.status_label }}</span></td>
                  <td class="px-3 py-2">{{ l.account ?? '—' }}</td>
                  <td class="px-3 py-2 font-mono text-[12px]">{{ l.skus.join(', ') }}</td>
                  <td class="px-3 py-2 text-right"><a v-if="l.url" :href="l.url" target="_blank" rel="noopener" class="btn-link inline-flex items-center gap-1">Abrir <ArrowTopRightOnSquareIcon class="h-3.5 w-3.5" aria-hidden="true" /></a></td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <!-- fotos -->
      <section class="card p-5" data-test="ficha-fotos">
        <h2 class="section-title mb-3">Fotos do produto</h2>
        <div v-if="photos.length" class="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-8">
          <button v-for="(a, i) in photos" :key="a.id" type="button" class="relative aspect-square overflow-hidden rounded-[10px] border border-line bg-surface-2" :title="`Foto ${i + 1}`" @click="big = a.id">
            <img v-if="thumbs[a.id]" :src="thumbs[a.id]" :alt="`Foto ${i + 1} de ${p.name}`" class="h-full w-full object-contain" />
            <PhotoIcon v-else class="m-auto h-8 w-8 text-ink-3" aria-hidden="true" />
            <span class="absolute left-1 top-1 rounded bg-surface px-1.5 text-[11px] font-semibold text-ink-2">{{ i + 1 }}</span>
          </button>
        </div>
        <p v-else class="text-[14px] text-ink-3">O ERP não tem fotos deste produto.</p>
      </section>

      <!-- kit -->
      <section v-if="p.kind === 'kit'" class="card overflow-hidden" data-test="ficha-kit">
        <div class="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-4">
          <h2 class="section-title">Componentes do kit</h2>
          <p class="text-[14px] text-ink-2">Estoque do kit: <strong class="text-ink">{{ qty(p.erp_stock?.stock) }}</strong><template v-if="limiting(p.erp_stock)"> · limitado por {{ limiting(p.erp_stock)?.sku }}</template></p>
        </div>
        <table class="mt-3 w-full text-[13px]">
          <thead><tr class="border-b border-line text-left text-ink-2"><th class="px-4 py-2">SKU</th><th class="px-4 py-2">Produto</th><th class="px-4 py-2 text-right">Qtd. no kit</th><th class="px-4 py-2 text-right">Disponível</th><th class="px-4 py-2 text-right">Dá para montar</th><th class="px-4 py-2 text-right">Custo (PEPS)</th></tr></thead>
          <tbody>
            <tr v-for="c in p.erp_stock?.parts ?? []" :key="c.sku" class="border-b border-line">
              <td class="px-4 py-2 font-mono">{{ c.sku }}</td><td class="px-4 py-2">{{ c.name ?? (c.found ? '' : 'não está ativo no ERP') }}</td>
              <td class="px-4 py-2 text-right">{{ qty(c.quantity) }}</td><td class="px-4 py-2 text-right">{{ qty(c.available) }}</td>
              <td class="px-4 py-2 text-right font-semibold">{{ qty(c.kits) }}</td><td class="px-4 py-2 text-right">{{ c.cost !== null ? brl(c.cost) : '—' }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- variações -->
      <section v-if="p.kind === 'variations'" class="card overflow-hidden" data-test="ficha-variacoes">
        <div class="px-5 pt-4"><h2 class="section-title">Variações ({{ p.variations.length }})</h2><p class="text-[13px] text-ink-3">Tipos de variação: {{ p.variation_axes.join(', ') || '—' }}. Variação que é kit: estoque do componente que acaba primeiro.</p></div>
        <table class="mt-3 w-full text-[13px]">
          <thead>
            <tr class="border-b border-line text-left text-ink-2">
              <th v-for="ax in p.variation_axes" :key="ax" class="px-4 py-2">{{ ax }}</th>
              <th class="px-4 py-2">SKU</th><th class="px-4 py-2">GTIN</th><th class="px-4 py-2 text-right">Preço</th>
              <th class="px-4 py-2 text-right">Estoque</th><th class="px-4 py-2 text-right">Estoque no ERP</th><th class="px-4 py-2 text-right">Custo (PEPS)</th><th class="px-4 py-2">Fotos</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="v in p.variations" :key="v.key" class="border-b border-line align-top">
              <td v-for="ax in p.variation_axes" :key="ax" class="px-4 py-2 font-semibold">{{ v.attrs[ax] || '—' }}</td>
              <td class="px-4 py-2 font-mono">{{ v.sku }}<span v-if="v.kit" class="pill-primary ml-1 !py-0">kit</span>
                <span v-if="v.kit" class="mt-1 block text-[12px] text-ink-3">{{ (stockOf(v.key)?.parts ?? []).map((c) => `${qty(c.quantity)}× ${c.sku} (${qty(c.available)} disp.)`).join(' + ') }}</span>
              </td>
              <td class="px-4 py-2">{{ v.gtin || '—' }}</td>
              <td class="px-4 py-2 text-right">{{ v.price !== null ? brl(Number(v.price)) : '—' }}</td>
              <td class="px-4 py-2 text-right font-semibold" :title="v.kit && limiting(stockOf(v.key)) ? `limitado por ${limiting(stockOf(v.key))?.sku}` : ''">{{ qty(stockOf(v.key)?.stock) }}</td>
              <td class="px-4 py-2 text-right text-ink-3">{{ qty(v.stock) }}</td>
              <td class="px-4 py-2 text-right">{{ stockOf(v.key)?.cost !== null && stockOf(v.key)?.cost !== undefined ? brl(stockOf(v.key)!.cost!) : '—' }}</td>
              <td class="px-4 py-2">
                <div class="flex gap-1">
                  <img v-for="a in variationPhotos(v.key).slice(0, 4)" :key="a.id" :src="thumbs[a.id]" alt="" class="h-9 w-9 rounded border border-line object-contain" />
                  <span v-if="variationPhotos(v.key).length > 4" class="self-center text-[12px] text-ink-3">+{{ variationPhotos(v.key).length - 4 }}</span>
                  <span v-if="!variationPhotos(v.key).length" class="text-ink-3">as do produto</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- cadastro -->
      <section class="card p-5" data-test="ficha-dados">
        <h2 class="section-title mb-3">Dados do cadastro</h2>
        <dl class="grid gap-x-8 gap-y-3 text-[14px] sm:grid-cols-2 lg:grid-cols-3">
          <div v-for="[label, value, keys] in facts" :key="label">
            <dt class="text-[13px] text-ink-3">{{ label }}<span v-if="keys.some(isAdjusted)" class="pill-warning ml-1 !py-0 text-[11px]">ajustado no Lunna</span></dt>
            <dd class="break-words text-ink">{{ value ?? '—' }}</dd>
          </div>
        </dl>
      </section>

      <section class="card p-5" data-test="ficha-descricao">
        <h2 class="section-title mb-3">Descrição</h2>
        <p v-if="p.description" class="whitespace-pre-line text-[14px] leading-relaxed text-ink">{{ descriptionText }}</p>
        <p v-else class="text-[14px] text-ink-3">Sem descrição no ERP.</p>
      </section>

      <section v-if="extras.length" class="card p-5">
        <h2 class="section-title mb-3">Outros dados do ERP</h2>
        <dl class="grid gap-x-8 gap-y-2 text-[13px] sm:grid-cols-2"><div v-for="[label, value] in extras" :key="label"><dt class="text-ink-3">{{ label }}</dt><dd class="break-words font-mono text-ink-2">{{ value }}</dd></div></dl>
      </section>
    </template>

    <!-- foto ampliada -->
    <div v-if="big !== null" class="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6" role="dialog" aria-label="Foto ampliada" @click="big = null">
      <img :src="thumbs[big]" alt="Foto ampliada" class="max-h-full max-w-full rounded-panel bg-white object-contain" />
    </div>
  </div>
</template>
