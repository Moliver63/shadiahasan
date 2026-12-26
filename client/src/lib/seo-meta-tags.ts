/**
 * Mapa de meta tags SEO para todas as páginas do site
 * 
 * Define títulos, descrições e palavras-chave otimizados para SEO
 */

export interface PageSEO {
  title: string;
  description: string;
  keywords?: string;
  ogImage?: string;
}

export const SEO_META_TAGS: Record<string, PageSEO> = {
  '/': {
    title: 'Shadia Hasan | Psicóloga e cursos de autoconhecimento',
    description: 'Cursos online da psicóloga Shadia Hasan para entender pensamentos, emoções e escolhas. Comece por uma aula de R$ 19,90.',
    keywords: 'Shadia Hasan, psicóloga, psicologia, autoconhecimento, cursos online, inteligência emocional, pensamentos automáticos, crescimento pessoal',
  },
  
  '/about': {
    title: 'Sobre Shadia Hasan',
    description: 'Conheça a trajetória da psicóloga e mentora Shadia Hasan e sua abordagem de autoconhecimento, maturidade emocional e transformação pessoal.',
    keywords: 'Shadia Hasan, psicóloga, mentora, biografia, trajetória profissional',
  },
  
  '/contact': {
    title: 'Fale Conosco',
    description: 'Entre em contato com Shadia Hasan para dúvidas, suporte ou informações sobre os cursos de psicologia e autoconhecimento.',
    keywords: 'contato, suporte, atendimento, fale conosco',
  },
  
  '/courses': {
    title: 'Programas e Cursos Online',
    description: 'Conheça os cursos online de psicologia e autoconhecimento da psicóloga Shadia Hasan sobre pensamentos, emoções e escolhas.',
    keywords: 'cursos online, programas, desenvolvimento pessoal, psicologia online, cursos de psicologia',
  },
  
  '/faq': {
    title: 'Perguntas Frequentes',
    description: 'Tire suas dúvidas sobre os cursos, a plataforma, pagamentos e suporte. Respostas para as perguntas mais comuns.',
    keywords: 'FAQ, perguntas frequentes, dúvidas, ajuda, suporte',
  },
  
  '/pricing': {
    title: 'Preços dos Cursos',
    description: 'Escolha o curso de psicologia e autoconhecimento de Shadia Hasan e pague uma vez só, sem mensalidade. Pix, boleto ou cartão. Aula de entrada por R$ 19,90.',
    keywords: 'preços, cursos de psicologia online, pagamento único, autoconhecimento, desenvolvimento humano',
  },

  '/terms': {
    title: 'Termos de Uso',
    description: 'Termos de uso da plataforma Shadia Hasan: regras de acesso, assinaturas, pagamentos e uso do conteúdo.',
  },

  '/privacy': {
    title: 'Política de Privacidade',
    description: 'Como a plataforma Shadia Hasan coleta, usa e protege seus dados pessoais, em conformidade com a LGPD.',
  },

  '/login': {
    title: 'Entrar na Plataforma',
    description: 'Acesse sua conta na plataforma Shadia Hasan e continue sua jornada de transformação interior.',
    keywords: 'login, entrar, acessar conta, área do aluno',
  },
  
  '/signup': {
    title: 'Criar Conta Gratuita',
    description: 'Crie sua conta gratuita e comece sua jornada de transformação pessoal com acesso a conteúdos exclusivos.',
    keywords: 'cadastro, criar conta, registro, inscrição gratuita',
  },
  
  '/dashboard': {
    title: 'Painel do Aluno',
    description: 'Acesse seu painel de controle, acompanhe seu progresso e gerencie suas atividades na plataforma.',
    keywords: 'dashboard, painel do aluno, área do aluno, meus cursos',
  },
  
  '/my-courses': {
    title: 'Meus Cursos',
    description: 'Acesse todos os seus cursos matriculados e continue sua jornada de aprendizado.',
    keywords: 'meus cursos, cursos matriculados, aulas, conteúdo',
  },
  
  '/my-subscription': {
    title: 'Minha Assinatura',
    description: 'Gerencie sua assinatura, plano e pagamentos na plataforma Shadia Hasan.',
    keywords: 'assinatura, plano, pagamento, fatura, upgrade',
  },
  
  '/community': {
    title: 'Comunidade',
    description: 'Conecte-se com outros membros, compartilhe experiências e cresça junto com a comunidade Shadia Hasan.',
    keywords: 'comunidade, networking, conexões, membros, interação',
  },
  
};

/**
 * Obtém meta tags SEO para uma rota específica
 * @param path - Caminho da rota
 * @returns Objeto com meta tags ou valores padrão
 */
export function getSEOMetaTags(path: string): PageSEO {
  return SEO_META_TAGS[path] || {
    title: 'Plataforma de Desenvolvimento Pessoal',
    description: 'Cursos online da psicóloga Shadia Hasan para entender pensamentos, emoções e escolhas. Comece por uma aula de R$ 19,90.',
    keywords: 'psicologia, desenvolvimento pessoal, autoconhecimento',
  };
}
