// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  // Painel roda em 3101 em dev local (a API roda em 3100).
  devServer: {
    port: 3101
  },

  modules: ['@nuxtjs/tailwindcss', '@pinia/nuxt'],

  app: {
    head: {
      // O `titleTemplate` mora em `app/app.vue`, via `useHead` — aqui o tipo
      // exige uma string, e um `title` padrão aqui rendia "Lunna · Lunna" em
      // toda página sem título próprio.
      title: 'Lunna',
      htmlAttrs: { lang: 'pt-BR' },
      link: [
        { rel: 'icon', href: '/favicon.ico' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' }
      ],
      meta: [{ name: 'theme-color', content: '#070B1F' }]
    }
  },

  runtimeConfig: {
    public: {
      // Sobrescrito em runtime por NUXT_PUBLIC_API_URL. Este valor é só o
      // fallback local (API do Lunna em dev).
      apiUrl: 'http://localhost:3100',
      // Radar Mercado Livre no menu (15/12/2026): oculto em produção; NUXT_PUBLIC_SHOW_RADAR=true mostra
      showRadar: '',
      // Página inicial (23/12/2026): WhatsApp do "Agendar demonstração", só dígitos com DDI (ex.: 5551999999999).
      // NUXT_PUBLIC_WHATSAPP_NUMBER; vazio = o botão abre o WhatsApp sem número, para escolher o contato.
      whatsappNumber: '5599999999999', // provisório (23/12/2026): trocar pelo número real
      // endereço público da página inicial, para o canonical e as prévias (NUXT_PUBLIC_SITE_URL)
      siteUrl: 'https://gestao.lunnashop.com.br'
    }
  },

  css: ['~/assets/css/tokens.css'],

  // 11/12/2026: as páginas sempre conferem a versão no servidor (no-cache), senão o navegador guarda a página de
  // entrada e continua com a versão anterior depois de uma publicação; os arquivos de /_nuxt têm o hash no nome e
  // podem ficar guardados de vez.
  routeRules: {
    '/**': { headers: { 'cache-control': 'no-cache' } },
    '/_nuxt/**': { headers: { 'cache-control': 'public, max-age=31536000, immutable' } }
  }
})
