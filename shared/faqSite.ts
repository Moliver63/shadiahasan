/**
 * Perguntas frequentes do site (página /faq). Fonte única: a página React e o HTML entregue pelo
 * servidor (server/paginasPublicas.ts) leem daqui, para o robô ver o mesmo texto que a pessoa.
 * Preços e condições seguem a página /cursos (pagamento único, sem mensalidade).
 */
export const FAQS_SITE: { category: string; questions: { q: string; a: string }[] }[] = [
  {
    category: "Cursos e Pagamento",
    questions: [
      {
        q: "Quais cursos existem e quanto custam?",
        a: "São quatro cursos, todos com pagamento único e sem mensalidade: Pensamentos Automáticos (R$ 99,90), Jornada Permita-se SER LIVRE (R$ 197,00), Jornada do Código Interno (R$ 99,90) e A vida responde ao que você pensa (R$ 99,90). Os valores atuais estão sempre na página de cursos."
      },
      {
        q: "Preciso assinar ou pagar todo mês?",
        a: "Não. Você paga uma vez só pelo curso que escolher. Não existe mensalidade nem renovação automática."
      },
      {
        q: "Dá para conhecer antes de comprar o curso completo?",
        a: "Dá. Você pode fazer uma aula de entrada de qualquer curso por R$ 19,90, também em pagamento único. A aula abre assim que o pagamento é confirmado e fica disponível por 7 dias. Se gostar, leve o curso completo."
      },
      {
        q: "Quais formas de pagamento são aceitas?",
        a: "Pix, boleto ou cartão. Os pagamentos são processados por plataformas de pagamento seguras, e a confirmação libera o seu acesso."
      },
      {
        q: "Por quanto tempo tenho acesso ao curso?",
        a: "Por 12 meses, contados da confirmação do pagamento. O acesso fica na sua conta nesse período e depois termina. Quem comprou antes de 26 de dezembro de 2026 continua com acesso sem prazo. A aula de entrada de R$ 19,90 tem acesso de 7 dias."
      },
      {
        q: "Qual é a política de reembolso?",
        a: "Você tem 7 dias, contados da confirmação do pagamento, para desistir do curso completo e receber o valor de volta. Para pedir, escreva para contato@shadiahasan.com."
      },
    ]
  },
  {
    category: "Cursos e Conteúdo",
    questions: [
      {
        q: "Como funcionam os cursos?",
        a: "Cada curso é feito de aulas em vídeo, organizadas em sequência. Você assiste no seu ritmo, pelo celular ou pelo computador, e volta às aulas quando quiser."
      },
      {
        q: "Os cursos têm certificado?",
        a: "Sim. Ao concluir 100% de um curso, você recebe um certificado digital de conclusão que pode ser baixado e compartilhado."
      },
      {
        q: "Os cursos substituem terapia?",
        a: "Não. Os cursos são conteúdo educativo e de desenvolvimento pessoal. Não substituem acompanhamento médico ou psicológico, e os resultados variam de pessoa para pessoa."
      },
      {
        q: "Vão surgir novos cursos?",
        a: "Estamos sempre preparando conteúdo novo. Cada curso é vendido separadamente, e você escolhe o que faz sentido para você agora."
      },
      {
        q: "Posso baixar as aulas para assistir offline?",
        a: "As aulas são para assistir online. Os materiais complementares, quando o curso tem, podem ser baixados em PDF."
      },
    ]
  },
  {
    category: "Suporte e Dúvidas",
    questions: [
      {
        q: "Como entro em contato com o suporte?",
        a: "Você pode entrar em contato pelo WhatsApp (+55 47 99166-5536), pelo e-mail contato@shadiahasan.com ou pelo formulário na página de Contato. Respondemos em até 24 horas úteis."
      },
      {
        q: "Posso sugerir temas para novos cursos?",
        a: "Com certeza. Envie sua sugestão pelo WhatsApp ou por e-mail, e ela será considerada nos próximos cursos."
      },
    ]
  },
  {
    category: "Técnico",
    questions: [
      {
        q: "Quais navegadores são compatíveis?",
        a: "A plataforma funciona nos navegadores modernos: Chrome, Firefox, Safari e Edge, no celular e no computador."
      },
      {
        q: "Qual velocidade de internet é necessária?",
        a: "Recomendamos no mínimo 5 Mbps para assistir em qualidade padrão e 10 Mbps ou mais para HD."
      },
      {
        q: "Meus dados estão seguros?",
        a: "Sim. Usamos criptografia em todas as conexões e tratamos seus dados conforme a LGPD (Lei Geral de Proteção de Dados). Detalhes na Política de Privacidade."
      },
    ]
  },
];
