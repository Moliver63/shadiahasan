/**
 * afiliados/pagamento.ts — quando o afiliado pode receber.
 *
 * Regra (26/12/2026): a conta é aprovada sem documentos e a comissão acumula.
 * O saque, a aprovação e o registro do Pix só passam com documentos aceitos pela
 * equipe e chave Pix do próprio afiliado. Faltando algo, o saldo fica guardado.
 */
import { sql } from "drizzle-orm";
import { avaliarPagamento, situacaoDoPix, type SituacaoDocumentos, type SituacaoPagamento, type SituacaoPix } from "../../shared/afiliadosPagamento";
import { AfiliadoError, auditar, linhas, exigirSchema, transacao, type Executor } from "./base";

export type EstadoDoPagamento = SituacaoPagamento & { situacaoDocumentos: SituacaoDocumentos; situacaoPix: SituacaoPix; tipoChave: string | null; chaveFinal: string | null };

export async function estadoDoPagamento(afiliadoId: number, tx?: Executor): Promise<EstadoDoPagamento> {
  const [v] = await linhas<{ decisao: string | null; apagadoEm: string | null }>(sql`
    SELECT "decisao", "apagadoEm"::text AS "apagadoEm" FROM "afiliadoVerificacoes" WHERE "afiliadoId" = ${afiliadoId} ORDER BY "id" DESC LIMIT 1`, tx);
  // Já houve decisão "aceito" em algum envio: segue valendo (os arquivos são apagados depois, o resultado fica)
  const [aceito] = await linhas(sql`SELECT 1 AS "x" FROM "afiliadoVerificacoes" WHERE "afiliadoId" = ${afiliadoId} AND "decisao" = 'aceito' LIMIT 1`, tx);
  const documentos: SituacaoDocumentos = aceito ? "aceito"
    : !v || (!v.decisao && v.apagadoEm) ? "nao_enviado"
      : v.decisao === "recusado" ? "reenviar" : "em_analise";
  const [p] = await linhas<{ tipoChave: string; chaveFinal: string; confereDocumento: number; titularConfirmadoEm: string | null }>(sql`
    SELECT "tipoChave", "chaveFinal", "confereDocumento", "titularConfirmadoEm"::text AS "titularConfirmadoEm" FROM "afiliadoDadosPagamento" WHERE "afiliadoId" = ${afiliadoId}`, tx);
  const pix = situacaoDoPix({ existe: !!p, confereDocumento: p?.confereDocumento === 1, titularConfirmado: !!p?.titularConfirmadoEm });
  return { ...avaliarPagamento({ documentos, pix }), situacaoDocumentos: documentos, situacaoPix: pix, tipoChave: p?.tipoChave ?? null, chaveFinal: p?.chaveFinal ?? null };
}

/** Trava o pagamento com uma mensagem que diz o que falta. O saldo não muda. */
export async function exigirPagamentoLiberado(afiliadoId: number, tx?: Executor): Promise<void> {
  const e = await estadoDoPagamento(afiliadoId, tx);
  if (!e.liberado) {
    throw new AfiliadoError(`Pagamento retido: ${e.faltas.join(" ")} O saldo fica guardado para o ciclo seguinte.`, "PRECONDITION_FAILED");
  }
}

/** A equipe confirma que a chave (e-mail, telefone ou aleatória) pertence ao afiliado. Fica na auditoria. */
export async function confirmarTitular(afiliadoId: number, adminId: number): Promise<void> {
  await exigirSchema();
  await transacao(async (tx) => {
    await linhas(sql`SELECT "id" FROM "afiliados" WHERE "id" = ${afiliadoId} FOR UPDATE`, tx);
    const [p] = await linhas<{ tipoChave: string; chaveFinal: string; titular: string; confereDocumento: number }>(sql`
      SELECT "tipoChave", "chaveFinal", "titular", "confereDocumento" FROM "afiliadoDadosPagamento" WHERE "afiliadoId" = ${afiliadoId} FOR UPDATE`, tx);
    if (!p) throw new AfiliadoError("O afiliado ainda não cadastrou a chave Pix.", "PRECONDITION_FAILED");
    if (p.confereDocumento === 1) throw new AfiliadoError("Esta chave já é o CPF/CNPJ do cadastro. Não precisa de confirmação.", "CONFLICT");
    await linhas(sql`UPDATE "afiliadoDadosPagamento" SET "titularConfirmadoEm" = now(), "titularConfirmadoPor" = ${adminId} WHERE "afiliadoId" = ${afiliadoId}`, tx);
    await auditar({ quem: adminId, acao: "titular_pix_confirmado", alvoTipo: "afiliado", alvoId: afiliadoId, depois: `${p.tipoChave} final ${p.chaveFinal} · titular informado: ${p.titular}` }, tx);
  });
}
