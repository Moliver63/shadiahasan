/**
 * Perguntas frequentes do site (página /faq). Fonte única: a página React e o HTML entregue pelo
 * servidor (server/paginasPublicas.ts) leem daqui, para o robô ver o mesmo texto que a pessoa.
 */
export const FAQS_SITE: { category: string; questions: { q: string; a: string }[] }[] = [
  {
    category: "Planos e Pagamentos",
    questions: [
      {
        q: "Quais são os planos disponíveis?",
        a: "Oferecemos 4 planos: Gratuito (acesso limitado), Básico (R$ 49,90/mês), Premium (R$ 99,90/mês - mais popular) e VIP (R$ 299,90/mês com mentoria individual). Cada plano oferece diferentes níveis de acesso aos programas e recursos exclusivos."
      },
      {
        q: "Posso cancelar minha assinatura a qualquer momento?",
        a: "Sim! Você pode cancelar sua assinatura a qualquer momento através da área 'Minha Conta'. O cancelamento é imediato e você manterá acesso até o final do período já pago."
      },
      {
        q: "Qual é a política de reembolso?",
        a: "Oferecemos garantia de 7 dias. Se você não ficar satisfeito com o programa, pode solicitar reembolso total dentro deste período. Após 7 dias, não realizamos reembolsos, mas você pode cancelar a qualquer momento para evitar cobranças futuras."
      },
      {
        q: "Quais formas de pagamento são aceitas?",
        a: "Aceitamos cartões de crédito (Visa, Mastercard, American Express) e PIX através da plataforma Stripe. Os pagamentos são processados de forma segura e criptografada."
      },
    ]
  },
  {
    category: "Realidade Virtual (VR)",
    questions: [
      {
        q: "Preciso ter óculos de realidade virtual?",
        a: "Não é obrigatório! Todos os programas podem ser acessados normalmente pelo computador ou celular. Os óculos VR (Meta Quest) são opcionais e proporcionam uma experiência imersiva adicional."
      },
      {
        q: "Quais dispositivos VR são compatíveis?",
        a: "Nossa plataforma é compatível com Meta Quest (Quest 2, Quest 3, Quest Pro) através do navegador nativo. Também funciona em qualquer dispositivo com suporte a WebXR."
      },
      {
        q: "Como funciona a experiência em VR?",
        a: "Ao acessar pelo Meta Quest, você entra em ambientes imersivos 360° onde pode visualizar os vídeos e conteúdos em um espaço tridimensional. É como estar fisicamente presente em um ambiente de aprendizado."
      },
      {
        q: "A qualidade do vídeo em VR é boa?",
        a: "Sim! Utilizamos streaming adaptativo de alta qualidade (HLS) que ajusta automaticamente a resolução baseado na sua conexão de internet, garantindo a melhor experiência possível."
      },
    ]
  },
  {
    category: "Cursos e Conteúdo",
    questions: [
      {
        q: "Como funcionam os programas?",
        a: "Cada programa é estruturado em módulos e aulas sequenciais. Você avança no seu próprio ritmo, com acesso a vídeos, ebooks, exercícios práticos e materiais complementares."
      },
      {
        q: "Os programas têm certificado?",
        a: "Sim! Ao concluir 100% de um programa, você recebe automaticamente um certificado digital de conclusão que pode ser baixado e compartilhado."
      },
      {
        q: "Posso assistir as aulas quantas vezes quiser?",
        a: "Sim! Enquanto sua assinatura estiver ativa, você tem acesso ilimitado a todos os programas do seu plano e pode revisitar as aulas sempre que desejar."
      },
      {
        q: "Novos programas são adicionados?",
        a: "Sim! Estamos constantemente criando novos programas e atualizando os existentes. Assinantes recebem acesso automático a todos os novos conteúdos sem custo adicional."
      },
      {
        q: "Posso baixar as aulas para assistir offline?",
        a: "Atualmente as aulas são apenas para visualização online (streaming). Porém, os ebooks e materiais complementares podem ser baixados em PDF."
      },
    ]
  },
  {
    category: "Suporte e Dúvidas",
    questions: [
      {
        q: "Como entro em contato com o suporte?",
        a: "Você pode entrar em contato através do WhatsApp (+55 47 99142-6662), email (contato@shadiahasan.com) ou pelo formulário na página de Contato. Respondemos em até 24 horas úteis."
      },
      {
        q: "Há alguma comunidade ou grupo de alunos?",
        a: "Sim! Assinantes dos planos Premium e VIP têm acesso a uma comunidade exclusiva onde podem trocar experiências, fazer perguntas e receber suporte adicional."
      },
      {
        q: "Posso sugerir temas para novos programas?",
        a: "Com certeza! Adoramos ouvir nossos alunos. Envie suas sugestões através do WhatsApp ou email e elas serão consideradas para futuros programas."
      },
    ]
  },
  {
    category: "Técnico",
    questions: [
      {
        q: "Quais navegadores são compatíveis?",
        a: "A plataforma funciona em todos os navegadores modernos: Chrome, Firefox, Safari, Edge. Para VR, recomendamos o navegador nativo do Meta Quest."
      },
      {
        q: "Qual velocidade de internet é necessária?",
        a: "Recomendamos no mínimo 5 Mbps para streaming em qualidade padrão e 10 Mbps ou mais para HD. Para VR, idealmente 20 Mbps para melhor experiência."
      },
      {
        q: "Meus dados estão seguros?",
        a: "Sim! Utilizamos criptografia SSL/TLS em todas as conexões, armazenamento seguro e cumprimos rigorosamente a LGPD (Lei Geral de Proteção de Dados)."
      },
    ]
  },
];
