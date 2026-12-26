/**
 * Prazo de acesso dos cursos comprados.
 *
 * Regra (decidida pelo Michel em 26/12/2026):
 *  - Compra feita a partir da publicação desta regra: acesso por 12 meses, contados da data
 *    do pagamento confirmado.
 *  - Compra feita antes: sem prazo (data de fim vazia), como sempre foi.
 *  - A aula de entrada (teste de 1 aula) continua com os 7 dias dela e não passa por aqui.
 *
 * Funções puras, usadas pelo servidor, pelas telas e pelo HTML pré-renderizado.
 */

export const MESES_DE_ACESSO = 12;

/** Texto curto para páginas de curso, checkout e painel. */
export const ROTULO_ACESSO = "Acesso por 12 meses";

/** Explicação completa, para checkout e página do curso, antes do pagamento. */
export const TEXTO_ACESSO_ANTES_DE_PAGAR =
  "Acesso por 12 meses, contados da confirmação do pagamento. Pagamento único, sem mensalidade e sem renovação automática.";

export const MENSAGEM_ACESSO_ENCERRADO =
  "Seu acesso a este curso terminou. O acesso dura 12 meses a partir da compra e esse prazo chegou ao fim. Você pode comprar o curso de novo para voltar a assistir.";

/** Versão dos Termos de Uso que passou a tratar do prazo de acesso. Muda a cada revisão do texto. */
export const VERSAO_TERMOS_ALUNO = "2026-12-26";
export const DATA_TERMOS_ALUNO_EXTENSO = "26 de dezembro de 2026";

/** Soma meses de calendário. 31/12 + 2 meses = 28/02 (não pula para março). */
export function somarMeses(data: Date, meses: number): Date {
  const d = new Date(data.getTime());
  const dia = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + meses);
  const ultimo = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(dia, ultimo));
  return d;
}

export function fimDoAcesso(dataDaCompra: Date, meses = MESES_DE_ACESSO): Date {
  return somarMeses(dataDaCompra, meses);
}

export type SituacaoDoAcesso =
  | { tipo: "sem_prazo" }
  | { tipo: "ativo"; ate: Date }
  | { tipo: "expirado"; em: Date };

export function situacaoDoAcesso(acessoAte: Date | string | null | undefined, agora: Date = new Date()): SituacaoDoAcesso {
  if (acessoAte === null || acessoAte === undefined || acessoAte === "") return { tipo: "sem_prazo" };
  const fim = acessoAte instanceof Date ? acessoAte : new Date(acessoAte);
  if (Number.isNaN(fim.getTime())) return { tipo: "sem_prazo" };
  return fim.getTime() > agora.getTime() ? { tipo: "ativo", ate: fim } : { tipo: "expirado", em: fim };
}

const FUSO = "America/Sao_Paulo";
export function dataBr(d: Date): string {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: FUSO, day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
}

/** Frase para o painel do aluno. */
export function frasePrazoDoAcesso(s: SituacaoDoAcesso): string {
  if (s.tipo === "sem_prazo") return "Acesso sem prazo";
  if (s.tipo === "ativo") return `Acesso até ${dataBr(s.ate)}`;
  return `Acesso encerrado em ${dataBr(s.em)}`;
}
