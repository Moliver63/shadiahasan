/**
 * Credenciais profissionais da Shadia exibidas no site (home, páginas de curso, /cursos).
 * Um lugar só: o valor muda aqui e aparece em todas as páginas novas.
 *
 * Regra: campo vazio (null) não aparece na tela nem nos dados estruturados.
 * Nada aqui é inventado; o que não é conhecido fica null com TODO.
 */

/** Registro no CRP. Valor já publicado no site (rodapé da home, Termos, Privacidade, página do Programa). */
export const CRP_SHADIA: string | null = "12/27052";

/**
 * Linha curta de formação (home e páginas de curso). Detalhes completos em shared/formacao.ts.
 * Sem instituição/ano além do que foi informado.
 */
export const FORMACAO_SHADIA: string | null = "Pós-graduação em Psicologia Transpessoal e em Neurociências (em andamento)";

/** "CRP 12/27052" ou null quando não há registro cadastrado. */
export function textoCrp(crp: string | null = CRP_SHADIA): string | null {
  const v = (crp ?? "").trim();
  return v ? `CRP ${v}` : null;
}
