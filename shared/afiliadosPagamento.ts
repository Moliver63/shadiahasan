/**
 * Quando o afiliado pode receber (sem banco, sem rede).
 *
 * A conta pode ser aprovada sem documentos e a comissão acumula normalmente.
 * O PAGAMENTO só sai com duas coisas em ordem: documentos aceitos pela equipe
 * e chave Pix do próprio afiliado. Enquanto faltar uma delas, o saldo fica
 * guardado para o ciclo seguinte. Nada se perde.
 */

export type SituacaoDocumentos = "nao_enviado" | "em_analise" | "aceito" | "reenviar";

/**
 * - sem_chave: nenhuma chave cadastrada.
 * - confere: a chave é o CPF/CNPJ do cadastro (o sistema comparou).
 * - a_confirmar: é outra chave (e-mail, telefone, aleatória); a equipe confirma o titular antes de pagar.
 * - confirmado: a equipe confirmou o titular.
 */
export type SituacaoPix = "sem_chave" | "confere" | "a_confirmar" | "confirmado";

export type EntradaPagamento = { documentos: SituacaoDocumentos; pix: SituacaoPix };

export type SituacaoPagamento = {
  liberado: boolean;
  documentosOk: boolean;
  pixOk: boolean;
  /** Frases para o afiliado (e para a equipe) dizendo o que falta. */
  faltas: string[];
};

export const ROTULO_DOCUMENTOS: Record<SituacaoDocumentos, string> = {
  nao_enviado: "Pendente: ainda não enviado",
  em_analise: "Em análise pela equipe",
  aceito: "Aprovado",
  reenviar: "Pendente: enviar de novo",
};

export const ROTULO_PIX: Record<SituacaoPix, string> = {
  sem_chave: "Pendente: chave não cadastrada",
  confere: "Ok: chave no seu CPF",
  a_confirmar: "Em conferência: a equipe confirma o titular",
  confirmado: "Ok: titular confirmado pela equipe",
};

/** Os três itens que a equipe confere. O status vem da decisão sobre o envio. */
export const ITENS_DOCUMENTOS = ["Documento com foto (CNH ou RG)", "CPF", "Comprovante de endereço"] as const;

export function avaliarPagamento(e: EntradaPagamento): SituacaoPagamento {
  const documentosOk = e.documentos === "aceito";
  const pixOk = e.pix === "confere" || e.pix === "confirmado";
  const faltas: string[] = [];
  if (!documentosOk) {
    faltas.push(
      e.documentos === "em_analise" ? "Seus documentos estão em análise pela equipe."
        : e.documentos === "reenviar" ? "A equipe pediu um novo envio dos documentos."
          : "Envie seus documentos (CNH ou RG, CPF e comprovante de endereço).",
    );
  }
  if (!pixOk) {
    faltas.push(
      e.pix === "sem_chave" ? "Cadastre sua chave Pix, no seu CPF."
        : "A equipe ainda vai confirmar que a chave Pix é sua.",
    );
  }
  return { liberado: documentosOk && pixOk, documentosOk, pixOk, faltas };
}

/** Pix: o que o sistema consegue provar sozinho é só a chave igual ao CPF/CNPJ do cadastro. */
export function situacaoDoPix(d: { existe: boolean; confereDocumento: boolean; titularConfirmado: boolean }): SituacaoPix {
  if (!d.existe) return "sem_chave";
  if (d.confereDocumento) return "confere";
  return d.titularConfirmado ? "confirmado" : "a_confirmar";
}

export const AVISO_RETENCAO =
  "Enquanto faltar documento aprovado ou a chave Pix não for confirmada como sua, o pagamento fica retido. O saldo continua guardado e segue para o ciclo seguinte. Você não perde nada.";
