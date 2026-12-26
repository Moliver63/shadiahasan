/**
 * Formação e criações da Shadia Hasan, exibidas em /about, na home e nos dados estruturados.
 * Fonte: dados enviados pelo Michel em 26/12/2026 (já filtrados). Nada aqui vem de memória:
 * o que não foi informado (instituição, ano, texto de apresentação) fica ausente e com TODO.
 *
 * Fora do site, por decisão do Michel: formações complementares (ThetaHealing, Barras de Access, Reiki,
 * terapia floral, aromaterapia, auriculoterapia, ventosaterapia, terapias holísticas, PNL, Confronto,
 * PMRR, Imersão PMR, formação de palestrantes) e qualquer menção a realidade virtual.
 */

export interface Formacao {
  /** Nome do curso, como informado. */
  nome: string;
  /** Instituição, só quando informada. */
  instituicao?: string;
  /** TODO(Michel/Shadia): anos e instituições que faltam não foram informados; não preencher de memória. */
}

export const APRESENTACAO_SHADIA =
  "Psicóloga, psicoterapeuta, mentora de desenvolvimento humano, palestrante e criadora de cursos.";

/** Só a Psicologia tem instituição nos dados enviados. TODO(Michel/Shadia): instituição e ano das demais. */
export const GRADUACOES: Formacao[] = [
  { nome: "Psicologia", instituicao: "Univali" },
  { nome: "Naturologia" },
  { nome: "Educação Física (Desenvolvimento Global Humano)" },
  { nome: "Direito" },
];

export interface PosGraduacao extends Formacao {
  emAndamento?: boolean;
  /** Tema de pesquisa, quando informado. */
  pesquisa?: string;
}

/** TODO(Michel/Shadia): instituição da pós em Psicologia Transpessoal; ano de conclusão de ambas. */
export const POS_GRADUACOES: PosGraduacao[] = [
  { nome: "Psicologia Transpessoal" },
  {
    nome: "Neurociências",
    instituicao: "PUCRS",
    emAndamento: true,
    pesquisa:
      "neuroplasticidade e regulação emocional, contribuições da neurociência para a compreensão da mudança cognitiva e comportamental em psicoterapia.",
  },
];

/** Temas de estudo. Lista de interesses, não é título de especialização. */
export const TEMAS_DE_ESTUDO: string[] = [
  "neurociências aplicadas ao comportamento",
  "neuroplasticidade",
  "regulação emocional",
  "pensamentos automáticos",
  "crenças e padrões de comportamento",
  "traumas emocionais",
  "desenvolvimento da identidade",
  "criança interior",
  "relações interpessoais",
  "autoconhecimento",
  "meditação e práticas contemplativas",
];

export interface Criacao {
  nome: string;
  /**
   * Frase curta já existente no site (trecho de shared/catalogoSugerido.ts, conferido por teste).
   * Sem frase: aparece só o nome. TODO(Michel/Shadia): texto de apresentação.
   */
  frase?: string;
}

export const CRIACOES_PRINCIPAIS: Criacao[] = [
  { nome: "Método Shadia Hasan" }, // TODO(Michel/Shadia): frase de apresentação (não existe texto no site)
  { nome: "Filosofia V.A.M.O.S." }, // TODO(Michel/Shadia): frase de apresentação
  { nome: "Mentoria Wake Me Up" }, // TODO(Michel/Shadia): frase de apresentação
  {
    nome: "Jornada do Código Interno",
    frase: "São sete aulas de 12 a 15 minutos, uma por semana.",
  },
];

export const CRIACOES_OUTRAS: Criacao[] = [
  {
    nome: "Permita-se Ser Livre",
    frase: "Nasceu da experiência da Shadia Hasan com atendimentos, mentorias e histórias reais de mudança.",
  },
  { nome: "Terapia por Palavras" }, // TODO(Michel/Shadia): frase
  { nome: "Profetizando Sobre Sua Vida" }, // TODO(Michel/Shadia): frase
  {
    nome: "Pensamentos Automáticos",
    frase: "Ajuda a reconhecer esses pensamentos, entender de onde eles vêm e responder a eles com mais consciência.",
  },
  {
    nome: "A Vida Responde ao que Você Pensa",
    frase: "Cinco aulas, menos de 40 minutos no total.",
  },
  { nome: "Confraria F.L.O.R." }, // TODO(Michel/Shadia): frase
  { nome: "Terapeutiando com Shadia" }, // TODO(Michel/Shadia): frase
];

/** Uma linha, só na página Sobre. Não vai para a home. */
export const CARREIRA_ARTISTICA =
  "Atriz com registro profissional (DRT), com trabalhos em produções audiovisuais e finalista de reality show.";

/** Linha curta de credencial da home (o CRP vem de credenciais.ts). */
export const POS_RESUMO = "pós-graduação em Psicologia Transpessoal e em Neurociências (em andamento)";

export function rotuloPos(p: PosGraduacao): string {
  const inst = p.instituicao ? ` (${p.instituicao})` : "";
  return `${p.nome}${inst}${p.emAndamento ? ", em andamento" : ""}`;
}
export function rotuloGraduacao(g: Formacao): string {
  return g.instituicao ? `${g.nome} (${g.instituicao})` : g.nome;
}
