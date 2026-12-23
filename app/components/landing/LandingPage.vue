<script setup lang="ts">
import {
  ArrowRightIcon, Bars3Icon, CheckIcon, ChevronDownIcon, FingerPrintIcon, HandRaisedIcon, LockClosedIcon,
  ShieldCheckIcon, XMarkIcon
} from '@heroicons/vue/24/outline'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import ScreenFrame from './ScreenFrame.vue'
import {
  DEMO_MESSAGE, FOUNDER_DEADLINE, FOUNDER_MESSAGE, IMAGE_PACKS, IMAGE_VALIDITY_MONTHS, PLAN_INCLUDES, PLANS, WAITLIST_MESSAGE,
  money, whatsappLink
} from '../../lib/landing'
import '@fontsource-variable/bricolage-grotesque'

/**
 * Página inicial pública do Lunna (23/12/2026, proposta). Ordem pedida pelo dono: promessa; funções por grupo, com telas
 * reais e dados fictícios; como funciona; planos, limites de IA, imagens e fundador; para quem é; dúvidas. Só o que está
 * pronto no sistema; nada de Radar, estoque ou várias contas; sem logotipo nem cores do Mercado Livre.
 */
const config = useRuntimeConfig()
const wa = (text: string) => whatsappLink(config.public.whatsappNumber as string, text)
const demoLink = wa(DEMO_MESSAGE)
const siteUrl = String(config.public.siteUrl || '').replace(/\/$/, '')

useHead({
  title: 'Reclamações, perguntas, Ads e promoções do Mercado Livre num só lugar',
  link: [{ rel: 'canonical', href: `${siteUrl}/` }],
  meta: [
    { name: 'description', content: 'O Lunna reúne a rotina da sua conta do Mercado Livre e mostra o lucro de cada decisão antes de você confirmar. Demonstração de 20 minutos e teste de 15 dias, sem cartão.' },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: 'Lunna · A rotina do Mercado Livre, resolvida num só lugar' },
    { property: 'og:description', content: 'Reclamações, perguntas, Ads e promoções com o lucro de cada decisão. Para quem vende com 1 conta, com Olist ou sem ERP.' },
    { property: 'og:url', content: `${siteUrl}/` },
    { property: 'og:image', content: `${siteUrl}/landing/og.png` },
    { name: 'twitter:card', content: 'summary_large_image' }
  ]
})

// --- barra fixa, menu do celular e CTA inferior ---------------------------------------------------------------------
const menuOpen = ref(false)
const pastHero = ref(false)
const scrolled = ref(false)
const hero = ref<HTMLElement | null>(null)
let heroObserver: IntersectionObserver | null = null
let revealObserver: IntersectionObserver | null = null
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
})
onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  heroObserver?.disconnect()
  revealObserver?.disconnect()
})

const NAV = [
  { href: '#funcoes', label: 'Funções' },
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
const GROUPS = [
  {
    id: 'operacao', label: 'Operação', title: 'Sua conta inteira, do anúncio ao lucro', lead: 'Veja o dia e cada venda com a conta fechada.',
    items: [
      'Visão geral do dia e dos últimos 7 dias, com alertas',
      'Lucro por anúncio antes e depois de Ads',
      'A conta do lucro de cada venda: tarifa, frete, imposto e custo',
      'Custos e kits lidos do Olist, ou cadastrados por você',
      'Calculadora de preços com Clássico e Premium lado a lado'
    ],
    shot: { src: '/landing/operacao.webp', alt: 'Tela de Vendas do Lunna com a conta do lucro de uma venda', width: 1600, height: 1122 }
  },
  {
    id: 'atendimento', label: 'Atendimento', title: 'Nada fica sem resposta', lead: 'O que espera por você aparece primeiro.',
    items: [
      'Reclamações, perguntas e mensagens que aguardam você, num lugar só',
      'Resposta sugerida por IA, com os dados do anúncio e o tom da sua loja',
      'Devolução, reembolso e mediação resolvidos pelo Lunna, com confirmação',
      'Assistente de contestação que sugere o texto',
      'Custos de cada devolução, item por item'
    ],
    shot: { src: '/landing/atendimento.webp', alt: 'Tela de Perguntas do Lunna com a resposta sugerida pela IA', width: 1600, height: 1122 }
  },
  {
    id: 'crescimento', label: 'Crescimento', title: 'Saiba o que mexer hoje', lead: 'Ads, promoções e anúncios com a margem na frente.',
    items: [
      'Ads: "O que mexer agora", até 7 ações ordenadas pelo dinheiro em jogo, com passo a passo',
      'Promoções: a melhor oferta pela sua margem real, com limites que você define',
      'Rotina automática de promoções, que começa desligada e só age dentro dos seus limites',
      'Curva ABC com o que fazer para vender mais',
      'Títulos, ficha técnica e fotos com IA'
    ],
    shot: { src: '/landing/crescimento.webp', alt: 'Análise de Ads do Lunna com a lista do que mexer agora', width: 1600, height: 1122 }
  },
  {
    id: 'gestao', label: 'Gestão', title: 'O mês fechado, sem planilha', lead: 'Do faturamento ao resultado.',
    items: [
      'DRE linha a linha, comparado ao período anterior',
      'Conciliação com o extrato do Mercado Livre',
      'Despesas operacionais aplicadas às vendas',
      'Repasses do Mercado Pago',
      'Administradores e membros, com permissão por seção'
    ],
    shot: { src: '/landing/gestao.webp', alt: 'DRE do mês no Financeiro do Lunna', width: 1600, height: 1122 }
  }
]

const STEPS = [
  { n: 1, title: 'Conectar', text: 'Você autoriza o Lunna no próprio Mercado Livre e, se usar, no Olist. Sem passar senha.' },
  { n: 2, title: 'Conferir custos', text: 'Juntos, conferimos custos, imposto e despesas, para a conta do lucro fechar.' },
  { n: 3, title: 'Usar', text: 'Uma aula de 1 hora e três ações para fazer na primeira semana.' }
]

// --- planos ------------------------------------------------------------------------------------------------------------
const annual = ref(true)
const perMonthAnnual = (p: { annual: number }) => p.annual / 12
const savingsMonths = 2

const FAQ = [
  { q: 'Preciso passar minha senha do Mercado Livre?', a: 'Não. Você autoriza o Lunna na tela oficial do Mercado Livre, sem passar senha, e pode retirar a autorização quando quiser.' },
  { q: 'O Lunna altera meus anúncios sozinho?', a: 'Só com a sua confirmação ou por uma rotina que você mesmo ligar. As rotinas automáticas começam desligadas e, ligadas, agem dentro dos limites de margem e dos horários que você define.' },
  { q: 'Como funciona o teste de 15 dias?', a: 'Depois da demonstração, liberamos 15 dias com todas as funções, sem cobrança. O teste termina sozinho: a assinatura só começa se você confirmar e pagar.' },
  { q: 'Preciso de cartão para testar?', a: 'Não. O teste não pede cartão nem gera cobrança automática.' },
  { q: 'E se eu não gostar depois de contratar?', a: 'Você tem 7 dias, contados da assinatura ou do primeiro pagamento, para desistir e receber de volta tudo o que pagou, inclusive a implantação.' },
  { q: 'Funciona sem ERP? E com outro ERP?', a: 'Funciona sem ERP: você cadastra os custos no próprio Lunna, inclusive se vende com CPF. Com ERP, hoje o Lunna trabalha só com o Olist. Se você usa outro, entre na lista de espera.' },
  { q: 'A IA tem custo extra?', a: 'A IA de texto (respostas, contestações, títulos e ficha técnica) já vem no plano, com um limite mensal de gerações. As imagens com IA são à parte, em créditos: o preço aparece antes e você confirma.' },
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
          <img src="/brand/lunna-logo.webp" alt="Lunna" width="112" height="32" class="h-8 w-auto" />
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
        <svg class="crescent" viewBox="0 0 200 200" aria-hidden="true"><path d="M150 30a80 80 0 1 0 0 140a64 64 0 1 1 0-140Z" fill="none" stroke="url(#lua)" stroke-width="1.2" /><defs><linearGradient id="lua" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9fb4ff" stop-opacity=".9" /><stop offset="1" stop-color="#a78bfa" stop-opacity=".2" /></linearGradient></defs></svg>
        <div class="wrap relative pt-28 sm:pt-36">
          <div class="mx-auto max-w-5xl text-center">
            <p class="eyebrow-dark" data-reveal>Para quem vende no Mercado Livre</p>
            <h1 class="h1" data-reveal>Reclamações, perguntas, Ads e promoções. <span class="grad">Tudo resolvido num só lugar.</span></h1>
            <p class="lead-dark mx-auto mt-6 max-w-2xl" data-reveal>O Lunna reúne a rotina da sua conta do Mercado Livre e mostra o lucro de cada decisão antes de você confirmar.</p>
            <div class="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row" data-reveal>
              <a :href="demoLink" target="_blank" rel="noopener" class="cta cta-lg" data-test="lp-cta-hero">Agendar demonstração <ArrowRightIcon class="h-5 w-5" aria-hidden="true" /></a>
              <NuxtLink to="/login" class="ghost-dark cta-lg">Entrar</NuxtLink>
            </div>
            <p class="mt-4 text-[14px] text-white/65" data-reveal>Demonstração de 20 minutos pelo WhatsApp. Depois, você testa por 15 dias, sem cartão.</p>
          </div>

          <div class="hero-stage" data-reveal>
            <div class="hero-tilt">
              <ScreenFrame src="/landing/hero.webp" alt="Visão geral do Lunna com vendas, faturamento e alertas do dia"   :width="1600" :height="1122" eager dark />
            </div>
            <img src="/landing/card-oferta.webp" alt="Cartão do Lunna: oferta de hoje com o lucro real por unidade" width="700" height="220" class="float float-a" loading="eager" decoding="async" />
            <img src="/landing/card-ads.webp" alt="Cartão do Lunna: ação de Ads com o dinheiro em jogo e o que está acontecendo" width="900" height="171" class="float float-b" loading="eager" decoding="async" />
          </div>

          <ul class="trust" aria-label="Segurança">
            <li v-for="t in TRUST" :key="t.text"><component :is="t.icon" class="h-5 w-5 shrink-0 text-[#9fb4ff]" aria-hidden="true" /><span>{{ t.text }}</span></li>
          </ul>
          <p class="pb-16 pt-6 text-center text-[14px] text-white/55">Feito por quem vende. O Lunna nasceu dentro de uma loja que atende compradores do Mercado Livre todos os dias.</p>
        </div>
      </section>

      <!-- 2. FUNÇÕES -->
      <section id="funcoes" class="light-band">
        <div class="wrap py-20 sm:py-28">
          <div class="mx-auto max-w-2xl text-center" data-reveal>
            <p class="eyebrow">Funções</p>
            <h2 class="h2">Quatro frentes da sua operação, uma tela só</h2>
            <p class="lead mt-4">Todas as funções estão em todos os planos.</p>
          </div>
          <nav class="pills" aria-label="Grupos de funções">
            <a v-for="g in GROUPS" :key="g.id" :href="`#${g.id}`" class="pill">{{ g.label }}</a>
          </nav>

          <div class="mt-6 space-y-24 sm:space-y-32">
            <article v-for="(g, i) in GROUPS" :id="g.id" :key="g.id" class="group-row" :class="{ 'group-flip': i % 2 === 1 }">
              <div class="group-text" data-reveal>
                <p class="eyebrow">{{ g.label }}</p>
                <h3 class="h3">{{ g.title }}</h3>
                <p class="lead mt-3">{{ g.lead }}</p>
                <ul class="mt-6 space-y-3">
                  <li v-for="it in g.items" :key="it" class="flex gap-3 text-[15px] leading-relaxed text-[#2b3050]"><CheckIcon class="mt-0.5 h-5 w-5 shrink-0 text-[#2d5bff]" aria-hidden="true" /><span>{{ it }}</span></li>
                </ul>
              </div>
              <div class="group-shot" data-reveal>
                <ScreenFrame v-bind="g.shot" />
              </div>
            </article>
          </div>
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
              <span class="step-n" aria-hidden="true">{{ s.n }}</span>
              <h3 class="step-title"><span class="sr-only">Passo {{ s.n }}: </span>{{ s.title }}</h3>
              <p class="mt-2 text-[15px] leading-relaxed text-[#4a5068]">{{ s.text }}</p>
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
              <ul class="mt-5 space-y-2.5">
                <li v-for="it in PLAN_INCLUDES" :key="it" class="flex gap-2.5 text-[14px] text-white/80"><CheckIcon class="mt-0.5 h-4 w-4 shrink-0 text-[#9fb4ff]" aria-hidden="true" />{{ it }}</li>
              </ul>
              <a :href="demoLink" target="_blank" rel="noopener" class="mt-7 w-full justify-center" :class="p.note ? 'cta' : 'ghost-dark'">Agendar demonstração</a>
            </article>
          </div>

          <div class="mt-6 grid gap-4 text-[14px] text-white/75 md:grid-cols-2" data-reveal>
            <p class="info-dark"><strong class="text-white">Implantação:</strong> {{ money(497) }} no mensal e inclusa no anual. Cobre as conexões, a conferência de custos e impostos e uma aula de 1 hora.</p>
            <p class="info-dark"><strong class="text-white">Garantia:</strong> 15 dias de teste, sem cartão, depois da demonstração. Depois de contratar, 7 dias para desistir e receber tudo de volta.</p>
          </div>

          <div class="mt-14 grid gap-6 lg:grid-cols-[1.15fr_1fr]">
            <article class="founder" data-reveal>
              <p class="eyebrow-dark">Cliente fundador</p>
              <h3 class="h3 text-white">Oferta de fundador: plano anual pelo preço de 8 meses</h3>
              <dl class="mt-6 grid grid-cols-3 gap-3">
                <div v-for="p in PLANS" :key="p.key" class="rounded-[12px] border border-white/12 bg-white/[.04] p-3">
                  <dt class="text-[13px] text-white/70">{{ p.name }}</dt>
                  <dd class="mt-1 text-[20px] font-semibold text-white sm:text-[22px]" data-numeric>{{ money(p.founder) }}</dd>
                  <dd class="text-[12px] text-white/55 line-through" data-numeric>{{ money(p.annual) }}</dd>
                </div>
              </dl>
              <p class="mt-5 text-[14px] leading-relaxed text-white/75">10 vagas, até {{ FOUNDER_DEADLINE }}. O preço vale só no primeiro ano; a renovação segue o preço anual normal da época. Em troca, pedimos uma opinião por semana no primeiro mês.</p>
              <a :href="wa(FOUNDER_MESSAGE)" target="_blank" rel="noopener" class="cta mt-6">Quero ser cliente fundador</a>
            </article>

            <article class="images-card" data-reveal>
              <p class="eyebrow-dark">Imagens com IA</p>
              <h3 class="text-[20px] font-semibold text-white">Créditos para imagens com IA</h3>
              <p class="mt-2 text-[14px] text-white/75">Cada imagem gerada usa 1 crédito. O preço aparece antes e você confirma.</p>
              <ul class="mt-5 grid grid-cols-2 gap-2.5">
                <li v-for="pk in IMAGE_PACKS" :key="pk.credits" class="rounded-[12px] border border-white/12 bg-white/[.04] p-3">
                  <p class="text-[13px] text-white/70">{{ pk.credits }} imagens</p>
                  <p class="text-[18px] font-semibold text-white" data-numeric>{{ money(pk.price) }}</p>
                  <p class="text-[12px] text-white/55" data-numeric>{{ money(pk.price / pk.credits, true) }} por imagem</p>
                </li>
              </ul>
              <p class="mt-4 text-[13px] leading-relaxed text-white/65">As imagens são pagas à parte, em pacotes, também no teste. Os créditos valem {{ IMAGE_VALIDITY_MONTHS }} meses e somam com os que você já tem.</p>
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
                <li v-for="t in ['Vende no Mercado Livre com 1 conta', 'Usa o Olist ou não usa ERP (CNPJ ou CPF)', 'Perde tempo com reclamações, perguntas e Ads', 'Quer decidir preço e promoção vendo a margem']" :key="t" class="flex gap-3 text-[15px] text-[#2b3050]"><CheckIcon class="mt-0.5 h-5 w-5 shrink-0 text-[#1e8e4e]" aria-hidden="true" />{{ t }}</li>
              </ul>
            </div>
            <div class="fit fit-no" data-reveal>
              <h3 class="fit-title">Ainda não é para você se</h3>
              <ul class="mt-4 space-y-3">
                <li v-for="t in ['Usa outro ERP', 'Precisa de várias contas', 'Vende a maior parte em outros canais']" :key="t" class="flex gap-3 text-[15px] text-[#2b3050]"><XMarkIcon class="mt-0.5 h-5 w-5 shrink-0 text-[#7a809a]" aria-hidden="true" />{{ t }}</li>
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
      <section class="dark-band">
        <div class="moon moon-low" aria-hidden="true" />
        <div class="wrap relative py-20 text-center sm:py-24">
          <h2 class="h2 text-white" data-reveal>Veja o Lunna com a sua rotina. Em 20 minutos.</h2>
          <div class="mt-8" data-reveal><a :href="demoLink" target="_blank" rel="noopener" class="cta cta-lg">Agendar demonstração <ArrowRightIcon class="h-5 w-5" aria-hidden="true" /></a></div>
        </div>
      </section>
    </main>

    <footer class="footer">
      <div class="wrap flex flex-col gap-6 py-10 md:flex-row md:items-start md:justify-between">
        <img src="/brand/lunna-logo.webp" alt="Lunna" width="112" height="32" class="h-8 w-auto self-start" loading="lazy" />
        <nav class="flex flex-wrap gap-x-6 gap-y-2 text-[14px]" aria-label="Rodapé">
          <NuxtLink to="/termos" class="foot-link">Termos</NuxtLink>
          <NuxtLink to="/privacidade" class="foot-link">Privacidade</NuxtLink>
          <NuxtLink to="/login" class="foot-link">Entrar</NuxtLink>
        </nav>
      </div>
      <div class="wrap border-t border-white/10 py-6 text-[13px] leading-relaxed text-white/55">
        <p>O Lunna é um produto independente. Não pertence ao Mercado Livre, ao Mercado Pago ou à Olist, nem é operado ou endossado por eles.</p>
        <p class="mt-1">© {{ year }} Lunna</p>
      </div>
    </footer>

    <!-- celular: botão fixo embaixo depois que o topo sai da tela -->
    <div class="mobile-cta lg:hidden" :class="{ 'mobile-cta-on': pastHero }" :aria-hidden="!pastHero">
      <a :href="demoLink" target="_blank" rel="noopener" class="cta w-full justify-center" :tabindex="pastHero ? 0 : -1">Agendar demonstração</a>
    </div>
  </div>
</template>

<style scoped>
.lp { --navy: #070b1f; --navy-2: #0b1333; --blue: #2d5bff; --blue-2: #1f45e0; --ink: #141829; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: var(--ink); background: #fff; }
.wrap { width: 100%; max-width: 1200px; margin: 0 auto; padding-left: 20px; padding-right: 20px; }
@media (min-width: 640px) { .wrap { padding-left: 32px; padding-right: 32px; } }
.skip { position: absolute; left: -9999px; top: 8px; z-index: 100; background: #fff; color: var(--ink); padding: 8px 12px; border-radius: 8px; }
.skip:focus { left: 8px; }
:where(a, button):focus-visible { outline: 3px solid #9fb4ff; outline-offset: 3px; border-radius: 10px; }

/* títulos */
.h1, .h2, .h3, .plan-name, .plan-price, .step-n, .step-title, .fit-title { font-family: 'Bricolage Grotesque Variable', system-ui, sans-serif; letter-spacing: -0.02em; }
.h1 { margin-top: 18px; font-size: clamp(38px, 5.4vw, 68px); line-height: 1.02; font-weight: 700; color: #fff; }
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
.cta-sm { padding: 8px 14px; font-size: 14px; border-radius: 10px; }
.cta-lg { padding: 14px 24px; font-size: 16px; }
.ghost-dark { display: inline-flex; align-items: center; justify-content: center; gap: 8px; border-radius: 12px; color: #fff; font-weight: 600; border: 1px solid rgba(255, 255, 255, 0.24); background: rgba(255, 255, 255, 0.04); padding: 11px 18px; transition: background .2s, border-color .2s; }
.ghost-dark:hover { background: rgba(255, 255, 255, 0.1); border-color: rgba(255, 255, 255, 0.4); }

/* barra superior */
.topbar { position: fixed; inset: 0 0 auto 0; z-index: 50; color: #fff; transition: background .25s, border-color .25s; border-bottom: 1px solid transparent; }
.topbar-solid { background: rgba(7, 11, 31, 0.78); backdrop-filter: saturate(140%) blur(14px); -webkit-backdrop-filter: saturate(140%) blur(14px); border-bottom-color: rgba(255, 255, 255, 0.08); }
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
.crescent { position: absolute; right: max(4vw, 24px); top: 92px; width: clamp(120px, 16vw, 220px); opacity: .55; pointer-events: none; }

/* topo: tela principal com perspectiva leve e recortes flutuando */
.hero-stage { position: relative; margin: 64px auto 0; max-width: 1080px; perspective: 1800px; }
.hero-tilt { transform: rotateX(3deg); transform-origin: top center; }
.float { position: absolute; width: clamp(220px, 32vw, 420px); height: auto; border-radius: 14px; border: 1px solid rgba(255, 255, 255, 0.5); box-shadow: 0 24px 60px -18px rgba(5, 10, 40, 0.55); background: #fff; }
.float-a { left: -5%; top: 30%; animation: drift 9s ease-in-out infinite; }
.float-b { right: -5%; top: 58%; width: clamp(240px, 40vw, 520px); animation: drift 11s ease-in-out infinite reverse; }
.float-c { right: -3%; bottom: -6%; animation: drift 10s ease-in-out 1s infinite; }
@media (max-width: 767px) { .float-a { left: -2%; top: auto; bottom: -12%; width: 58%; } .float-b { display: none; } }
@keyframes drift { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-8px); } }

.trust { margin: 96px auto 0; display: grid; gap: 14px; max-width: 1080px; grid-template-columns: 1fr; }
@media (min-width: 640px) { .trust { grid-template-columns: repeat(2, 1fr); } }
@media (min-width: 1024px) { .trust { grid-template-columns: repeat(4, 1fr); } }
.trust li { display: flex; gap: 10px; align-items: flex-start; font-size: 14px; line-height: 1.45; color: rgba(255, 255, 255, 0.78); border: 1px solid rgba(255, 255, 255, 0.1); background: rgba(255, 255, 255, 0.03); border-radius: 12px; padding: 12px 14px; }

/* funções */
.pills { position: sticky; top: 72px; z-index: 20; margin: 36px auto 0; display: flex; width: max-content; max-width: 100%; gap: 6px; overflow-x: auto; padding: 6px; border-radius: 9999px; background: rgba(255, 255, 255, 0.86); border: 1px solid #dfe2ee; backdrop-filter: blur(10px); box-shadow: 0 6px 20px -12px rgba(15, 21, 48, .3); scrollbar-width: none; }
.pill { white-space: nowrap; border-radius: 9999px; padding: 8px 16px; font-size: 14px; font-weight: 600; color: #2b3050; }
.pill:hover { background: #eaf0ff; color: var(--blue-2); }
.group-row { display: grid; gap: 36px; align-items: center; scroll-margin-top: 140px; }
@media (min-width: 1024px) { .group-row { grid-template-columns: 0.85fr 1.15fr; gap: 64px; } .group-flip .group-text { order: 2; } .group-flip .group-shot { order: 1; } .group-flip { grid-template-columns: 1.15fr 0.85fr; } }

/* passos */
.steps { position: relative; margin-top: 56px; display: grid; gap: 28px; }
@media (min-width: 768px) { .steps { grid-template-columns: repeat(3, 1fr); gap: 32px; } .steps::before { content: ''; position: absolute; left: 8%; right: 8%; top: 28px; height: 1px; background: linear-gradient(90deg, transparent, #b9c6ff, transparent); } }
.step { position: relative; border-radius: 16px; background: #fff; border: 1px solid #dfe2ee; padding: 24px; }
.step-n { display: inline-flex; height: 56px; width: 56px; align-items: center; justify-content: center; border-radius: 9999px; background: var(--navy-2); color: #fff; font-size: 24px; font-weight: 700; box-shadow: 0 0 0 6px #f4f6fb, 0 10px 30px -10px rgba(45, 91, 255, .7); }
.step-title { margin-top: 16px; font-size: 22px; font-weight: 700; color: var(--ink); }

/* planos */
.toggle { margin: 36px auto 0; display: flex; width: max-content; gap: 4px; padding: 5px; border-radius: 9999px; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.12); }
.toggle button { border-radius: 9999px; padding: 8px 18px; font-size: 14px; font-weight: 600; color: rgba(255, 255, 255, 0.75); }
.toggle button.on { background: #fff; color: var(--navy); }
.toggle-tag { margin-left: 6px; border-radius: 9999px; padding: 2px 8px; font-size: 11px; background: rgba(45, 91, 255, 0.16); color: #9fb4ff; }
.toggle button.on .toggle-tag { background: #eaf0ff; color: var(--blue-2); }
.plans { margin-top: 36px; display: grid; gap: 20px; }
@media (min-width: 900px) { .plans { grid-template-columns: repeat(3, 1fr); } }
.plan { position: relative; display: flex; flex-direction: column; border-radius: 18px; padding: 28px; border: 1px solid rgba(255, 255, 255, 0.12); background: rgba(255, 255, 255, 0.04); }
.plan-hi { border-color: rgba(143, 166, 255, 0.55); background: linear-gradient(180deg, rgba(45, 91, 255, 0.16), rgba(255, 255, 255, 0.04)); box-shadow: 0 30px 80px -40px rgba(45, 91, 255, .8); }
.plan-note { position: absolute; top: -12px; left: 28px; border-radius: 9999px; background: var(--blue); padding: 3px 12px; font-size: 12px; font-weight: 600; color: #fff; }
.plan-name { font-size: 24px; font-weight: 700; color: #fff; }
.plan-price { font-size: 44px; font-weight: 700; line-height: 1; }
.plan a { margin-top: auto; }
.plan ul { margin-bottom: 28px; }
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
  .hero-tilt { transform: none; }
  .cta, .mobile-cta { transition: none; }
}
html:has(.lp) { scroll-behavior: smooth; }
@media (prefers-reduced-motion: reduce) { html:has(.lp) { scroll-behavior: auto; } }
</style>
