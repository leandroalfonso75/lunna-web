<script setup lang="ts">
import LegalPage from '../components/landing/LegalPage.vue'
import '@fontsource-variable/bricolage-grotesque'

/**
 * Termos de uso (23/12/2026): rascunho público a partir da minuta do "Contrato de licença de uso e prestação de serviços
 * do software Lunna", marcado como minuta em revisão. A versão é a mesma gravada no aceite do Criar conta
 * (TermsAcceptance::TERMS_VERSION na API): ao mudar o texto, suba as duas.
 */
definePageMeta({ layout: false })
useHead({ title: 'Termos de uso', meta: [{ name: 'robots', content: 'noindex' }] })
</script>

<template>
  <LegalPage title="Contrato de assinatura do Lunna" version="2026-12-23b-minuta">
    <p>As condições de plano, preço, forma de pagamento e início da vigência aparecem na contratação (quadro-resumo). Se houver divergência, o quadro-resumo prevalece quanto a preço, plano e prazo.</p>

    <h2>1. Objeto</h2>
    <p>1.1. A Contratada concede à Contratante licença de uso do software Lunna, acessado pela internet, para gestão de vendas no Mercado Livre. A licença é temporária, não exclusiva e intransferível.</p>
    <p>1.2. O serviço inclui hospedagem, manutenção, correção de erros, atualizações gerais e suporte, nos limites do plano contratado.</p>
    <p>1.3. Não estão incluídos: gestão da loja, criação de anúncios pela equipe da Contratada, consultoria contábil ou fiscal e desenvolvimento sob medida. Esses serviços dependem de proposta separada.</p>
    <p>1.4. Funções identificadas como teste ou protótipo podem ser alteradas ou retiradas e não fazem parte do serviço garantido.</p>
    <p>1.5. O plano inclui os recursos de inteligência artificial para textos, sem que a Contratante precise contratar serviço de terceiros. O uso segue o limite mensal de gerações do plano: 300 no Início, 1.000 no Crescimento e 2.000 no Escala, e 150 no teste gratuito. O limite atualizado é informado no Lunna.</p>
    <p>1.6. A criação de imagens por inteligência artificial usa créditos: cada imagem gerada consome 1 crédito. A assinatura mensal concede 20 créditos a cada mês pago, a anual concede 240 créditos por ano e o teste gratuito concede 5 créditos. Na primeira cobrança paga, os créditos da assinatura são liberados 7 dias após a assinatura; no plano mensal, a partir do segundo mês, a cada mensalidade paga. Os créditos são cumulativos e valem 12 meses. Créditos adicionais são vendidos em pacotes, conforme o item 3.7.</p>

    <h2>2. Acesso e integrações</h2>
    <p>2.1. A Contratante autoriza a conexão do Lunna às suas contas do Mercado Livre, até o número permitido pelo plano (1 conta no Início, até 3 no Crescimento e até 6 no Escala), às contas correspondentes do Mercado Pago e, se usar, ao ERP Olist, pelos meios oficiais de autorização de cada plataforma.</p>
    <p>2.2. A Contratante declara ser titular das contas conectadas ou ter poderes para autorizá-las, e pode revogar o acesso a qualquer momento.</p>
    <p>2.3. A Contratante responde pelos usuários que cadastrar, pela guarda das senhas e pela veracidade dos dados informados, inclusive custos e impostos.</p>
    <p>2.4. O Lunna é um produto independente. Não pertence ao Mercado Livre, ao Mercado Pago ou à Olist, nem é operado ou endossado por eles.</p>
    <p>2.5. O Lunna atende contas do Mercado Livre integradas ao ERP Olist ou sem ERP. Outros ERPs, outros canais de venda e contas além do limite do plano não fazem parte deste contrato, salvo acordo escrito.</p>
    <p>2.6. O Lunna exibe o estoque recebido das plataformas conectadas, mas não controla o estoque, não dá baixa por venda e não sincroniza saldos entre contas. Esse controle cabe à Contratante, no Olist ou no próprio Mercado Livre.</p>

    <h2>3. Preço e pagamento</h2>
    <p>3.1. A assinatura é paga antecipadamente, no valor e na forma do quadro-resumo.</p>
    <p>3.2. O acesso é liberado após o aceite eletrônico deste contrato e a confirmação do primeiro pagamento. No teste gratuito, basta o aceite.</p>
    <p>3.3. Se a Contratante ultrapassar o limite de vendas do plano por dois meses seguidos, a Contratada avisará com 15 dias de antecedência a mudança para o plano adequado. A Contratante poderá aceitar ou cancelar sem multa.</p>
    <p>3.4. O preço pode ser reajustado a cada 12 meses pela variação do IPCA, com aviso prévio de 30 dias.</p>
    <p>3.5. Em caso de atraso, incidem multa de 2% e juros de 1% ao mês. Após 7 dias de atraso, com aviso prévio, o acesso pode ser suspenso. Após 30 dias, o contrato pode ser encerrado.</p>
    <p>3.6. A Contratada emitirá nota fiscal de serviço para cada pagamento.</p>
    <p>3.7. O preço da criação de imagens é exibido no Lunna antes da compra e só é cobrado após a confirmação da Contratante. Mudanças de preço não afetam créditos já comprados.</p>
    <p>3.8. A geração que falhar por erro do sistema não consome crédito. Ao fim do contrato, os créditos comprados e não utilizados serão devolvidos em dinheiro, no prazo do item 4.6. Os créditos concedidos pela assinatura ou pelo teste não são convertidos em dinheiro.</p>
    <p>3.9. O preço de Cliente Colaborador, quando indicado no quadro-resumo, é promocional e vale somente para os primeiros 12 meses. Em contrapartida, a Contratante dará à Contratada um retorno semanal sobre o uso do Lunna nos três primeiros meses. A Contratada pode deixar de oferecer essa condição a novos clientes a qualquer momento, sem afetar quem já a contratou. Na renovação, aplica-se o preço anual normal do plano vigente na época, informado com 30 dias de antecedência, conforme o item 4.2. Essa mudança não é reajuste e não segue o limite do item 3.4.</p>

    <h2>4. Prazo, renovação e cancelamento</h2>
    <p>4.1. O plano mensal vale por um mês e se renova automaticamente. A Contratante pode cancelar quando quiser, sem multa, e mantém o acesso até o fim do período pago.</p>
    <p>4.2. O plano anual vale por 12 meses. A Contratada avisará sobre a renovação com 30 dias de antecedência, informando o preço. A renovação depende da concordância da Contratante.</p>
    <p>4.3. A Contratante pode desistir em até 7 dias da assinatura ou do primeiro pagamento, o que ocorrer por último, e receber de volta tudo o que pagou, inclusive a implantação.</p>
    <p>4.4. Se a Contratante cancelar o plano anual depois desse prazo, receberá o valor pago menos os meses iniciados, calculados pelo preço mensal do mesmo plano vigente na contratação. Não há cobrança adicional se o resultado for zero ou negativo.</p>
    <p>4.5. Se o encerramento partir da Contratada sem culpa da Contratante, ou se o serviço se tornar inviável, a Contratada devolverá o valor proporcional aos dias não utilizados.</p>
    <p>4.6. As devoluções serão feitas em até 10 dias úteis do pedido.</p>
    <p>4.7. Qualquer parte pode encerrar o contrato se a outra descumprir obrigação relevante e não a corrigir em 10 dias após notificação.</p>
    <p>4.8. O teste gratuito, quando houver, dura 15 dias a partir da liberação do acesso, sem cobrança e sem exigência de cartão. As demais cláusulas valem durante o teste.</p>
    <p>4.9. O teste termina sozinho e não gera cobrança automática. A assinatura só começa se a Contratante confirmar e fizer o pagamento. Sem confirmação, o acesso é encerrado e os dados seguem o item 10.</p>

    <h2>5. Suporte e disponibilidade</h2>
    <p>5.1. O suporte atende por WhatsApp e e-mail, em dias úteis, em horário comercial. A primeira resposta ocorre em até 1 dia útil.</p>
    <p>5.2. A Contratada empregará esforços razoáveis para manter o Lunna disponível e avisará sobre manutenções programadas com 24 horas de antecedência.</p>
    <p>5.3. Se o Lunna ficar totalmente indisponível por mais de 24 horas seguidas, por causa da Contratada, a Contratante terá crédito proporcional aos dias afetados.</p>
    <p>5.4. O funcionamento depende de plataformas de terceiros. A Contratada não controla falhas, limites ou mudanças do Mercado Livre, do Mercado Pago, da Olist e de provedores de inteligência artificial, mas informará a Contratante e buscará a adaptação em prazo razoável.</p>

    <h2>6. Ações automáticas e decisões da Contratante</h2>
    <p>6.1. Alterações de preço, promoção, anúncio ou resposta enviadas pelo Lunna dependem de confirmação da Contratante ou de rotina que ela tenha ativado.</p>
    <p>6.2. Rotinas automáticas começam desligadas. Ao ativá-las, a Contratante define os limites de margem e os horários e deve acompanhar os resultados.</p>
    <p>6.3. Os cálculos de lucro, margem e resultado dependem dos dados informados e recebidos das plataformas. São apoio à gestão e não substituem a contabilidade.</p>
    <p>6.4. Sugestões geradas por inteligência artificial podem conter erros e devem ser revisadas antes do uso. A Contratante declara ter direito de uso sobre as fotos e marcas que enviar e, antes de publicar uma imagem gerada, deve conferir se ela representa o produto com fidelidade e respeita as regras do Mercado Livre.</p>
    <p>6.5. A Contratada não garante aumento de vendas, lucro ou posição em buscas.</p>

    <h2>7. Propriedade intelectual e uso permitido</h2>
    <p>7.1. O Lunna, seu código, marca e telas pertencem à Contratada. Os dados da loja pertencem à Contratante.</p>
    <p>7.2. É proibido copiar, revender, sublicenciar, fazer engenharia reversa ou usar o Lunna para fins ilegais ou contrários às regras das plataformas conectadas.</p>
    <p>7.3. O nome, a marca e os resultados da Contratante só podem ser usados em divulgação com autorização escrita.</p>

    <h2>8. Confidencialidade e dados pessoais</h2>
    <p>8.1. Cada parte manterá em sigilo as informações comerciais da outra durante o contrato e por 2 anos após o fim.</p>
    <p>8.2. A Contratada não venderá os dados da Contratante nem os mostrará a outros clientes. Também não os usará para outra finalidade, inclusive em benefício de lojas próprias ou de empresas ligadas a ela. O acesso da equipe à conta ocorrerá apenas para suporte solicitado, segurança ou manutenção, com registro.</p>
    <p>8.3. O tratamento de dados pessoais segue a Lei nº 13.709/2018 (LGPD) e a <NuxtLink to="/privacidade">Política de Privacidade</NuxtLink>.</p>

    <h2>9. Responsabilidade</h2>
    <p>9.1. Cada parte responde pelos danos diretos que causar por descumprimento deste contrato.</p>
    <p>9.2. A responsabilidade total da Contratada fica limitada ao valor pago pela Contratante nos 12 meses anteriores ao fato.</p>
    <p>9.3. A Contratada não responde por lucros cessantes, por atos de terceiros ou por decisões tomadas pela Contratante com base no Lunna.</p>
    <p>9.4. Os limites deste item não se aplicam a dolo, culpa grave ou situações em que a lei proíba a limitação.</p>

    <h2>10. Fim do contrato</h2>
    <p>10.1. A Contratante pode pedir a exportação dos seus dados em formato comum, como CSV, em até 30 dias após o fim do contrato.</p>
    <p>10.2. Depois desse prazo, a Contratada apagará os dados e as autorizações de acesso, salvo o que a lei obrigar a guardar.</p>

    <h2>11. Disposições gerais</h2>
    <p>11.1. Avisos serão enviados aos e-mails informados na contratação.</p>
    <p>11.2. Mudanças neste contrato exigem concordância das duas partes. A tolerância de uma parte não significa renúncia a direito.</p>
    <p>11.3. O contrato não cria sociedade, representação ou vínculo de emprego entre as partes.</p>
    <p>11.4. As partes aceitam a assinatura e o aceite eletrônicos como válidos.</p>
    <p>11.5. Fica eleito o foro da comarca da sede da Contratada, respeitado o foro que a lei garantir à Contratante.</p>
  </LegalPage>
</template>
