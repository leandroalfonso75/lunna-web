# Lunna Web (Nuxt 4 + Tailwind + Pinia)

Front-end do Lunna, painel para vendedores do Mercado Livre. A API fica em `lunna-api`.

## Leia antes de mexer
- A documentação por seção do menu está em `lunna-api/docs/secoes/` (o que cada tela faz, dados, regras, arquivos).
  Ao mudar uma tela, atualize o documento dela.
- Regras de negócio: `lunna-api/docs/DECISOES.md`.

## Mapa de pastas (`app/`)
- `pages/`: uma página por item do menu (`index` = Visão geral, `produtos/` (lista e `ia/[id]` = Criar Produto com IA),
  `anuncios`, `vendas`, `reclamacoes`, `ads`, `promocoes`, `curva-abc`, `financeiro`, `radar-ml`, `configuracoes/`,
  `assinatura`, `cadastro` (Criar conta) e `admin/` (Painel do Lunna)).
- `components/`: por seção (`painel/`, `produtos/`, `vendas/`, `reclamacoes/`, `ads/`, `promocoes/`, `abc/`, `financeiro/`, `settings/`,
  `admin/` = Painel do Lunna). Em `promocoes/`: `simples/` é a tela da seção (Resumo, Anúncios, Histórico), com o painel
  do anúncio em `novo/PromoPanelNovo.vue`. Há uma regra de escolha só desde 27/12/2026: as telas da regra anterior
  saíram (recuperáveis pelo git).
- `composables/`: estado e chamadas de cada tela (`usePainel`, `useItemsTable`, `useOlistProducts`, `useAbc`…).
- `lib/`: clientes da API (`*Client.ts`), formatação (`format.ts`) e lógica pura (`radar.ts`, `itemsQuery.ts`).
- `layouts/default.vue`: menu lateral. `stores/`, `middleware/`, `plugins/`, `types/`.
- `public/radar/`: base estática do Radar (provisória).
- Testes ficam ao lado do código (`*.test.ts`), com Vitest.

## Regras de ouro
1. O front só exibe, formata e envia filtros. Cálculo e regra de negócio ficam na API.
2. Falar com a API só pelos clientes em `lib/`, nunca com `fetch` solto nos componentes.
3. Dinheiro e porcentagem são formatados por `lib/format.ts` (pt-BR).
4. Sem barra de rolagem horizontal nas tabelas; telas pequenas escondem colunas secundárias.
5. Segredos nunca entram no front nem no git.
6. O Lunna é multi-conta: nada da Lunna Shop (loja piloto) fixo nos textos ou sugestões (SKU, prefixos, exemplos).
7. Layout novo (`layouts/novo.vue`, peças em `components/nv`): as páginas ocupam a largura total ao lado do menu (sem
   largura máxima nem recuo largo). O layout novo nunca reduz a largura útil nem a quantidade de informação visível
   (colunas, cartões) em relação ao layout atual na mesma resolução; tabelas mantêm a fonte e as colunas do atual.
   Conferir em 1366, 1536 e 1920 comparando com o layout atual (pedido do usuário em 27/11/2026).

## Comandos
- Instalar: `npm install`. Rodar: `npm run dev` (porta 3000; a API local em `http://127.0.0.1:3100`).
- Testes: `npm test`. Lint: `npm run lint`. Tipos: `npx nuxi typecheck`.

## Fluxo de trabalho
- O dono não é técnico. Guie cada funcionalidade do começo ao deploy, em linguagem simples: diga em que etapa
  está (branch → testes → merge na main → deploy → conferir no ar), o que acabou de fazer e qual é o próximo passo,
  e explique termos técnicos quando aparecerem. Aplique as boas práticas sem esperar que ele peça.
- Toda funcionalidade nova começa numa branch nova (`feature/<nome>`, ou `fix/<nome>` para correção) criada a partir
  da `main` atualizada, nos repositórios que ela toca. Nunca desenvolver direto na `main`.
- Nunca criar outra pasta, clone ou `git worktree` do projeto: só existem `workspace/lunna-web` e
  `workspace/lunna-api`. Para trabalhar em outra coisa, troque de branch na mesma pasta.
- Commits pequenos em português, testes junto com o código. Antes do merge, testes do front e da API verdes.
- Não fazer push, PR, merge nem deploy sem o dono pedir.
- Deploy (API e front juntos, sempre da `main`): roteiro em `lunna-api/cd/prod/DEPLOY.md`, rodado a partir da pasta
  `lunna-api` com `VERSION=x.y.z ./cd/prod/deploy.sh`. Manifests do front em `cd/prod/`.
- Um teste de tema (claro/escuro) é intermitente; rode de novo antes de investigar.
