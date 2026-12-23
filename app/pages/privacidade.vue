<script setup lang="ts">
import LegalPage from '../components/landing/LegalPage.vue'
import '@fontsource-variable/bricolage-grotesque'

/**
 * Política de Privacidade (23/12/2026): rascunho público a partir do Anexo I (tratamento de dados pessoais) e da
 * Cláusula 8 da minuta do contrato, marcado como minuta em revisão. Versão igual à gravada no aceite
 * (TermsAcceptance::PRIVACY_VERSION na API).
 */
definePageMeta({ layout: false })
useHead({ title: 'Política de Privacidade', meta: [{ name: 'robots', content: 'noindex' }] })
</script>

<template>
  <LegalPage title="Política de Privacidade do Lunna" version="2026-12-23-minuta">
    <p>Esta política explica quais dados pessoais o Lunna trata, para quê e como você pode exercer os seus direitos, conforme a Lei nº 13.709/2018 (LGPD).</p>

    <h2>1. Papéis</h2>
    <p>A loja que contrata o Lunna é a controladora dos dados pessoais dos seus compradores. O Lunna é o operador: trata esses dados apenas para prestar o serviço, conforme as instruções da loja. Quanto aos dados cadastrais da loja e dos seus usuários, o Lunna é o controlador.</p>

    <h2>2. Dados tratados</h2>
    <ul>
      <li>Identificação e contato dos usuários do Lunna: nome, e-mail, telefone, CPF ou CNPJ da empresa.</li>
      <li>Dados de compradores recebidos das plataformas conectadas, como nome, pedido, mensagens, perguntas e reclamações.</li>
      <li>Registro das ações feitas no sistema e dados técnicos de acesso, como data e hora, endereço IP e navegador.</li>
      <li>No aceite do contrato: data e hora, versão do contrato e da política, usuário, IP e navegador.</li>
    </ul>

    <h2>3. Para que usamos</h2>
    <p>Para prestar o serviço contratado: ler e organizar os dados da sua conta do Mercado Livre, do Mercado Pago e, se usar, do Olist; calcular lucro e resultado; responder compradores e aplicar ações que você confirmar; cobrar a assinatura e os créditos; dar suporte; e manter a segurança do sistema.</p>
    <p>O Lunna não vende os seus dados, não os mostra a outros clientes e não os usa para outra finalidade, inclusive em benefício de lojas próprias ou de empresas ligadas a ele. A equipe só acessa a sua conta para suporte que você pedir, segurança ou manutenção, e esse acesso fica registrado.</p>

    <h2>4. Segurança</h2>
    <p>Adotamos controle de acesso, comunicação criptografada, separação dos dados entre clientes, cópias de segurança e registro das ações feitas no sistema.</p>

    <h2>5. Fornecedores</h2>
    <p>Usamos fornecedores para hospedagem, cobrança (Asaas) e inteligência artificial (OpenRouter e os modelos que ela disponibiliza). Exigimos deles proteção compatível e avisaremos sobre inclusões. Se algum fornecedor tratar dados fora do Brasil, adotamos os mecanismos exigidos pela LGPD.</p>

    <h2>6. Seus direitos</h2>
    <p>Você pode pedir acesso, correção ou exclusão dos seus dados. Quando o pedido vier de um comprador da sua loja, ajudamos você a responder.</p>

    <h2>7. Incidentes</h2>
    <p>Avisaremos a loja em até 48 horas após confirmar um incidente que envolva dados pessoais, com as informações disponíveis.</p>

    <h2>8. Fim do contrato</h2>
    <p>Você pode pedir a exportação dos seus dados em até 30 dias após o fim do contrato. Depois disso, apagamos os dados e as autorizações de acesso, salvo o que a lei obrigar a guardar.</p>

    <h2>9. Contato</h2>
    <p>Assuntos de privacidade: pelo WhatsApp e e-mail de suporte informados na contratação.</p>
  </LegalPage>
</template>
