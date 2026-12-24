<script setup lang="ts">
import {
  ArrowRightIcon, ArrowUturnLeftIcon, ArrowsPointingOutIcon, Bars3Icon, CheckIcon, ChevronDownIcon, ClockIcon, FingerPrintIcon,
  HandRaisedIcon, LockClosedIcon, ShieldCheckIcon, SparklesIcon, XMarkIcon
} from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ScreenFrame from './ScreenFrame.vue'
import {
  CREDIT_BONUS, DEMO_MESSAGE, FOUNDER_MESSAGE, IMAGE_PACKS, IMAGE_VALIDITY_MONTHS, PLAN_INCLUDES, PLANS, WAITLIST_MESSAGE,
  money, whatsappLink
} from '../../lib/landing'
import '@fontsource-variable/plus-jakarta-sans'

/**
 * Página inicial pública do Lunna (23/12/2026, proposta). Ordem pedida pelo dono: promessa; funções por grupo, com telas
 * reais e dados fictícios; como funciona; planos, limites de IA, imagens e Cliente Colaborador; para quem é; dúvidas. Só o que está
 * pronto no sistema; nada de Radar nem estoque; várias contas só nos planos que permitem; sem logotipo nem cores do Mercado Livre.
 */
const config = useRuntimeConfig()
const wa = (text: string) => whatsappLink(config.public.whatsappNumber as string, text)
const demoLink = wa(DEMO_MESSAGE)
const siteUrl = String(config.public.siteUrl || '').replace(/\/$/, '')

useHead({
  title: 'Ads, promoções, anúncios e atendimento do Mercado Livre, resolvidos num só lugar',
  link: [{ rel: 'canonical', href: `${siteUrl}/` }],
  meta: [
    { name: 'description', content: 'Ads, promoções, anúncios e atendimento do Mercado Livre num só lugar, com a IA do Claude e do Gemini já incluída. Demonstração de 20 minutos e teste de 15 dias, sem cartão.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: 'Lunna · Ads, promoções, anúncios e atendimento do Mercado Livre, resolvidos num só lugar' },
    { property: 'og:description', content: 'Análise de Ads, promoções no automático, anúncios com IA e atendimento com resposta sugerida, com o lucro de cada decisão. Para quem vende no Mercado Livre, com Olist ou sem ERP.' },
    { property: 'og:url', content: `${siteUrl}/` },
    { property: 'og:image', content: `${siteUrl}/landing/og.png` },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: 'Lunna: Ads, promoções, anúncios e atendimento do Mercado Livre num só lugar' },
    { property: 'og:locale', content: 'pt_BR' },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:image', content: `${siteUrl}/landing/og.png` }
  ]
})

// --- barra fixa, menu do celular e CTA inferior ---------------------------------------------------------------------
const menuOpen = ref(false)
const pastHero = ref(false)
const scrolled = ref(false)
const hero = ref<HTMLElement | null>(null)
let heroObserver: IntersectionObserver | null = null
let revealObserver: IntersectionObserver | null = null
let groupObserver: IntersectionObserver | null = null
function onScroll() { scrolled.value = window.scrollY > 8 }

onMounted(() => {
  onScroll()
  window.addEventListener('scroll', onScroll, { passive: true })
  if (hero.value) {
    heroObserver = new IntersectionObserver(([e]) => { pastHero.value = !(e?.isIntersecting ?? true) }, { threshold: 0 })
    heroObserver.observe(hero.value)
  }
  // entrada suave por rolagem (desligada em prefers-reduced-motion pelo CSS)
  revealObserver = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); revealObserver?.unobserve(e.target) }
  }, { rootMargin: '0px 0px -8% 0px' })
  document.querySelectorAll('.lp [data-reveal]').forEach((el) => revealObserver?.observe(el))
  groupObserver = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) currentGroup.value = e.target.id
  }, { rootMargin: '-45% 0px -50% 0px' })
  document.querySelectorAll('.lp .group-row').forEach((el) => groupObserver?.observe(el))
  window.addEventListener('keydown', onKey)
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  heroObserver?.disconnect()
  revealObserver?.disconnect()
  groupObserver?.disconnect()
  window.removeEventListener('keydown', onKey)
})

const NAV = [
  { href: '#destaques', label: 'Destaques' },
  { href: '#funcoes', label: 'Funções' },
  { href: '#ia', label: 'IA incluída' },
  { href: '#como-funciona', label: 'Como funciona' },
  { href: '#planos', label: 'Planos' },
  { href: '#duvidas', label: 'Dúvidas' }
]

const TRUST = [
  { icon: FingerPrintIcon, text: 'Você conecta pelo login oficial do Mercado Livre, sem passar senha' },
  { icon: HandRaisedIcon, text: 'Toda alteração na sua conta pede a sua confirmação ou segue uma rotina que você ligou' },
  { icon: LockClosedIcon, text: 'Você retira o acesso quando quiser' },
  { icon: ShieldCheckIcon, text: 'Dados tratados conforme a LGPD' }
]

// --- funções por grupo (só o que está pronto no sistema em 23/12/2026) ------------------------------------------------
// Cada item troca a tela ao lado (no celular, abre como sanfona). Recortes focados, com dados fictícios.
type Shot = { src: string; alt: string; width: number; height: number }
type Ai = 'text' | 'image'
type Item = { title: string; line: string; shot: Shot; ai?: Ai }
const T = (name: string, alt: string, width: number, height: number): Shot => ({ src: `/landing/telas/${name}.webp`, alt, width, height })
// Ordem pedida pelo dono (23/12/2026): Ads, promoções e anúncios primeiro; atendimento depois.
const GROUPS: { id: string; label: string; title: string; lead: string; items: Item[] }[] = [
  {
    id: 'crescimento', label: 'Ads, promoções e anúncios', title: 'Saiba o que mexer hoje', lead: 'Ads, promoções e anúncios com a margem na frente.',
    items: [
      { title: 'Análise de Ads', line: 'O que mexer agora: ações ordenadas pelo dinheiro em jogo, com o motivo e o passo a passo.', shot: T('cr-ads', 'Análise de Ads do Lunna: estancar desperdício, com o investimento perdido, o que está acontecendo e o passo a passo', 1284, 1436) },
      { title: 'Promoções pela margem real', line: 'A oferta de hoje com o lucro por unidade, já descontado o Ads.', shot: T('cr-promo', 'Oferta de hoje de um anúncio no Lunna com o lucro real por unidade', 1080, 577) },
      { title: 'Promoções no automático', line: 'Você define a margem mínima e a máxima; a rotina escolhe a melhor oferta, com análise dos rebates, e aplica sozinha. Começa desligada: você liga quando quiser.', shot: T('cr-limites', 'Limites de margem de um anúncio no Lunna', 1080, 1084) },
      { title: 'Criar anúncio com IA', line: 'A partir das referências do produto, a IA preenche títulos, descrição, ficha técnica e categoria e gera as fotos. Você revisa e publica no Mercado Livre.', shot: T('cr-criar', 'Criar Produto com IA no Lunna com os títulos e a descrição sugeridos', 1400, 1870), ai: 'image' },
      { title: 'Editar anúncio com IA', line: 'Sugestões para vender mais em cada anúncio e edição com IA de título, ficha técnica, descrição e fotos, gravada no Mercado Livre com a sua confirmação.', shot: T('cr-melhorar', 'Sugestões do Lunna para vender mais, com os botões para alterar ficha técnica e descrição com IA', 1400, 1492), ai: 'image' },
      { title: 'Curva ABC', line: 'Quem traz o faturamento, com visitas, vendas e conversão de cada anúncio.', shot: T('cr-abc', 'Curva ABC do Lunna com as curvas A, B e C e a lista de anúncios', 1400, 1500) }
    ]
  },
  {
    id: 'operacao', label: 'Operação', title: 'Sua conta inteira, do anúncio ao lucro', lead: 'Veja o dia e cada venda com a conta fechada.',
    items: [
      { title: 'O que precisa de você hoje', line: 'Alertas do dia, do mais urgente ao que pode esperar.', shot: T('op-atencao', 'Lista Precisa da sua atenção na Visão geral do Lunna', 1336, 656) },
      { title: 'Resumo do período', line: 'Faturamento, pedidos, ticket médio, lucro pós Ads e investimento em Ads.', shot: T('op-resumo', 'Indicadores do período na Visão geral do Lunna', 1336, 1148) },
      { title: 'Lucro por anúncio', line: 'Custo, comissão, frete, imposto e lucro antes e depois de Ads, em cada anúncio.', shot: T('op-anuncios', 'Tabela de anúncios do Lunna com as colunas de custo e lucro', 819, 692) },
      { title: 'A conta do lucro das vendas', line: 'Tarifa, frete, imposto, custo do produto e Ads somados no período.', shot: T('op-vendas', 'Resumo das vendas do Lunna com faturamento, tarifas, custos e lucro', 1352, 1238) },
      { title: 'Calculadora de preços', line: 'Informe o custo e veja o preço sugerido no Clássico e no Premium, lado a lado, e qual deixa mais lucro.', shot: T('op-calc', 'Calculadora de Preços do Lunna com Clássico e Premium lado a lado', 1095, 400) }
    ]
  },
  {
    id: 'atendimento', label: 'Atendimento', title: 'Nada fica sem resposta', lead: 'O que espera por você aparece primeiro, com a resposta já sugerida.',
    items: [
      { title: 'Reclamações a atender', line: 'O que atender, o que está aberto e o que dá para contestar, com o prazo de cada uma.', shot: T('at-reclamacoes', 'Tela de Reclamações do Lunna com os cartões A atender, Abertas e Contestar', 1400, 1060) },
      { title: 'Contestação sugerida pela IA', line: 'A IA junta as provas da venda e escreve o texto da contestação, com os pontos fracos do caso. Você revisa e cola no Mercado Livre.', shot: T('at-contestar', 'Assistente de contestação do Lunna com as provas reunidas e o texto sugerido pela IA', 1352, 1150), ai: 'text' },
      { title: 'Gestão de devoluções', line: 'Saiba em quais devoluções você teve prejuízo e quanto. Descubra as devoluções sem a respectiva nota, emita em dois cliques (Agência e Flex, com Olist) e deixe de pagar imposto desnecessário.', shot: T('at-devolucoes', 'Devoluções no Lunna: custo total, custo por tipo, motivos que mais custam e a guia Sem nota de devolução', 1352, 646) },
      { title: 'Perguntas com resposta sugerida', line: 'A IA lê o anúncio, as fotos e as respostas que você já deu e sugere a resposta. Você revisa e envia.', shot: T('at-perguntas', 'Pergunta de comprador no Lunna com a resposta sugerida pela IA', 1352, 856), ai: 'text' },
      { title: 'Mensagens pós-venda', line: 'Responda pelo Lunna com respostas padrão ou uma sugestão da IA, com anexos.', shot: T('at-mensagem', 'Conversa pós-venda no Lunna com a caixa de resposta e a sugestão por IA', 1352, 820), ai: 'text' }
    ]
  },
  {
    id: 'gestao', label: 'Gestão', title: 'O mês fechado, sem planilha', lead: 'Do faturamento ao dinheiro na conta.',
    items: [
      { title: 'Vendas x dinheiro no Mercado Pago', line: 'Conciliação dos repasses: o que você vendeu no Mercado Livre contra o que entrou na conta do Mercado Pago, venda a venda.', shot: T('ge-repasses', 'Repasses no Lunna: vendas previstas comparadas ao pagamento e ao crédito no Mercado Pago', 1400, 1423) },
      { title: 'Indicadores do mês', line: 'Receita, lucro pós Ads, margens, TACOS e custo do Mercado Livre, comparados ao período anterior.', shot: T('ge-dre', 'Indicadores do Financeiro do Lunna comparados ao período anterior', 1352, 892) },
      { title: 'DRE e despesas linha a linha', line: 'Cada despesa com o peso na receita e a variação, conferida com o extrato do Mercado Livre.', shot: T('ge-despesas', 'Despesas do período no Financeiro do Lunna', 1352, 1400) },
      { title: 'Equipe com permissão', line: 'Administradores e membros, com acesso escolhido por seção.', shot: T('ge-usuarios', 'Usuários da empresa no Lunna', 1400, 1000) }
    ]
  }
]

// faixa "O que muda na sua rotina": cada bloco abre o item correspondente em Funções
const HIGHLIGHTS: { title: string; text: string; group: string; item: number; shot: string; ai?: Ai; chip?: string }[] = [
  { title: 'Análise de Ads', text: 'O que mexer agora, por ordem do dinheiro em jogo, com passo a passo.', group: 'crescimento', item: 0, shot: 'b-ads' },
  { title: 'Promoções pela margem, no automático', text: 'Você define a margem mínima; o Lunna escolhe a melhor oferta, com análise dos rebates, e pode aplicar sozinho.', group: 'crescimento', item: 2, shot: 'b-promo', chip: 'Rotina automática: aplica sozinha dentro da sua margem' },
  { title: 'Crie anúncios com IA', text: 'Títulos, descrição, ficha técnica e fotos a partir das referências do seu produto, prontos para revisar e publicar.', group: 'crescimento', item: 3, shot: 'b-criar', ai: 'image' },
  { title: 'Melhore os anúncios que já existem', text: 'Sugestões para vender mais e edição com IA, do título às fotos.', group: 'crescimento', item: 4, shot: 'b-melhorar', ai: 'image' },
  { title: 'Atendimento com resposta e contestação sugeridas', text: 'Reclamações, perguntas e mensagens com o texto já escrito pela IA. Você revisa e envia.', group: 'atendimento', item: 1, shot: 'b-atend', ai: 'text' },
  { title: 'Vendas x dinheiro na conta', text: 'O que o Mercado Livre vendeu contra o que entrou no Mercado Pago, venda a venda.', group: 'gestao', item: 0, shot: 'b-repasses' }
]
const AI_LOGOS = { text: [{ name: 'Claude', src: '/brands/claude.svg' }], image: [{ name: 'Claude', src: '/brands/claude.svg' }, { name: 'Gemini', src: '/brands/gemini.svg' }] }
function goTo(groupId: string, i: number) {
  pick(groupId, i)
  mobileOpen.value = { ...mobileOpen.value, [groupId]: i }
}

const activeItem = ref<Record<string, number>>(Object.fromEntries(GROUPS.map((g) => [g.id, 0])))
const mobileOpen = ref<Record<string, number | null>>(Object.fromEntries(GROUPS.map((g) => [g.id, 0])))
function pick(groupId: string, i: number) { activeItem.value = { ...activeItem.value, [groupId]: i } }
function toggleMobile(groupId: string, i: number) { mobileOpen.value = { ...mobileOpen.value, [groupId]: mobileOpen.value[groupId] === i ? null : i } }
const currentGroup = ref(GROUPS[0]?.id ?? 'crescimento')

// tela ampliada (Esc ou toque fecha)
const zoom = ref<Shot | null>(null)
function openZoom(s: Shot) { zoom.value = s }
function onKey(e: KeyboardEvent) { if (e.key === 'Escape') zoom.value = null }

const STEPS = [
  { n: 1, title: 'Conectar', text: 'Você autoriza o Lunna no próprio Mercado Livre e, se usar, no Olist. Sem passar senha.', chips: ['Mercado Livre', 'Olist (opcional)'] },
  { n: 2, title: 'Conferir custos', text: 'Juntos, conferimos custos, imposto e despesas, para a conta do lucro fechar.', chips: [] },
  { n: 3, title: 'Usar', text: 'Uma aula de 1 hora e três ações para fazer na primeira semana.', chips: [] }
]

const GUARANTEE = [
  { icon: SparklesIcon, title: 'Implantação com a gente', text: `${money(497)} no mensal e inclusa no anual: conexões, conferência de custos e impostos e uma aula de 1 hora.` },
  { icon: ClockIcon, title: '15 dias de teste, sem cartão', text: 'Depois da demonstração, com todas as funções. O teste termina sozinho.' },
  { icon: ArrowUturnLeftIcon, title: '7 dias para desistir', text: 'Depois de contratar, você desiste e recebe de volta tudo o que pagou.' }
]

// --- planos ------------------------------------------------------------------------------------------------------------
const annual = ref(true)
const perMonthAnnual = (p: { annual: number }) => p.annual / 12
const savingsMonths = 2

const FAQ = [
  { q: 'Preciso passar minha senha do Mercado Livre?', a: 'Não. Você autoriza o Lunna na tela oficial do Mercado Livre, sem passar senha, e pode retirar a autorização quando quiser.' },
  { q: 'O Lunna altera meus anúncios sozinho?', a: 'Só com a sua confirmação ou por uma rotina que você mesmo ligar. As rotinas automáticas começam desligadas e, ligadas, agem dentro dos limites de margem e dos horários que você define.' },
  { q: 'Como funciona o teste de 15 dias?', a: 'Depois da demonstração, liberamos 15 dias com todas as funções, 150 gerações de texto por IA e 5 créditos para imagens, sem cobrança. O teste termina sozinho: a assinatura só começa se você confirmar e pagar.' },
  { q: 'Preciso de cartão para testar?', a: 'Não. O teste não pede cartão nem gera cobrança automática.' },
  { q: 'E se eu não gostar depois de contratar?', a: 'Você tem 7 dias, contados da assinatura ou do primeiro pagamento, para desistir e receber de volta tudo o que pagou, inclusive a implantação.' },
  { q: 'Funciona sem ERP? E com outro ERP?', a: 'Funciona sem ERP: você cadastra os custos no próprio Lunna, inclusive se vende com CPF. Com ERP, hoje o Lunna trabalha só com o Olist. Se você usa outro, entre na lista de espera.' },
  { q: 'A IA tem custo extra? Preciso assinar o Claude ou o Gemini?', a: 'Não precisa assinar nenhuma IA por fora: o Claude e o Gemini já vêm ligados ao Lunna, sem chave nem configuração. A IA de texto (respostas, contestações, títulos, ficha técnica e descrição) está no plano, com um limite mensal de gerações: 300 no Início, 1.000 no Crescimento e 2.000 no Escala. As imagens usam créditos (1 imagem = 1 crédito): a assinatura dá 20 créditos por mês no mensal ou 240 no anual, que entram 7 dias depois da assinatura e valem 12 meses. Se precisar de mais, compre um pacote; o preço aparece antes e você confirma.' },
  { q: 'Posso conectar mais de uma conta do Mercado Livre?', a: 'Sim, conforme o plano: o Início conecta 1 conta, o Crescimento até 3 e o Escala até 6. As contas da mesma empresa ficam no mesmo Lunna, cada uma com as suas configurações.' },
  { q: 'Vocês veem ou usam meus dados?', a: 'Seus dados não são vendidos, não aparecem para outros clientes e não são usados para outro fim, nem em benefício de lojas nossas. A equipe só acessa a sua conta para suporte que você pedir, segurança ou manutenção, e isso fica registrado.' },
  { q: 'Posso cancelar quando quiser?', a: 'No plano mensal, sim, sem multa, e o acesso continua até o fim do período pago. No anual, você recebe de volta o valor pago menos os meses já iniciados, calculados pelo preço mensal do mesmo plano.' },
  { q: 'O Lunna é do Mercado Livre?', a: 'Não. O Lunna é um produto independente. Não pertence ao Mercado Livre, ao Mercado Pago ou à Olist, nem é operado ou endossado por eles.' }
]
const openFaq = ref<number | null>(0)

const year = computed(() => new Date().getFullYear())
</script>

<template>
  <div class="lp">
    <a href="#conteudo" class="skip">Pular para o conteúdo</a>

    <!-- barra superior fixa -->
    <header class="topbar" :class="{ 'topbar-solid': scrolled || menuOpen }">
      <div class="wrap flex h-16 items-center justify-between gap-4">
        <a href="#topo" class="flex items-center gap-2" aria-label="Lunna, início">
          <img src="/brand/lunna-logo-h.webp" alt="Lunna" width="887" height="256" class="h-9 w-auto sm:h-10" />
        </a>
        <nav class="hidden items-center gap-7 lg:flex" aria-label="Seções">
          <a v-for="n in NAV" :key="n.href" :href="n.href" class="navlink">{{ n.label }}</a>
        </nav>
        <div class="flex items-center gap-2 sm:gap-4">
          <NuxtLink to="/login" class="navlink hidden sm:inline">Entrar</NuxtLink>
          <a :href="demoLink" target="_blank" rel="noopener" class="cta cta-sm" data-test="lp-cta-topo">
            <svg class="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.8 14.03c-.25.69-1.44 1.32-2 1.37-.51.05-1 .24-3.36-.7-2.84-1.12-4.63-4.03-4.77-4.22-.14-.19-1.14-1.52-1.14-2.9 0-1.38.72-2.06.98-2.34.25-.28.55-.35.74-.35h.53c.17 0 .4-.06.62.48.25.6.84 2.06.91 2.21.07.15.12.32.02.51-.1.19-.15.31-.29.48-.15.17-.31.38-.44.51-.15.15-.3.31-.13.6.17.29.76 1.25 1.63 2.03 1.12 1 2.06 1.31 2.35 1.46.29.15.46.12.63-.07.17-.19.73-.85.93-1.14.19-.29.39-.24.65-.15.27.1 1.7.8 1.99.95.29.15.48.22.55.34.07.12.07.69-.18 1.38Z" /></svg>
            <span class="hidden min-[400px]:inline">Agendar demonstração</span><span class="min-[400px]:hidden">Demonstração</span>
          </a>
          <button type="button" class="menu-btn lg:hidden" :aria-expanded="menuOpen" aria-controls="menu-celular" :aria-label="menuOpen ? 'Fechar menu' : 'Abrir menu'" @click="menuOpen = !menuOpen">
            <component :is="menuOpen ? XMarkIcon : Bars3Icon" class="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
      </div>
      <nav v-if="menuOpen" id="menu-celular" class="wrap flex flex-col gap-1 pb-4 lg:hidden" aria-label="Seções">
        <a v-for="n in NAV" :key="n.href" :href="n.href" class="mobile-link" @click="menuOpen = false">{{ n.label }}</a>
        <NuxtLink to="/login" class="mobile-link">Entrar</NuxtLink>
      </nav>
    </header>

    <main id="conteudo">
      <!-- 1. PROMESSA -->
      <section id="topo" ref="hero" class="dark-band hero">
        <div class="moon" aria-hidden="true" />
        <svg class="arc" viewBox="0 0 900 900" aria-hidden="true"><defs><linearGradient id="arco" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#c9d5ff" stop-opacity=".55" /><stop offset=".5" stop-color="#8ea6ff" stop-opacity=".12" /><stop offset="1" stop-color="#b9a3ff" stop-opacity="0" /></linearGradient></defs><circle cx="450" cy="450" r="449" fill="none" stroke="url(#arco)" stroke-width="1" /></svg>
        
        <div class="wrap relative pt-28 sm:pt-36">
          <div class="mx-auto max-w-5xl text-center">
            <p class="eyebrow-dark">Para quem vende no Mercado Livre</p>
            <h1 class="h1">Ads, promoções, anúncios e atendimento. <span class="grad">Tudo resolvido num só lugar.</span></h1>
            <p class="lead-dark mx-auto mt-6 max-w-2xl">O Lunna reúne a rotina da sua conta do Mercado Livre e mostra o lucro de cada decisão antes de você confirmar. Se preferir, as promoções rodam sozinhas, dentro da margem que você definir.</p>
            <div class="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a :href="demoLink" target="_blank" rel="noopener" class="cta cta-lg" data-test="lp-cta-hero">Agendar demonstração <ArrowRightIcon class="h-5 w-5" aria-hidden="true" /></a>
              <NuxtLink to="/login" class="ghost-dark cta-lg">Entrar</NuxtLink>
            </div>
            <p class="mt-4 text-[14px] text-white/65">Demonstração de 20 minutos pelo WhatsApp. Depois, você testa por 15 dias, sem cartão.</p>
            <p class="ai-seal mx-auto mt-6" data-test="lp-selo-ia">
              <span class="ai-seal-logos"><img src="/brands/claude.svg" alt="" width="22" height="22" /><span>Claude</span><img src="/brands/gemini.svg" alt="" width="22" height="22" /><span>Gemini</span></span>
              <span>IA do Claude e do Gemini já incluída. Você não contrata nada à parte.</span>
            </p>
          </div>

          <div class="hero-stage">
            <div class="hero-tilt">
              <ScreenFrame src="/landing/telas/hero.webp" srcset="/landing/telas/hero-800.webp 800w, /landing/telas/hero.webp 1600w" sizes="(max-width: 1100px) 100vw, 1080px" alt="Visão geral do Lunna com os alertas do dia, faturamento, pedidos e lucro pós Ads" :width="1600" :height="1020" eager dark />
            </div>
            <img src="/landing/telas/card-lucro.webp" alt="A conta do lucro de uma venda no Lunna: valor da venda, tarifa, frete, imposto, despesas, custo e lucro pós Ads" width="526" height="850" class="float float-a" loading="eager" decoding="async" />
            <img src="/landing/telas/card-ads.webp" alt="Cartão da Análise de Ads do Lunna: estancar desperdício, com o valor perdido e o que está acontecendo" width="924" height="640" class="float float-b" loading="lazy" decoding="async" />
            <img src="/landing/telas/card-oferta.webp" alt="Cartão do Lunna: oferta de hoje com o lucro real por unidade" width="758" height="278" class="float float-c" loading="eager" decoding="async" />
          </div>

          <ul class="trust" aria-label="Segurança">
            <li v-for="t in TRUST" :key="t.text"><component :is="t.icon" class="h-5 w-5 shrink-0 text-[#9fb4ff]" aria-hidden="true" /><span>{{ t.text }}</span></li>
          </ul>
          <p class="pb-16 pt-6 text-center text-[14px] text-white/65">Feito por quem vende. O Lunna nasceu dentro de uma loja que atende compradores do Mercado Livre todos os dias.</p>
        </div>
      </section>

      <!-- 1b. DESTAQUES -->
      <section id="destaques" class="soft-band">
        <div class="wrap py-20 sm:py-28">
          <div class="mx-auto max-w-2xl text-center" data-reveal>
            <p class="eyebrow">Destaques</p>
            <h2 class="h2">O que muda na sua rotina</h2>
          </div>
          <ul class="bento" role="list">
            <li v-for="(h, i) in HIGHLIGHTS" :key="h.title" class="bento-cell" :class="i < 2 ? 'bento-wide' : ''" data-reveal>
              <a :href="`#${h.group}`" class="bento-card" :data-test="`lp-destaque-${i}`" @click="goTo(h.group, h.item)">
                <span class="bento-shot"><img :src="`/landing/telas/${h.shot}.webp`" alt="" loading="lazy" decoding="async" /><span v-if="h.chip" class="bento-chip"><ClockIcon class="h-4 w-4 shrink-0" aria-hidden="true" />{{ h.chip }}</span></span>
                <span class="bento-body">
                  <span class="bento-title">{{ h.title }}
                    <span v-if="h.ai" class="ai-tag" :title="`Usa ${AI_LOGOS[h.ai].map((l) => l.name).join(' e ')}`"><img v-for="l in AI_LOGOS[h.ai]" :key="l.name" :src="l.src" :alt="l.name" width="16" height="16" /></span>
                  </span>
                  <span class="bento-text">{{ h.text }}</span>
                  <span class="bento-more">Ver a tela <ArrowRightIcon class="h-4 w-4" aria-hidden="true" /></span>
                </span>
              </a>
            </li>
          </ul>
        </div>
      </section>

      <!-- 2. FUNÇÕES -->
      <section id="funcoes" class="light-band">
        <nav class="subbar" aria-label="Grupos de funções">
          <div class="wrap flex gap-1 overflow-x-auto py-2">
            <a v-for="g in GROUPS" :key="g.id" :href="`#${g.id}`" class="pill" :class="{ 'pill-on': currentGroup === g.id }" :aria-current="currentGroup === g.id ? 'true' : undefined">{{ g.label }}</a>
          </div>
        </nav>
        <div class="wrap py-20 sm:py-28">
          <div class="mx-auto max-w-2xl text-center" data-reveal>
            <p class="eyebrow">Funções</p>
            <h2 class="h2">Quatro frentes da sua operação, uma tela só</h2>
            <p class="lead mt-4">Todas as funções estão em todos os planos. Toque em cada item para ver a tela.</p>
          </div>

          <div class="mt-16 space-y-24 sm:space-y-28">
            <article v-for="g in GROUPS" :id="g.id" :key="g.id" class="group-row">
              <div class="group-text">
                <p class="eyebrow">{{ g.label }}</p>
                <h3 class="h3">{{ g.title }}</h3>
                <p class="lead mt-3">{{ g.lead }}</p>

                <!-- computador: itens que trocam a tela -->
                <ul class="items-desk mt-6" role="list">
                  <li v-for="(it, i) in g.items" :key="it.title">
                    <button type="button" class="item" :class="{ 'item-on': activeItem[g.id] === i }" :aria-pressed="activeItem[g.id] === i" :data-test="`lp-item-${g.id}-${i}`" @click="pick(g.id, i)" @mouseenter="pick(g.id, i)" @focus="pick(g.id, i)">
                      <span class="item-title">{{ it.title }}<span v-if="it.ai" class="ai-tag" :title="`Usa ${AI_LOGOS[it.ai].map((l) => l.name).join(' e ')}`"><img v-for="l in AI_LOGOS[it.ai]" :key="l.name" :src="l.src" :alt="l.name" width="16" height="16" /></span></span>
                      <span class="item-line">{{ it.line }}</span>
                    </button>
                  </li>
                </ul>

                <!-- celular: sanfona com a tela dentro -->
                <ul class="items-mob mt-6" role="list">
                  <li v-for="(it, i) in g.items" :key="it.title" class="acc">
                    <button type="button" class="acc-q" :aria-expanded="mobileOpen[g.id] === i" :aria-controls="`acc-${g.id}-${i}`" @click="toggleMobile(g.id, i)">
                      <span>{{ it.title }}<span v-if="it.ai" class="ai-tag"><img v-for="l in AI_LOGOS[it.ai]" :key="l.name" :src="l.src" :alt="l.name" width="16" height="16" /></span></span><ChevronDownIcon class="h-5 w-5 shrink-0 transition-transform" :class="{ 'rotate-180': mobileOpen[g.id] === i }" aria-hidden="true" />
                    </button>
                    <div v-show="mobileOpen[g.id] === i" :id="`acc-${g.id}-${i}`" class="acc-a">
                      <p class="text-[15px] leading-relaxed text-[#4a5068]">{{ it.line }}</p>
                      <button type="button" class="zoom-btn mt-3" :aria-label="`Ampliar a tela: ${it.title}`" @click="openZoom(it.shot)">
                        <ScreenFrame v-bind="it.shot" />
                      </button>
                    </div>
                  </li>
                </ul>
              </div>

              <div class="group-shot">
                <button type="button" class="zoom-btn shot-box" :aria-label="`Ampliar a tela: ${g.items[activeItem[g.id] ?? 0]!.title}`" @click="openZoom(g.items[activeItem[g.id] ?? 0]!.shot)">
                  <Transition name="swap" mode="out-in">
                    <ScreenFrame :key="activeItem[g.id]" v-bind="g.items[activeItem[g.id] ?? 0]!.shot" />
                  </Transition>
                  <span class="zoom-hint"><ArrowsPointingOutIcon class="h-4 w-4" aria-hidden="true" /> Ampliar</span>
                </button>
              </div>
            </article>
          </div>
        </div>
      </section>

      <!-- 2b. IA INCLUÍDA -->
      <section id="ia" class="dark-band">
        <div class="moon moon-ia" aria-hidden="true" />
        <div class="wrap relative py-20 sm:py-28">
          <div class="mx-auto max-w-3xl text-center" data-reveal>
            <p class="eyebrow-dark">IA incluída</p>
            <h2 class="h2 text-white">O melhor da inteligência artificial, já dentro do seu sistema.</h2>
            <p class="lead-dark mx-auto mt-5 max-w-2xl">Chega de assinar IA por fora e de comprar agente que não entrega o que prometeu. No Lunna a IA já vem ligada às suas vendas, anúncios e atendimento. É uma assinatura só: você entra e usa.</p>
          </div>
          <div class="ai-cols">
            <article class="ai-col" data-reveal>
              <p class="ai-brand"><img src="/brands/claude.svg" alt="" width="28" height="28" /> Claude <span class="ai-maker">Anthropic</span></p>
              <p class="ai-role">Escreve e analisa</p>
              <ul class="mt-4 space-y-2.5">
                <li v-for="t in ['Respostas a perguntas e mensagens de compradores', 'Texto das contestações de reclamações', 'Títulos, ficha técnica e descrição dos anúncios', 'Sugestões para melhorar os anúncios', 'Plano de ação de Ads', 'Conferência das imagens geradas pelo Gemini']" :key="t" class="flex gap-2.5 text-[15px] text-white/80"><CheckIcon class="mt-0.5 h-5 w-5 shrink-0 text-[#9fb4ff]" aria-hidden="true" />{{ t }}</li>
              </ul>
            </article>
            <article class="ai-col" data-reveal>
              <p class="ai-brand"><img src="/brands/gemini.svg" alt="" width="28" height="28" /> Gemini <span class="ai-maker">Google</span></p>
              <p class="ai-role">Cria as fotos dos seus anúncios</p>
              <ul class="mt-4 space-y-2.5">
                <li v-for="t in ['Capa com fundo branco a partir da foto real', 'Fotos de uso, ambiente e detalhe', 'Artes com medidas, benefícios e o que vem na caixa']" :key="t" class="flex gap-2.5 text-[15px] text-white/80"><CheckIcon class="mt-0.5 h-5 w-5 shrink-0 text-[#9fb4ff]" aria-hidden="true" />{{ t }}</li>
              </ul>
              <p class="mt-4 rounded-[12px] border border-white/12 bg-white/[.04] px-3 py-2 text-[14px] text-white/85"><strong class="text-white">1 imagem = 1 crédito</strong> · <a href="#creditos" class="font-semibold text-[#c9d5ff] underline-offset-4 hover:underline">ver a tabela de créditos abaixo</a></p>
            </article>
          </div>
          <p class="mx-auto mt-8 max-w-2xl text-center text-[14px] leading-relaxed text-white/70" data-reveal>A IA de texto está incluída no plano, com limite mensal. As imagens usam créditos: a assinatura dá um bônus de 20 por mês no mensal ou 240 no anual, e você pode comprar pacotes avulsos. Você revisa tudo antes de publicar.</p>
          <p class="mx-auto mt-3 max-w-2xl text-center text-[12px] leading-relaxed text-white/60">Claude é marca da Anthropic e Gemini é marca do Google. O Lunna usa esses modelos e não é afiliado, patrocinado nem endossado por essas empresas.</p>
        </div>
      </section>

      <!-- 3. COMO FUNCIONA -->
      <section id="como-funciona" class="soft-band">
        <div class="wrap py-20 sm:py-28">
          <div class="mx-auto max-w-2xl text-center" data-reveal>
            <p class="eyebrow">Como funciona</p>
            <h2 class="h2">Em três dias você vê o lucro real das suas vendas</h2>
          </div>
          <ol class="steps">
            <li v-for="s in STEPS" :key="s.n" class="step" data-reveal>
              <span class="step-n" aria-hidden="true">Dia {{ s.n }}</span>
              <h3 class="step-title"><span class="sr-only">Dia {{ s.n }}: </span>{{ s.title }}</h3>
              <p class="mt-2 text-[15px] leading-relaxed text-[#4a5068]">{{ s.text }}</p>
              <p v-if="s.chips.length" class="mt-4 flex flex-wrap gap-2"><span v-for="c in s.chips" :key="c" class="chip">{{ c }}</span></p>
            </li>
          </ol>
          <div class="mt-12 text-center" data-reveal>
            <a :href="demoLink" target="_blank" rel="noopener" class="cta cta-lg">Agendar demonstração <ArrowRightIcon class="h-5 w-5" aria-hidden="true" /></a>
          </div>
        </div>
      </section>

      <!-- 4. PLANOS -->
      <section id="planos" class="dark-band">
        <div class="moon moon-low" aria-hidden="true" />
        <div class="wrap relative py-20 sm:py-28">
          <div class="mx-auto max-w-2xl text-center" data-reveal>
            <p class="eyebrow-dark">Planos</p>
            <h2 class="h2 text-white">Todas as funções em todos os planos. Muda só o volume.</h2>
          </div>

          <div class="toggle" role="group" aria-label="Forma de pagamento">
            <button type="button" :aria-pressed="!annual" :class="{ on: !annual }" @click="annual = false">Mensal</button>
            <button type="button" :aria-pressed="annual" :class="{ on: annual }" @click="annual = true">Anual <span class="toggle-tag">pague 10 meses</span></button>
          </div>

          <div class="plans">
            <article v-for="p in PLANS" :key="p.key" class="plan" :class="{ 'plan-hi': p.note }" data-reveal>
              <p v-if="p.note" class="plan-note">{{ p.note }}</p>
              <h3 class="plan-name">{{ p.name }}</h3>
              <p class="text-[14px] text-white/70">{{ p.sales }}</p>
              <p class="mt-6 flex items-baseline gap-1 text-white">
                <span class="plan-price" data-numeric>{{ annual ? money(p.annual) : money(p.monthly) }}</span>
                <span class="text-[15px] text-white/70">{{ annual ? '/ano' : '/mês' }}</span>
              </p>
              <p class="mt-1 h-5 text-[13px] text-white/60">{{ annual ? `equivale a ${money(perMonthAnnual(p), true)} por mês · ${savingsMonths} meses grátis` : `ou ${money(p.annual)} no anual` }}</p>
              <p class="mt-5 rounded-[10px] border border-white/12 bg-white/[.04] px-3 py-2 text-[14px] text-white/85"><strong class="text-white">{{ p.texts.toLocaleString('pt-BR') }}</strong> gerações de texto por IA por mês</p>
              <p class="mt-2 rounded-[10px] border border-white/12 bg-white/[.04] px-3 py-2 text-[14px] text-white/85"><strong class="text-white">{{ p.accounts === 1 ? '1 conta' : `Até ${p.accounts} contas` }}</strong> do Mercado Livre</p>
              <p class="mt-2 rounded-[10px] border border-[#9fb4ff]/30 bg-[#2d5bff]/10 px-3 py-2 text-[14px] text-white/85"><strong class="text-white">{{ annual ? `${CREDIT_BONUS.annual} créditos` : `${CREDIT_BONUS.monthly} créditos por mês` }}</strong> para imagens com IA</p>
              <p class="mt-2 flex items-center gap-2 text-[13px] text-white/75"><span class="inline-flex shrink-0 gap-1"><img src="/brands/claude.svg" alt="" width="16" height="16" /><img src="/brands/gemini.svg" alt="" width="16" height="16" /></span>IA do Claude e do Gemini incluída</p>
              <ul class="mt-5 space-y-2.5">
                <li v-for="it in PLAN_INCLUDES" :key="it" class="flex gap-2.5 text-[14px] text-white/80"><CheckIcon class="mt-0.5 h-4 w-4 shrink-0 text-[#9fb4ff]" aria-hidden="true" />{{ it }}</li>
              </ul>
              <a :href="demoLink" target="_blank" rel="noopener" class="mt-7 w-full justify-center" :class="p.note ? 'cta' : 'ghost-dark'">Agendar demonstração</a>
            </article>
          </div>

          <ul class="guarantee" data-reveal>
            <li v-for="g in GUARANTEE" :key="g.title">
              <span class="g-icon"><component :is="g.icon" class="h-5 w-5" aria-hidden="true" /></span>
              <span><strong class="block text-[15px] text-white">{{ g.title }}</strong><span class="text-[14px] leading-relaxed text-white/70">{{ g.text }}</span></span>
            </li>
          </ul>

          <div class="mt-14 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
            <article class="founder" data-reveal>
              <p class="eyebrow-dark !text-white/85">Cliente Colaborador</p>
              <h3 class="h3 text-white">Plano anual pelo preço de 8 meses no primeiro ano</h3>
              <p class="mt-3 text-[15px] leading-relaxed text-white/80">Condição especial para clientes que colaboram com a evolução do Lunna, com sugestões e retorno sobre o uso.</p>
              <dl class="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
                <div v-for="p in PLANS" :key="p.key" class="rounded-[12px] border border-white/12 bg-white/[.04] p-3">
                  <dt class="text-[13px] text-white/70">{{ p.name }}</dt>
                  <dd class="mt-1 whitespace-nowrap text-[16px] font-semibold text-white min-[420px]:text-[19px] sm:text-[22px]" data-numeric>{{ money(p.founder) }}</dd>
                  <dd class="text-[12px] text-white/65 line-through" data-numeric>{{ money(p.annual) }}</dd>
                </div>
              </dl>
              <p class="mt-5 text-[14px] leading-relaxed text-white/75">Em troca do preço especial no primeiro ano, você nos dá um retorno semanal sobre o uso nos três primeiros meses. Na renovação, vale o preço anual normal da época. É uma condição promocional: pode deixar de ser oferecida a novos clientes a qualquer momento.</p>
              <a :href="wa(FOUNDER_MESSAGE)" target="_blank" rel="noopener" class="cta mt-6">Quero ser Cliente Colaborador</a>
            </article>

            <article id="creditos" class="images-card" data-reveal>
              <p class="eyebrow-dark">Imagens com IA</p>
              <h3 class="text-[20px] font-semibold text-white">Créditos para imagens com IA</h3>
              <p class="mt-2 text-[14px] text-white/75">Cada imagem gerada usa 1 crédito. O preço aparece antes e você confirma.</p>
              <ul class="mt-5 grid grid-cols-2 gap-2.5">
                <li v-for="pk in IMAGE_PACKS" :key="pk.credits" class="rounded-[12px] border border-white/12 bg-white/[.04] p-3">
                  <p class="text-[13px] text-white/70">{{ pk.credits }} imagens</p>
                  <p class="text-[18px] font-semibold text-white" data-numeric>{{ money(pk.price) }}</p>
                  <p class="text-[12px] text-white/65" data-numeric>{{ money(pk.price / pk.credits, true) }} por imagem</p>
                </li>
              </ul>
              <ul class="mt-4 space-y-1.5 text-[13px] leading-relaxed text-white/75">
                <li><strong class="text-white">Bônus da assinatura:</strong> {{ CREDIT_BONUS.monthly }} créditos por mês no mensal e {{ CREDIT_BONUS.annual }} créditos no anual. No teste de 15 dias, {{ CREDIT_BONUS.trial }} créditos.</li>
                <li>No mensal, os créditos do primeiro mês entram {{ CREDIT_BONUS.graceDays }} dias depois da assinatura; depois, a cada mês pago. No anual, os {{ CREDIT_BONUS.annual }} entram {{ CREDIT_BONUS.graceDays }} dias depois da assinatura.</li>
                <li>Os créditos são cumulativos e valem {{ IMAGE_VALIDITY_MONTHS }} meses. Precisa de mais? Compre um dos pacotes acima.</li>
              </ul>
            </article>
          </div>
        </div>
      </section>

      <!-- 5. PARA QUEM É -->
      <section id="para-quem" class="light-band">
        <div class="wrap py-20 sm:py-28">
          <div class="mx-auto max-w-2xl text-center" data-reveal>
            <p class="eyebrow">Para quem é</p>
            <h2 class="h2">Feito para uma conta, bem cuidada</h2>
          </div>
          <div class="mt-12 grid gap-5 md:grid-cols-2">
            <div class="fit fit-yes" data-reveal>
              <h3 class="fit-title">É para você se</h3>
              <ul class="mt-4 space-y-3">
                <li v-for="t in ['Vende no Mercado Livre, com 1 conta ou com várias (até 6, conforme o plano)', 'Usa o Olist ou não usa ERP (CNPJ ou CPF)', 'Perde tempo com reclamações, perguntas e Ads', 'Quer decidir preço e promoção vendo a margem']" :key="t" class="flex gap-3 text-[15px] text-[#2b3050]"><CheckIcon class="mt-0.5 h-5 w-5 shrink-0 text-[#1e8e4e]" aria-hidden="true" />{{ t }}</li>
              </ul>
            </div>
            <div class="fit fit-no" data-reveal>
              <h3 class="fit-title">Ainda não é para você se</h3>
              <ul class="mt-4 space-y-3">
                <li v-for="t in ['Usa outro ERP', 'Precisa de mais de 6 contas do Mercado Livre', 'Vende a maior parte em outros canais']" :key="t" class="flex gap-3 text-[15px] text-[#2b3050]"><XMarkIcon class="mt-0.5 h-5 w-5 shrink-0 text-[#7a809a]" aria-hidden="true" />{{ t }}</li>
              </ul>
              <a :href="wa(WAITLIST_MESSAGE)" target="_blank" rel="noopener" class="mt-6 inline-flex items-center gap-1.5 text-[15px] font-semibold text-[#1f45e0] hover:underline">Entre na lista de espera <ArrowRightIcon class="h-4 w-4" aria-hidden="true" /></a>
            </div>
          </div>
        </div>
      </section>

      <!-- 6. DÚVIDAS -->
      <section id="duvidas" class="soft-band">
        <div class="wrap max-w-3xl py-20 sm:py-28">
          <div class="text-center" data-reveal>
            <p class="eyebrow">Dúvidas</p>
            <h2 class="h2">Perguntas frequentes</h2>
          </div>
          <div class="mt-10 divide-y divide-[#dfe2ee] rounded-[16px] border border-[#dfe2ee] bg-white">
            <div v-for="(f, i) in FAQ" :key="f.q">
              <h3>
                <button :id="`faq-b-${i}`" type="button" class="faq-q" :aria-expanded="openFaq === i" :aria-controls="`faq-${i}`" @click="openFaq = openFaq === i ? null : i">
                  <span>{{ f.q }}</span><ChevronDownIcon class="h-5 w-5 shrink-0 transition-transform" :class="{ 'rotate-180': openFaq === i }" aria-hidden="true" />
                </button>
              </h3>
              <div v-show="openFaq === i" :id="`faq-${i}`" role="region" :aria-labelledby="`faq-b-${i}`" class="px-5 pb-5 text-[15px] leading-relaxed text-[#4a5068]">{{ f.a }}</div>
            </div>
          </div>
          <p class="mt-6 text-center text-[14px] text-[#4a5068]">Leia os <NuxtLink to="/termos" class="font-semibold text-[#1f45e0] hover:underline">Termos de uso</NuxtLink> e a <NuxtLink to="/privacidade" class="font-semibold text-[#1f45e0] hover:underline">Política de Privacidade</NuxtLink>.</p>
        </div>
      </section>

      <!-- fecho -->
      <section class="dark-band closing">
        <div class="moon moon-close" aria-hidden="true" />
        <svg class="arc arc-close" viewBox="0 0 900 900" aria-hidden="true"><circle cx="450" cy="450" r="449" fill="none" stroke="url(#arco)" stroke-width="1" /></svg>
        <div class="wrap relative py-24 text-center sm:py-32">
          <h2 class="h-close" data-reveal>Veja o Lunna com a sua rotina. <span class="grad">Em 20 minutos.</span></h2>
          <p class="lead-dark mx-auto mt-5 max-w-xl" data-reveal>Depois da demonstração, 15 dias de teste, sem cartão.</p>
          <div class="mt-9 flex flex-col items-center justify-center gap-4 sm:flex-row" data-reveal>
            <a :href="demoLink" target="_blank" rel="noopener" class="cta cta-lg" data-test="lp-cta-fecho">Agendar demonstração <ArrowRightIcon class="h-5 w-5" aria-hidden="true" /></a>
            <NuxtLink to="/login" class="text-[15px] font-semibold text-white/80 underline-offset-4 hover:text-white hover:underline">Já é cliente? Entrar</NuxtLink>
          </div>
        </div>
      </section>
    </main>

    <footer class="footer">
      <div class="wrap flex flex-col gap-6 py-10 md:flex-row md:items-start md:justify-between">
        <img src="/brand/lunna-logo-h.webp" alt="Lunna" width="887" height="256" class="h-10 w-auto self-start" loading="lazy" />
        <nav class="flex flex-wrap gap-x-6 gap-y-2 text-[14px]" aria-label="Rodapé">
          <NuxtLink to="/termos" class="foot-link">Termos</NuxtLink>
          <NuxtLink to="/privacidade" class="foot-link">Privacidade</NuxtLink>
          <NuxtLink to="/login" class="foot-link">Entrar</NuxtLink>
        </nav>
      </div>
      <div class="wrap border-t border-white/10 py-6 text-[13px] leading-relaxed text-white/65">
        <p>O Lunna é um produto independente. Não pertence ao Mercado Livre, ao Mercado Pago ou à Olist, nem é operado ou endossado por eles.</p>
        <p class="mt-1">Claude é marca da Anthropic e Gemini é marca do Google. O Lunna usa esses modelos e não é afiliado, patrocinado nem endossado por essas empresas.</p>
        <p class="mt-1">© {{ year }} Lunna</p>
      </div>
    </footer>

    <!-- tela ampliada -->
    <Teleport to="body">
      <div v-if="zoom" class="lp-zoom" role="dialog" aria-modal="true" :aria-label="zoom.alt" data-test="lp-zoom" @click="zoom = null">
        <button type="button" class="lp-zoom-close" aria-label="Fechar" @click.stop="zoom = null"><XMarkIcon class="h-6 w-6" aria-hidden="true" /></button>
        <img :src="zoom.src" :alt="zoom.alt" :width="zoom.width" :height="zoom.height" class="lp-zoom-img" />
        <p class="lp-zoom-tip">Dados fictícios de demonstração · Esc ou toque para fechar</p>
      </div>
    </Teleport>

    <!-- celular: botão fixo embaixo depois que o topo sai da tela -->
    <div class="mobile-cta lg:hidden" :class="{ 'mobile-cta-on': pastHero }" :aria-hidden="!pastHero">
      <a :href="demoLink" target="_blank" rel="noopener" class="cta w-full justify-center" :tabindex="pastHero ? 0 : -1">Agendar demonstração</a>
    </div>
  </div>
</template>

<style scoped>
.lp { --navy: #070b1f; --navy-2: #0b1333; --blue: #2d5bff; --blue-2: #1f45e0; --ink: #141829; font-family: 'Plus Jakarta Sans Variable', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: var(--ink); background: #fff; }
.wrap { width: 100%; max-width: 1200px; margin: 0 auto; padding-left: 20px; padding-right: 20px; }
@media (min-width: 640px) { .wrap { padding-left: 32px; padding-right: 32px; } }
.skip { position: absolute; left: -9999px; top: 8px; z-index: 100; background: #fff; color: var(--ink); padding: 8px 12px; border-radius: 8px; }
.skip:focus { left: 8px; }
:where(a, button):focus-visible { outline: 3px solid #9fb4ff; outline-offset: 3px; border-radius: 10px; }

/* títulos */
.h1, .h2, .h3, .plan-name, .plan-price, .step-n, .step-title, .fit-title { font-family: 'Plus Jakarta Sans Variable', system-ui, sans-serif; letter-spacing: -0.025em; }
.lp :is(button, input, select) { font-family: inherit; }
.lp { word-spacing: 0.06em; }
.lp :is(.h1, .h2, .h3, .h-close) { word-spacing: 0.02em; }
.lp [data-numeric], .lp .plan-price { font-variant-numeric: tabular-nums; }
.h1, .h2, .h3, .h-close, .step-title, .fit-title { text-wrap: balance; }
.lead, .lead-dark, .item-line { text-wrap: pretty; }
.h1 { margin-top: 18px; font-size: clamp(34px, 4.6vw, 60px); line-height: 1.04; font-weight: 800; color: #fff; }
.h2 { margin-top: 10px; font-size: clamp(30px, 4vw, 46px); line-height: 1.08; font-weight: 700; color: var(--ink); }
.h3 { margin-top: 8px; font-size: clamp(26px, 3vw, 36px); line-height: 1.1; font-weight: 700; color: var(--ink); }
.grad { background: linear-gradient(92deg, #c9d5ff 0%, #8ea6ff 45%, #b9a3ff 100%); -webkit-background-clip: text; background-clip: text; color: transparent; }
.eyebrow { font-size: 13px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--blue-2); }
.eyebrow-dark { font-size: 13px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #9fb4ff; }
.lead { font-size: 18px; line-height: 1.6; color: #4a5068; }
.lead-dark { font-size: clamp(17px, 2vw, 20px); line-height: 1.6; color: rgba(255, 255, 255, 0.78); }

/* botões */
.cta { display: inline-flex; align-items: center; gap: 8px; border-radius: 12px; background: var(--blue); color: #fff; font-weight: 600; font-size: 15px; padding: 11px 18px; box-shadow: 0 8px 24px -8px rgba(45, 91, 255, 0.6); transition: background .2s, transform .2s; }
.cta:hover { background: var(--blue-2); transform: translateY(-1px); }
.cta-sm { padding: 8px 14px; min-height: 44px; font-size: 14px; border-radius: 10px; }
.cta-lg { padding: 14px 24px; font-size: 16px; }
.ghost-dark { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border-radius: 12px; color: #fff; font-weight: 600; border: 1px solid rgba(255, 255, 255, 0.24); background: rgba(255, 255, 255, 0.04); padding: 11px 18px; transition: background .2s, border-color .2s; }
.ghost-dark:hover { background: rgba(255, 255, 255, 0.1); border-color: rgba(255, 255, 255, 0.4); }

/* barra superior */
.topbar { position: fixed; inset: 0 0 auto 0; z-index: 50; color: #fff; transition: background .25s, border-color .25s; border-bottom: 1px solid transparent; }
.topbar-solid { background: rgba(7, 11, 31, 0.94); backdrop-filter: saturate(140%) blur(14px); -webkit-backdrop-filter: saturate(140%) blur(14px); border-bottom-color: rgba(255, 255, 255, 0.08); }
.navlink { font-size: 15px; color: rgba(255, 255, 255, 0.82); }
.navlink:hover { color: #fff; }
.menu-btn { display: none; height: 40px; width: 40px; align-items: center; justify-content: center; border-radius: 10px; color: #fff; }
@media (max-width: 1023px) { .menu-btn { display: inline-flex; } }
.mobile-link { display: block; border-radius: 10px; padding: 12px; font-size: 16px; color: rgba(255, 255, 255, 0.9); }
.mobile-link:hover { background: rgba(255, 255, 255, 0.06); }

/* faixas */
.dark-band { position: relative; overflow: hidden; background: linear-gradient(180deg, var(--navy) 0%, var(--navy-2) 100%); color: #fff; }
.light-band { background: #fff; }
.soft-band { background: #f4f6fb; }
.moon { position: absolute; left: 50%; top: 22%; width: 1100px; height: 900px; transform: translateX(-50%); pointer-events: none;
  background: radial-gradient(closest-side, rgba(91, 127, 255, 0.34), rgba(139, 92, 246, 0.14) 55%, transparent 75%); filter: blur(10px); }
.moon-low { top: 40%; opacity: .7; }
.arc { position: absolute; left: 50%; top: 180px; width: 900px; height: 900px; transform: translateX(-50%); pointer-events: none; }
.moon-close { top: 55%; opacity: .9; }
.moon-ia { top: 8%; height: 700px; opacity: .6; }
.arc-close { top: 40px; opacity: .8; }
@media (max-width: 767px) { .arc { width: 640px; height: 640px; top: 260px; } }

/* topo: tela principal com perspectiva leve e recortes flutuando */
.hero-stage { position: relative; margin: 64px auto 0; max-width: 1080px; perspective: 1800px; }
.hero-tilt { transform: rotateX(3deg); transform-origin: top center; }
.float { position: absolute; height: auto; border-radius: 14px; border: 1px solid rgba(255, 255, 255, 0.6); box-shadow: 0 30px 70px -20px rgba(5, 10, 40, 0.65); background: #fff; }
.float-a { left: -6%; top: 18%; width: clamp(170px, 19vw, 250px); --r: -2deg; transform: rotate(var(--r)); animation: drift 9s ease-in-out infinite; }
.float-b { z-index: 2; right: -7%; top: 12%; width: clamp(240px, 30vw, 400px); --r: 1.5deg; transform: rotate(var(--r)); animation: drift 11s ease-in-out infinite reverse; }
.float-c { right: -4%; bottom: -9%; width: clamp(220px, 30vw, 380px); --r: -1deg; transform: rotate(var(--r)); animation: drift 10s ease-in-out 1s infinite; }
@media (max-width: 767px) { .float-a { left: -1%; top: auto; bottom: -14%; width: 44%; } .float-b { display: none; } .float-c { right: -1%; bottom: -18%; width: 54%; } }
@keyframes drift { 0%, 100% { transform: rotate(var(--r, 0deg)) translateY(0); } 50% { transform: rotate(var(--r, 0deg)) translateY(-8px); } }

.trust { margin: 120px auto 0; display: grid; gap: 14px; max-width: 1080px; grid-template-columns: 1fr; }
@media (min-width: 640px) { .trust { grid-template-columns: repeat(2, 1fr); } }
@media (min-width: 1024px) { .trust { grid-template-columns: repeat(4, 1fr); } }
.trust li { display: flex; gap: 10px; align-items: flex-start; font-size: 14px; line-height: 1.45; color: rgba(255, 255, 255, 0.78); border: 1px solid rgba(255, 255, 255, 0.1); background: rgba(255, 255, 255, 0.03); border-radius: 12px; padding: 12px 14px; }

/* funções */
.subbar { position: sticky; top: 64px; z-index: 30; background: rgba(255, 255, 255, 0.9); backdrop-filter: saturate(140%) blur(12px); -webkit-backdrop-filter: saturate(140%) blur(12px); border-bottom: 1px solid #e6e8f1; }
.subbar .wrap { scrollbar-width: none; justify-content: center; }
@media (max-width: 639px) { .subbar .wrap { justify-content: flex-start; } }
.pill { white-space: nowrap; border-radius: 9999px; padding: 10px 16px; min-height: 44px; display: inline-flex; align-items: center; font-size: 14px; font-weight: 600; color: #4a5068; transition: background .2s, color .2s; }
.pill:hover { background: #eef2ff; color: var(--blue-2); }
.pill-on { background: var(--navy-2); color: #fff; }
.pill-on:hover { background: var(--navy-2); color: #fff; }
.group-row { display: grid; gap: 32px; align-items: start; scroll-margin-top: 140px; }
@media (min-width: 1024px) { .group-row { grid-template-columns: 0.8fr 1.2fr; gap: 56px; } .group-shot { position: sticky; top: 140px; } }
.items-desk { display: none; }
.items-mob { display: block; }
@media (min-width: 1024px) { .items-desk { display: grid; gap: 6px; } .items-mob { display: none; } .group-shot { display: block; } }
@media (max-width: 1023px) { .group-shot { display: none; } }
.item { display: block; width: 100%; text-align: left; border-radius: 14px; padding: 14px 16px; border: 1px solid transparent; border-left: 3px solid transparent; transition: background .2s, border-color .2s; }
.item:hover { background: #f6f8fd; }
.item-title { display: block; font-size: 16px; font-weight: 600; color: #2b3050; }
.item-line { display: block; max-height: 0; overflow: hidden; opacity: 0; font-size: 14px; line-height: 1.5; color: #4a5068; transition: max-height .3s ease, opacity .3s ease, margin .3s ease; }
.item-on { background: #f3f6ff; border-color: #dfe6ff; border-left-color: var(--blue); }
.item-on .item-title { color: var(--ink); }
.item-on .item-line { max-height: 80px; opacity: 1; margin-top: 4px; }
.acc { border-bottom: 1px solid #e6e8f1; }
.acc-q { display: flex; width: 100%; min-height: 52px; align-items: center; justify-content: space-between; gap: 12px; padding: 12px 2px; text-align: left; font-size: 16px; font-weight: 600; color: var(--ink); }
.acc-a { padding: 0 0 18px; }
.zoom-btn { display: block; width: 100%; text-align: left; cursor: zoom-in; border-radius: 14px; }
.shot-box { position: relative; aspect-ratio: 16 / 12; border-radius: 18px; padding: 16px; background: linear-gradient(160deg, #f3f6ff, #f7f4ff); border: 1px solid #e3e7f5; display: block; overflow: hidden; }
.shot-box > :deep(.screen) { width: 100%; max-height: 100%; display: flex; flex-direction: column; overflow: hidden; }
.shot-box > :deep(.screen img) { width: 100%; height: auto; flex: none; }
.zoom-hint { position: absolute; left: 28px; bottom: 26px; display: inline-flex; align-items: center; gap: 6px; border-radius: 9999px; padding: 5px 12px; font-size: 12px; font-weight: 600; color: #fff; background: rgba(11, 19, 51, 0.82); opacity: 0; transition: opacity .2s; }
.shot-box:hover .zoom-hint, .shot-box:focus-visible .zoom-hint { opacity: 1; }
.swap-enter-active, .swap-leave-active { transition: opacity .18s ease, transform .18s ease; }
.swap-enter-from { opacity: 0; transform: translateY(6px); }
.swap-leave-to { opacity: 0; }

/* destaques (bento) */
.bento { margin-top: 48px; display: grid; gap: 16px; grid-template-columns: 1fr; }
@media (min-width: 768px) { .bento { grid-template-columns: repeat(2, 1fr); } }
@media (min-width: 1100px) { .bento { grid-template-columns: repeat(3, 1fr); } .bento-wide { grid-column: span 1; } }
.bento-card { display: flex; height: 100%; flex-direction: column; overflow: hidden; border-radius: 18px; background: #fff; border: 1px solid #dfe2ee; transition: border-color .2s, box-shadow .2s, transform .2s; }
.bento-card:hover { border-color: #b9c6ff; box-shadow: 0 20px 50px -28px rgba(15, 21, 48, .45); transform: translateY(-2px); }
.bento-shot { display: flex; height: 230px; align-items: flex-start; justify-content: center; overflow: hidden; background: linear-gradient(160deg, #f3f6ff, #f7f4ff); border-bottom: 1px solid #e6e8f1; padding: 16px 16px 0; }
.bento-shot img { width: 100%; max-width: 380px; height: auto; border-radius: 10px; border: 1px solid #e3e7f5; background: #fff; box-shadow: 0 10px 30px -16px rgba(15, 21, 48, .35); }
.bento-shot { position: relative; }
.bento-chip { position: absolute; left: 16px; right: 16px; bottom: 16px; display: flex; align-items: center; gap: 8px; border-radius: 12px; background: #0b1333; color: #fff; padding: 10px 12px; font-size: 13px; font-weight: 600; line-height: 1.3; box-shadow: 0 10px 24px -12px rgba(11, 19, 51, .6); }
.bento-body { display: flex; flex: 1; flex-direction: column; gap: 6px; padding: 18px 20px 20px; }
.bento-title { display: flex; align-items: center; gap: 8px; font-family: 'Plus Jakarta Sans Variable', system-ui, sans-serif; font-size: 20px; font-weight: 700; line-height: 1.2; color: var(--ink); text-wrap: balance; }
.bento-text { font-size: 15px; line-height: 1.55; color: #4a5068; text-wrap: pretty; }
.bento-more { margin-top: auto; padding-top: 8px; display: inline-flex; align-items: center; gap: 6px; font-size: 14px; font-weight: 600; color: var(--blue-2); }
.ai-tag { display: inline-flex; flex-shrink: 0; align-items: center; gap: 3px; margin-left: 8px; vertical-align: middle; }
.ai-tag img { width: 16px; height: 16px; }
.ai-seal { display: flex; width: max-content; max-width: 100%; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 12px; border-radius: 9999px; border: 1px solid rgba(255, 255, 255, 0.14); background: rgba(255, 255, 255, 0.05); padding: 8px 16px; font-size: 14px; color: rgba(255, 255, 255, 0.85); }
.ai-seal-logos { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; color: #fff; }
.ai-seal-logos img { width: 22px; height: 22px; }
.ai-seal-logos img + span { margin-right: 6px; }
@media (max-width: 639px) { .ai-seal { border-radius: 16px; text-align: center; } }
.ai-cols { margin: 48px auto 0; display: grid; max-width: 960px; gap: 20px; }
@media (min-width: 768px) { .ai-cols { grid-template-columns: repeat(2, 1fr); } }
.ai-col { border-radius: 20px; padding: 28px; border: 1px solid rgba(255, 255, 255, 0.12); background: rgba(255, 255, 255, 0.04); }
.ai-brand { display: flex; align-items: center; gap: 10px; font-family: 'Plus Jakarta Sans Variable', system-ui, sans-serif; font-size: 26px; font-weight: 700; color: #fff; }
.ai-brand img { width: 28px; height: 28px; }
.ai-maker { font-family: inherit; font-size: 13px; font-weight: 600; color: rgba(255, 255, 255, 0.65); }
.ai-role { margin-top: 6px; font-size: 16px; font-weight: 600; color: #c9d5ff; }

/* passos */
.steps { position: relative; margin-top: 56px; display: grid; gap: 28px; }
@media (min-width: 768px) { .steps { grid-template-columns: repeat(3, 1fr); gap: 32px; } .steps::before { content: ''; position: absolute; left: 8%; right: 8%; top: 28px; height: 1px; background: linear-gradient(90deg, transparent, #b9c6ff, transparent); } }
.step { position: relative; border-radius: 16px; background: #fff; border: 1px solid #dfe2ee; padding: 24px; }
.step-n { display: inline-flex; height: 56px; padding: 0 20px; align-items: center; justify-content: center; border-radius: 9999px; background: var(--navy-2); color: #fff; font-size: 20px; font-weight: 700; box-shadow: 0 0 0 6px #f4f6fb, 0 10px 30px -10px rgba(45, 91, 255, .7); }
.chip { border-radius: 9999px; border: 1px solid #dfe2ee; background: #f4f6fb; padding: 4px 12px; font-size: 13px; font-weight: 600; color: #2b3050; }
.step-title { margin-top: 16px; font-size: 22px; font-weight: 700; color: var(--ink); }

/* planos */
.toggle { margin: 36px auto 0; display: flex; width: max-content; gap: 4px; padding: 5px; border-radius: 9999px; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); }
.toggle button { border-radius: 9999px; min-height: 44px; padding: 8px 18px; font-size: 14px; font-weight: 600; color: rgba(255, 255, 255, 0.75); }
.toggle button.on { background: #fff; color: var(--navy); }
.toggle-tag { margin-left: 6px; border-radius: 9999px; padding: 2px 8px; font-size: 11px; background: rgba(45, 91, 255, 0.16); color: #9fb4ff; }
.toggle button.on .toggle-tag { background: #eaf0ff; color: var(--blue-2); }
.plans { margin-top: 36px; display: grid; gap: 20px; }
@media (min-width: 900px) { .plans { grid-template-columns: repeat(3, 1fr); } }
.plan { position: relative; display: flex; flex-direction: column; border-radius: 18px; padding: 28px; border: 1px solid rgba(255, 255, 255, 0.12); background: rgba(255, 255, 255, 0.04); }
.plan-hi::after { content: ''; position: absolute; left: 50%; top: -40px; width: 320px; height: 220px; transform: translateX(-50%); pointer-events: none; background: radial-gradient(closest-side, rgba(143, 166, 255, 0.35), transparent); filter: blur(8px); }
.plan-hi { overflow: visible; border-color: rgba(143, 166, 255, 0.55); background: linear-gradient(180deg, rgba(45, 91, 255, 0.16), rgba(255, 255, 255, 0.04)); box-shadow: 0 30px 80px -40px rgba(45, 91, 255, .8); }
.plan-note { position: absolute; top: -12px; left: 28px; border-radius: 9999px; background: var(--blue); padding: 3px 12px; font-size: 12px; font-weight: 600; color: #fff; }
.plan-name { font-size: 24px; font-weight: 700; color: #fff; }
.plan-price { font-size: 44px; font-weight: 700; line-height: 1; }
.plan a { margin-top: auto; }
.plan ul { margin-bottom: 28px; }
.guarantee { margin-top: 28px; display: grid; gap: 14px; }
@media (min-width: 768px) { .guarantee { grid-template-columns: repeat(3, 1fr); } }
.guarantee li { display: flex; gap: 12px; align-items: flex-start; border-radius: 14px; border: 1px solid rgba(255, 255, 255, 0.1); background: rgba(255, 255, 255, 0.03); padding: 16px; }
.g-icon { display: inline-flex; height: 38px; width: 38px; flex-shrink: 0; align-items: center; justify-content: center; border-radius: 10px; background: rgba(45, 91, 255, 0.18); color: #b9c6ff; }
.h-close { font-family: 'Plus Jakarta Sans Variable', system-ui, sans-serif; letter-spacing: -0.02em; font-size: clamp(34px, 5vw, 60px); line-height: 1.05; font-weight: 700; color: #fff; }
.info-dark { border-radius: 14px; border: 1px solid rgba(255, 255, 255, 0.1); background: rgba(255, 255, 255, 0.03); padding: 14px 16px; line-height: 1.55; }
.founder { position: relative; border-radius: 20px; padding: 28px; background: linear-gradient(160deg, rgba(91, 127, 255, 0.14), rgba(139, 92, 246, 0.08)); border: 1px solid transparent; background-clip: padding-box; }
.founder::before { content: ''; position: absolute; inset: -1px; z-index: -1; border-radius: 21px; background: linear-gradient(135deg, #9fb4ff, rgba(167, 139, 250, .25) 45%, rgba(255, 255, 255, .08)); }
.images-card { border-radius: 20px; padding: 28px; border: 1px solid rgba(255, 255, 255, 0.12); background: rgba(255, 255, 255, 0.04); }

/* para quem é */
.dark-band .h2, .dark-band .h3 { color: #fff; }
.fit { border-radius: 18px; padding: 28px; border: 1px solid #dfe2ee; }
.fit-yes { background: linear-gradient(180deg, #f2fbf5, #fff); border-color: #cfe9d9; }
.fit-no { background: #f8f9fc; }
.fit-title { font-size: 22px; font-weight: 700; color: var(--ink); }

/* dúvidas */
.faq-q { display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 20px; text-align: left; font-size: 16px; font-weight: 600; color: var(--ink); }
.faq-q:hover { color: var(--blue-2); }

/* rodapé e CTA fixo do celular */
.footer { background: var(--navy); color: #fff; padding-bottom: 72px; }
@media (min-width: 1024px) { .footer { padding-bottom: 0; } }
.foot-link { color: rgba(255, 255, 255, 0.75); }
.foot-link:hover { color: #fff; }
.mobile-cta { position: fixed; inset: auto 0 0 0; z-index: 40; padding: 10px 16px calc(10px + env(safe-area-inset-bottom)); background: rgba(7, 11, 31, 0.9); backdrop-filter: blur(12px); border-top: 1px solid rgba(255, 255, 255, 0.08); transform: translateY(110%); transition: transform .3s; }
.mobile-cta-on { transform: translateY(0); }

/* entrada por rolagem */
[data-reveal] { opacity: 0; transform: translateY(12px); transition: opacity .7s ease, transform .7s ease; }
[data-reveal].is-in { opacity: 1; transform: none; }
@media (prefers-reduced-motion: reduce) {
  [data-reveal] { opacity: 1; transform: none; transition: none; }
  .float { animation: none; }
  .item-line, .swap-enter-active, .swap-leave-active { transition: none; }
  .hero-tilt { transform: none; }
  .cta, .mobile-cta { transition: none; }
}
html:has(.lp) { scroll-behavior: smooth; scroll-padding-top: 120px; }
@media (prefers-reduced-motion: reduce) { html:has(.lp) { scroll-behavior: auto; } }
</style>

<style>
/* tela ampliada (fora do escopo: vai para o body) */
.lp-zoom { position: fixed; inset: 0; z-index: 100; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 24px; background: rgba(5, 8, 24, 0.86); backdrop-filter: blur(6px); cursor: zoom-out; overflow: auto; }
.lp-zoom-img { max-width: min(1400px, 100%); max-height: calc(100vh - 90px); width: auto; height: auto; border-radius: 12px; background: #fff; box-shadow: 0 40px 120px -30px rgba(0, 0, 0, 0.8); }
.lp-zoom-close { position: absolute; right: 16px; top: 16px; display: inline-flex; height: 44px; width: 44px; align-items: center; justify-content: center; border-radius: 9999px; color: #fff; background: rgba(255, 255, 255, 0.12); }
.lp-zoom-close:hover { background: rgba(255, 255, 255, 0.2); }
.lp-zoom-tip { font-size: 13px; color: rgba(255, 255, 255, 0.7); }
</style>
