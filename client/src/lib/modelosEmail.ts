/**
 * Variáveis dos modelos de e-mail da caixa (/admin/emails).
 *
 * No texto do modelo, {{empresa}}, {{setor}}, {{cidade}} (ou qualquer
 * {{palavra}}) viram campos pedidos na hora de inserir. Lógica pura, sem tela.
 */

const VARIAVEL = /\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g;

/** Variáveis usadas no assunto e no corpo, sem repetir, na ordem em que aparecem. */
export function variaveisDoModelo(modelo: { assunto?: string | null; corpo?: string | null }): string[] {
  const achadas: string[] = [];
  for (const texto of [modelo.assunto ?? "", modelo.corpo ?? ""]) {
    const re = new RegExp(VARIAVEL.source, "g");
    let m: RegExpExecArray | null;
    while ((m = re.exec(texto)) !== null) {
      const nome = m[1].toLowerCase();
      if (!achadas.includes(nome)) achadas.push(nome);
    }
  }
  return achadas;
}

/**
 * Troca {{variavel}} pelo valor informado (sem diferenciar maiúscula).
 * Variável sem valor continua como {{variavel}} para ficar visível que falta.
 */
export function aplicarVariaveis(texto: string, valores: Record<string, string>): string {
  const mapa: Record<string, string> = {};
  for (const [k, v] of Object.entries(valores)) mapa[k.toLowerCase()] = v.trim();
  return texto.replace(VARIAVEL, (inteiro, nome: string) => mapa[nome.toLowerCase()] || inteiro);
}

/** "empresa" → "Empresa", "razao_social" → "Razao social". */
export function rotuloDaVariavel(nome: string): string {
  const limpo = nome.replace(/_/g, " ").trim();
  return limpo.charAt(0).toUpperCase() + limpo.slice(1);
}

/**
 * Junta o texto do modelo ao que já foi escrito: corpo vazio é substituído;
 * corpo com texto recebe o modelo no fim, separado por uma linha em branco.
 */
export function juntarCorpo(atual: string, modelo: string): string {
  if (!atual.trim()) return modelo;
  return `${atual.replace(/\s+$/, "")}\n\n${modelo}`;
}
