/**
 * afiliados/saques.ts — pedido, aprovação e registro de pagamento.
 *
 * O sistema NÃO transfere dinheiro. O Pix é feito fora e registrado aqui.
 * Tudo que mexe no saldo roda com o afiliado travado (SELECT ... FOR UPDATE).
 */
import { sql } from "drizzle-orm";
import { formatarReais } from "../../shared/comercial";
import { AfiliadoError, auditar, linhas, transacao, type Executor } from "./base";
import { exigirPagamentoLiberado } from "./pagamento";
import { conferirComAsaas, sincronizarNaTransacao, travarAfiliado } from "./comissoes";

export async function saldo(afiliadoId: number, tx?: Executor): Promise<number> {
  const [r] = await linhas<{ s: number }>(sql`SELECT COALESCE(SUM("valorCents"), 0)::int AS "s" FROM "afiliadoExtrato" WHERE "afiliadoId" = ${afiliadoId}`, tx);
  return Number(r?.s ?? 0);
}

export async function solicitarSaque(afiliadoId: number, minimoCents: number, userId: number): Promise<{ id: number; valorCents: number }> {
  return transacao(async (tx) => {
    await travarAfiliado(tx, afiliadoId);
    const [af] = await linhas<{ status: string }>(sql`SELECT "status" FROM "afiliados" WHERE "id" = ${afiliadoId}`, tx);
    if (af?.status !== "ativo") throw new AfiliadoError("Saques ficam suspensos enquanto o cadastro não está ativo.", "FORBIDDEN");
    const [pix] = await linhas(sql`SELECT 1 AS "x" FROM "afiliadoDadosPagamento" WHERE "afiliadoId" = ${afiliadoId}`, tx);
    if (!pix) throw new AfiliadoError("Cadastre sua chave Pix antes de pedir o saque.", "PRECONDITION_FAILED");
    // Documentos aceitos e Pix no seu CPF. Sem isso o saldo fica guardado para o ciclo seguinte.
    await exigirPagamentoLiberado(afiliadoId, tx);
    const [aberto] = await linhas(sql`SELECT 1 AS "x" FROM "afiliadoSaques" WHERE "afiliadoId" = ${afiliadoId} AND "status" IN ('solicitado', 'aprovado')`, tx);
    if (aberto) throw new AfiliadoError("Você já tem um pedido de saque em andamento.", "CONFLICT");
    const valor = await saldo(afiliadoId, tx);
    if (valor < minimoCents) throw new AfiliadoError(`O saque mínimo é ${formatarReais(minimoCents)}.`, "PRECONDITION_FAILED");
    const [s] = await linhas<{ id: number }>(sql`INSERT INTO "afiliadoSaques" ("afiliadoId", "valorCents") VALUES (${afiliadoId}, ${valor}) RETURNING "id"`, tx);
    await linhas(sql`UPDATE "afiliadoComissoes" SET "saqueId" = ${s.id} WHERE "afiliadoId" = ${afiliadoId} AND "status" = 'disponivel' AND "saqueId" IS NULL`, tx);
    await auditar({ quem: userId, acao: "saque_pedido", alvoTipo: "saque", alvoId: Number(s.id), depois: valor }, tx);
    return { id: Number(s.id), valorCents: valor };
  });
}

type Saque = { id: number; afiliadoId: number; valorCents: number; status: string };

async function lerSaque(id: number, tx?: Executor): Promise<Saque> {
  const [s] = await linhas<Saque>(sql`SELECT "id", "afiliadoId", "valorCents", "status" FROM "afiliadoSaques" WHERE "id" = ${id}`, tx);
  if (!s) throw new AfiliadoError("Pedido de saque não encontrado.", "NOT_FOUND");
  return s;
}

/**
 * Antes de aprovar, o Asaas é consultado sobre cada comissão do pedido e sobre as
 * já pagas no último ano (um estorno perdido precisa descontar deste pagamento).
 */
export async function aprovarSaque(saqueId: number, adminId: number): Promise<void> {
  const s = await lerSaque(saqueId);
  if (s.status !== "solicitado") throw new AfiliadoError("Este pedido não está aguardando aprovação.", "CONFLICT");
  const itens = await linhas<{ asaasPaymentId: string }>(sql`
    SELECT "asaasPaymentId" FROM "afiliadoComissoes"
     WHERE "saqueId" = ${saqueId} OR ("afiliadoId" = ${s.afiliadoId} AND "status" = 'paga' AND "criadoEm" > now() - interval '365 days')`);
  for (const i of itens) {
    try {
      await conferirComAsaas(i.asaasPaymentId);
    } catch {
      throw new AfiliadoError("Não consegui conferir as cobranças no Asaas agora. Tente de novo em instantes.", "PRECONDITION_FAILED");
    }
  }
  await transacao(async (tx) => {
    await travarAfiliado(tx, s.afiliadoId);
    const atual = await lerSaque(saqueId, tx);
    if (atual.status !== "solicitado") throw new AfiliadoError("Uma comissão mudou na conferência e o pedido foi recusado. Peça ao afiliado um novo saque.", "CONFLICT");
    const [af] = await linhas<{ status: string }>(sql`SELECT "status" FROM "afiliados" WHERE "id" = ${s.afiliadoId}`, tx);
    if (af?.status !== "ativo") throw new AfiliadoError("O afiliado não está ativo.", "CONFLICT");
    await exigirPagamentoLiberado(s.afiliadoId, tx);
    if ((await saldo(s.afiliadoId, tx)) < atual.valorCents) throw new AfiliadoError("O saldo atual é menor que o pedido. Recuse e peça um novo saque.", "CONFLICT");
    await linhas(sql`UPDATE "afiliadoSaques" SET "status" = 'aprovado', "aprovadoPor" = ${adminId}, "aprovadoEm" = now() WHERE "id" = ${saqueId}`, tx);
    await auditar({ quem: adminId, acao: "saque_aprovado", alvoTipo: "saque", alvoId: saqueId, depois: atual.valorCents }, tx);
  });
}

/**
 * Registra um Pix já feito. Se o saldo caiu depois da aprovação, exige
 * confirmação explícita: o registro é do que aconteceu, e a diferença é
 * descontada das próximas comissões.
 */
export async function registrarPagamento(saqueId: number, adminId: number, comprovante: string, confirmarDivergencia = false): Promise<void> {
  const codigo = comprovante.trim();
  if (codigo.length < 6 || codigo.length > 140) throw new AfiliadoError("Informe o identificador do comprovante Pix (ao menos 6 caracteres).");
  const s = await lerSaque(saqueId);
  await transacao(async (tx) => {
    await travarAfiliado(tx, s.afiliadoId);
    const atual = await lerSaque(saqueId, tx);
    if (atual.status !== "aprovado") throw new AfiliadoError("Só dá para registrar pagamento de um pedido aprovado.", "CONFLICT");
    const [usado] = await linhas(sql`SELECT 1 AS "x" FROM "afiliadoSaques" WHERE "comprovante" = ${codigo}`, tx);
    if (usado) throw new AfiliadoError("Este comprovante já foi usado em outro saque.", "CONFLICT");
    // Mesmo com confirmarDivergencia: sem documento aceito e Pix confirmado não se registra pagamento
    await exigirPagamentoLiberado(s.afiliadoId, tx);
    const [af] = await linhas<{ status: string }>(sql`SELECT "status" FROM "afiliados" WHERE "id" = ${s.afiliadoId}`, tx);
    const disponivel = await saldo(s.afiliadoId, tx);
    const [{ n: mudaram }] = await linhas<{ n: number }>(sql`SELECT count(*)::int AS "n" FROM "afiliadoComissoes" WHERE "saqueId" = ${saqueId} AND "status" <> 'disponivel'`, tx);
    if (!confirmarDivergencia && (disponivel < atual.valorCents || mudaram > 0 || af?.status !== "ativo")) {
      throw new AfiliadoError(`DIVERGENCIA: o saldo atual é ${formatarReais(disponivel)}, ${mudaram} comissão(ões) do pedido mudaram e o cadastro está "${af?.status}". Só confirme se o Pix já foi enviado.`, "PRECONDITION_FAILED");
    }
    await linhas(sql`UPDATE "afiliadoSaques" SET "status" = 'pago', "pagoPor" = ${adminId}, "pagoEm" = now(), "comprovante" = ${codigo} WHERE "id" = ${saqueId}`, tx);
    await linhas(sql`INSERT INTO "afiliadoExtrato" ("afiliadoId", "tipo", "valorCents", "saqueId") VALUES (${s.afiliadoId}, 'pagamento', ${-atual.valorCents}, ${saqueId})`, tx);
    const itens = await linhas<{ asaasPaymentId: string }>(sql`UPDATE "afiliadoComissoes" SET "pagaEm" = now() WHERE "saqueId" = ${saqueId} RETURNING "asaasPaymentId"`, tx);
    for (const i of itens) await sincronizarNaTransacao(tx, i.asaasPaymentId);
    await auditar({ quem: adminId, acao: confirmarDivergencia ? "saque_pago_com_divergencia" : "saque_pago", alvoTipo: "saque", alvoId: saqueId, depois: { valorCents: atual.valorCents, comprovante: codigo, saldoAntes: disponivel } }, tx);
  });
}

export async function recusarSaque(saqueId: number, adminId: number, motivo: string, pixNaoEnviado = false): Promise<void> {
  const texto = motivo.trim().slice(0, 300);
  if (texto.length < 3) throw new AfiliadoError("Escreva o motivo da recusa.");
  const s = await lerSaque(saqueId);
  await transacao(async (tx) => {
    await travarAfiliado(tx, s.afiliadoId);
    // Aprovado pode já ter sido pago em outra tela: liberar as comissões pagaria duas vezes
    if ((await lerSaque(saqueId, tx)).status === "aprovado" && !pixNaoEnviado) {
      throw new AfiliadoError("Este saque já foi aprovado. Confirme que nenhum Pix foi enviado antes de recusar.", "PRECONDITION_FAILED");
    }
    const r = await linhas(sql`UPDATE "afiliadoSaques" SET "status" = 'recusado', "motivo" = ${texto} WHERE "id" = ${saqueId} AND "status" IN ('solicitado', 'aprovado') RETURNING "id"`, tx);
    if (!r.length) throw new AfiliadoError("Este pedido já foi encerrado.", "CONFLICT");
    await linhas(sql`UPDATE "afiliadoComissoes" SET "saqueId" = NULL WHERE "saqueId" = ${saqueId}`, tx);
    await auditar({ quem: adminId, acao: "saque_recusado", alvoTipo: "saque", alvoId: saqueId, depois: texto }, tx);
  });
}
