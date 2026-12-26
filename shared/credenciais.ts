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
 * TODO(Michel/Shadia): formação acadêmica em uma linha, como ela quer que apareça
 * (ex.: curso, instituição e ano). Sem o dado, o bloco "Formação" não é exibido.
 */
export const FORMACAO_SHADIA: string | null = null;

/** "CRP 12/27052" ou null quando não há registro cadastrado. */
export function textoCrp(crp: string | null = CRP_SHADIA): string | null {
  const v = (crp ?? "").trim();
  return v ? `CRP ${v}` : null;
}
