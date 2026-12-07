/**
 * afiliados/comissoes.ts — motor de comissões.
 *
 * A comissão nasce só de pagamento confirmado no servidor (webhook do Asaas ou
 * consulta à API). Os fatos ficam em `afiliadoAtribuicoes`; a situação é
 * calculada a partir deles (shared/afiliados.situacaoDaComissao) e o extrato é
 * ajustado pela diferença. Por isso repetir ou reordenar eventos não duplica nada.
 */
import { sql } from "drizzle-orm";
import { asaasRequest, isAsaasConfigured, type AsaasWebhookBody } from "../asaas";
import { lerRefConvidado, lerRefPrograma } from "../../shared/comercial";
import { baseDaComissao, situacaoDaComissao, valorDaComissao, valorNoExtrato, type StatusComissao } from "../../shared/afiliados";
import { auditar, garantirSchemaAfiliados, linhas, transacao, type Executor } from "./base";

type Pagamento = NonNullable<AsaasWebhookBody["payment"]>;

const centavos = (v: unknown) => Math.round(Number(v || 0) * 100);

function estornosFeitos(p: Pagamento): { feitoCents: number; emAndamento: boolean; informado: boolean } {
  const lista = Array.isArray(p.refunds) ? p.refunds : [];
  const feitos = lista.filter((r) => String(r.status).toUpperCase() === "DONE");
  return {
    feitoCents: feitos.reduce((s, r) => s + centavos(r.value), 0),
    emAndamento: lista.some((r) => !["DONE", "CANCELLED"].includes(String(r.status).toUpperCase())),
    informado: feitos.length > 0,
  };
}

// ─── Fatos vindos do Asaas ───────────────────────────────────────────────────

async function confirmar(tx: Executor, paymentId: string, p: Pagamento, recebido: boolean): Promise<void> {
  await linhas(sql`
    UPDATE "afiliadoAtribuicoes" SET
      "confirmadoEm" = COALESCE("confirmadoEm", now()),
      "recebidoEm" = CASE WHEN ${recebido ? 1 : 0} = 1 THEN COALESCE("recebidoEm", now()) ELSE "recebidoEm" END,
      "valorPagoCents" = COALESCE(NULLIF(${centavos(p.value)}::int, 0), "valorPagoCents")
    WHERE "asaasPaymentId" = ${paymentId}`, tx);
}

const definir = (paymentId: string, parte: ReturnType<typeof sql>, tx?: Executor) =>
  linhas(sql`UPDATE "afiliadoAtribuicoes" SET ${parte} WHERE "asaasPaymentId" = ${paymentId}`, tx);

async function aplicarEstornoParcial(tx: Executor, paymentId: string, p: Pagamento): Promise<boolean> {
  const e = estornosFeitos(p);
  if (!e.informado) return false;
  // Nunca diminui: uma resposta antiga não pode devolver comissão já descontada.
  await definir(paymentId, sql`"estornadoCents" = GREATEST("estornadoCents", ${e.feitoCents}::int), "estornoIncerto" = 0`, tx);
  return true;
}

/** Retrato atual da cobrança, lido da API. É o que vale na conciliação. */
async function aplicarRetrato(tx: Executor, paymentId: string, p: Pagamento): Promise<void> {
  const status = String(p.status || "").toUpperCase();
  const marcar = (parte: ReturnType<typeof sql>) => definir(paymentId, parte, tx);
  if (p.deleted) return void (await marcar(sql`"desfeita" = 'PAYMENT_DELETED'`));
  if (status === "REFUNDED") return void (await marcar(sql`"desfeita" = 'PAYMENT_REFUNDED', "emDisputa" = 0`));
  if (status === "CHARGEBACK_REQUESTED") return void (await marcar(sql`"desfeita" = 'PAYMENT_CHARGEBACK_REQUESTED'`));
  if (["CHARGEBACK_DISPUTE", "AWAITING_CHARGEBACK_REVERSAL", "REFUND_REQUESTED", "REFUND_IN_PROGRESS"].includes(status)) {
    return void (await marcar(sql`"emDisputa" = 1`));
  }
  if (["RECEIVED", "RECEIVED_IN_CASH", "CONFIRMED"].includes(status)) {
    await confirmar(tx, paymentId, p, status !== "CONFIRMED");
    const emAndamento = estornosFeitos(p).emAndamento;
    await marcar(sql`"desfeita" = NULL, "emDisputa" = ${emAndamento ? 1 : 0}`);
    await aplicarEstornoParcial(tx, paymentId, p);
    return;
  }
  // Voltou a ficar em aberto depois de confirmada (ex.: recebimento em dinheiro desfeito)
  await marcar(sql`"desfeita" = CASE WHEN "confirmadoEm" IS NULL THEN "desfeita" ELSE 'PAGAMENTO_NAO_CONFIRMADO' END`);
}

/**
 * Pergunta ao Asaas e sincroniza. Lança se a consulta falhar (quem chama decide).
 * Se um webhook chegar entre a consulta e a gravação, a resposta é descartada:
 * ela pode ser mais velha que o evento.
 */
export async function conferirComAsaas(paymentId: string): Promise<void> {
  const ler = (tx?: Executor) => linhas<{ afiliadoId: number; versao: number }>(sql`SELECT "afiliadoId", "versao" FROM "afiliadoAtribuicoes" WHERE "asaasPaymentId" = ${paymentId}`, tx);
  const [antes] = await ler();
  if (!antes) return;
  const p = await asaasRequest<Pagamento>("GET", `/payments/${encodeURIComponent(paymentId)}`);
  if (!p?.status) throw new Error("resposta do Asaas sem situação da cobrança");
  await transacao(async (tx) => {
    await travarAfiliado(tx, antes.afiliadoId);
    const [agora] = await ler(tx);
    if (agora.versao !== antes.versao) throw new Error("a cobrança mudou durante a conferência");
    await aplicarRetrato(tx, paymentId, p);
    await definir(paymentId, sql`"conferidoEm" = now()`, tx);
    await sincronizarNaTransacao(tx, paymentId);
  });
}

/** Chamado depois que o Programa tratou o evento. Nunca lança. */
export async function aoEventoDePrograma(body: AsaasWebhookBody): Promise<void> {
  try {
    const p = body.payment;
    const ref = p?.externalReference || "";
    if (!p?.id || (!lerRefPrograma(ref) && !lerRefConvidado(ref))) return;
    if (!(await garantirSchemaAfiliados())) return;
    const id = String(p.id);
    const [atr] = await linhas<{ afiliadoId: number; bloqueio: string | null }>(sql`SELECT "afiliadoId", "bloqueio" FROM "afiliadoAtribuicoes" WHERE "asaasPaymentId" = ${id}`);
    if (!atr || atr.bloqueio) return;

    let consultar = false;
    await transacao(async (tx) => {
      await travarAfiliado(tx, atr.afiliadoId);
      const marcar = (parte: ReturnType<typeof sql>) => definir(id, parte, tx);
      switch (body.event) {
        case "PAYMENT_CONFIRMED":
          await confirmar(tx, id, p, false);
          await aplicarEstornoParcial(tx, id, p);
          break;
        case "PAYMENT_RECEIVED":
          await confirmar(tx, id, p, true);
          await aplicarEstornoParcial(tx, id, p);
          break;
        case "PAYMENT_REFUNDED":
        case "PAYMENT_CHARGEBACK_REQUESTED":
        case "PAYMENT_DELETED":
        case "PAYMENT_RECEIVED_IN_CASH_UNDONE":
          await marcar(sql`"desfeita" = ${body.event}`);
          break;
        case "PAYMENT_PARTIALLY_REFUNDED": {
          const [antes] = await linhas<{ v: number }>(sql`SELECT "estornadoCents" AS "v" FROM "afiliadoAtribuicoes" WHERE "asaasPaymentId" = ${id}`, tx);
          // Sem um total maior que o já descontado, o valor novo é desconhecido:
          // segura a comissão até a consulta (ou o admin) informar
          if (estornosFeitos(p).feitoCents > antes.v) await aplicarEstornoParcial(tx, id, p);
          else {
            await marcar(sql`"estornoIncerto" = 1`);
            consultar = true;
          }
          break;
        }
        case "PAYMENT_CHARGEBACK_DISPUTE":
        case "PAYMENT_REFUND_IN_PROGRESS":
          await marcar(sql`"emDisputa" = 1`);
          break;
        case "PAYMENT_AWAITING_CHARGEBACK_REVERSAL":
          await marcar(sql`"emDisputa" = 1, "conferidoEm" = NULL, "tentadoEm" = NULL`);
          break;
        case "PAYMENT_REFUND_DENIED":
          await marcar(sql`"emDisputa" = 0`);
          break;
        default:
          return;
      }
      await marcar(sql`"versao" = "versao" + 1`);
      await sincronizarNaTransacao(tx, id);
    });
    if (consultar) await conferirComAsaas(id);
  } catch (e) {
    console.warn("[Afiliados] evento não aplicado (a conciliação corrige depois):", e instanceof Error ? e.message : e);
  }
}

// ─── Situação da comissão e extrato ──────────────────────────────────────────

type Atribuicao = {
  asaasPaymentId: string; afiliadoId: number; collectionId: number; percentual: number; diasLiberacao: number; bloqueio: string | null;
  confirmado: boolean; recebido: boolean; valorPagoCents: number | null; estornadoCents: number; estornoIncerto: number;
  desfeita: string | null; emDisputa: number;
};
type Comissao = { id: number; baseCents: number; percentual: number; valorCents: number; status: StatusComissao; saqueId: number | null; paga: boolean; prazoVencido: boolean };

const COMPRA_DESFEITA = ["refunded", "revoked", "cancelled"];

/** Trava o afiliado: tudo que mexe no saldo dele acontece em fila. */
export async function travarAfiliado(tx: Executor, afiliadoId: number): Promise<void> {
  await linhas(sql`SELECT "id" FROM "afiliados" WHERE "id" = ${afiliadoId} FOR UPDATE`, tx);
}

export async function sincronizarNaTransacao(tx: Executor, paymentId: string): Promise<void> {
  const [a] = await linhas<Atribuicao>(sql`
    SELECT *, ("confirmadoEm" IS NOT NULL) AS "confirmado", ("recebidoEm" IS NOT NULL) AS "recebido"
      FROM "afiliadoAtribuicoes" WHERE "asaasPaymentId" = ${paymentId}`, tx);
  if (!a || a.bloqueio) return;
  const [compra] = await linhas<{ status: string; amountCents: number }>(sql`SELECT "status", "amountCents" FROM "programaCompras" WHERE "asaasPaymentId" = ${paymentId}`, tx);
  const desfeitaPor = a.desfeita ?? (compra && COMPRA_DESFEITA.includes(compra.status) ? `compra_${compra.status}` : null);

  const ler = () => linhas<Comissao>(sql`
    SELECT "id", "baseCents", "percentual", "valorCents", "status", "saqueId", ("pagaEm" IS NOT NULL) AS "paga", ("liberaEm" <= now()) AS "prazoVencido"
      FROM "afiliadoComissoes" WHERE "asaasPaymentId" = ${paymentId} FOR UPDATE`, tx);
  let [c] = await ler();

  if (!c) {
    // Só nasce com dinheiro confirmado e compra de pé
    if (desfeitaPor || !a.confirmado || compra?.status !== "active" || !a.valorPagoCents) return;
    const base = baseDaComissao(a.valorPagoCents, compra.amountCents);
    const valor = valorDaComissao(base, a.percentual, a.estornadoCents);
    if (valor <= 0) return;
    await linhas(sql`
      INSERT INTO "afiliadoComissoes" ("asaasPaymentId", "afiliadoId", "collectionId", "baseCents", "percentual", "valorCents", "liberaEm")
      SELECT ${paymentId}, ${a.afiliadoId}, ${a.collectionId}, ${base}, ${a.percentual}, ${valor}, "confirmadoEm" + make_interval(days => ${a.diasLiberacao}::int)
        FROM "afiliadoAtribuicoes" WHERE "asaasPaymentId" = ${paymentId}
      ON CONFLICT ("asaasPaymentId") DO NOTHING`, tx);
    [c] = await ler();
    if (!c) return;
  }

  const valor = valorDaComissao(c.baseCents, c.percentual, a.estornadoCents);
  const [{ soma }] = await linhas<{ soma: number }>(sql`SELECT COALESCE(SUM("valorCents"), 0)::int AS "soma" FROM "afiliadoExtrato" WHERE "comissaoId" = ${c.id}`, tx);
  const status = situacaoDaComissao({
    desfeita: !!desfeitaPor,
    retida: a.emDisputa === 1 || a.estornoIncerto === 1,
    recebida: a.recebido,
    paga: c.paga,
    prazoVencido: c.prazoVencido,
    jaCreditada: soma > 0,
    valorCents: valor,
  });
  // O valor mostrado numa comissão desfeita continua sendo o que ela valia
  const valorExibido = status === "cancelada" || status === "estornada" ? c.valorCents : valor;
  const delta = valorNoExtrato(status, valor) - soma;

  if (status !== c.status || valorExibido !== c.valorCents) {
    await linhas(sql`UPDATE "afiliadoComissoes" SET "status" = ${status}, "valorCents" = ${valorExibido}, "motivo" = ${desfeitaPor}, "atualizadoEm" = now(),
      "validaEm" = CASE WHEN ${status} IN ('disponivel', 'paga') THEN COALESCE("validaEm", now()) ELSE "validaEm" END WHERE "id" = ${c.id}`, tx);
  }
  if (delta !== 0) {
    const tipo = delta > 0 ? "credito" : status === "estornada" || status === "cancelada" ? "estorno" : "ajuste";
    await linhas(sql`INSERT INTO "afiliadoExtrato" ("afiliadoId", "tipo", "valorCents", "comissaoId", "nota") VALUES (${a.afiliadoId}, ${tipo}, ${delta}, ${c.id}, ${desfeitaPor})`, tx);
  }
  // Saldo caiu com um pedido ainda não aprovado: o pedido deixa de valer
  if (delta < 0) {
    const recusados = await linhas<{ id: number }>(sql`
      UPDATE "afiliadoSaques" SET "status" = 'recusado', "motivo" = 'Uma comissão mudou depois do pedido. Peça o saque de novo.'
       WHERE "afiliadoId" = ${a.afiliadoId} AND "status" = 'solicitado' RETURNING "id"`, tx);
    for (const s of recusados) {
      await linhas(sql`UPDATE "afiliadoComissoes" SET "saqueId" = NULL WHERE "saqueId" = ${s.id}`, tx);
      await auditar({ quem: null, acao: "saque_recusado_automatico", alvoTipo: "saque", alvoId: s.id }, tx);
    }
  }
}

export async function sincronizar(paymentId: string): Promise<void> {
  const [a] = await linhas<{ afiliadoId: number }>(sql`SELECT "afiliadoId" FROM "afiliadoAtribuicoes" WHERE "asaasPaymentId" = ${paymentId}`);
  if (!a) return;
  await transacao(async (tx) => {
    await travarAfiliado(tx, a.afiliadoId);
    await sincronizarNaTransacao(tx, paymentId);
  });
}

export async function sincronizarSemFalhar(paymentId: string): Promise<void> {
  try {
    if (await garantirSchemaAfiliados()) await sincronizar(paymentId);
  } catch (e) {
    console.warn("[Afiliados] sincronização falhou:", e instanceof Error ? e.message : e);
  }
}

// ─── Rotina (a cada 10 minutos, junto da cobrança) ───────────────────────────

/**
 * Concilia com o Asaas o que ainda pode mudar. É daqui que saem as liberações
 * por prazo: sem resposta da API, nada é liberado. Também recupera webhook
 * perdido (compra paga sem comissão, estorno que não chegou).
 */
export async function rotinaAfiliados(limite = 40): Promise<number> {
  try {
    if (!isAsaasConfigured() || !(await garantirSchemaAfiliados())) return 0;
    await linhas(sql`DELETE FROM "afiliadoCliques" WHERE "criadoEm" < now() - interval '90 days'`);
    const candidatas = await linhas<{ asaasPaymentId: string }>(sql`
      SELECT a."asaasPaymentId"
        FROM "afiliadoAtribuicoes" a
        LEFT JOIN "afiliadoComissoes" c ON c."asaasPaymentId" = a."asaasPaymentId"
        LEFT JOIN "programaCompras" p ON p."asaasPaymentId" = a."asaasPaymentId"
       WHERE a."bloqueio" IS NULL
         -- Uma tentativa por hora: cobrança que sempre falha não ocupa a fila
         AND (a."tentadoEm" IS NULL OR a."tentadoEm" < now() - interval '1 hour')
         AND (
         (c."id" IS NULL AND p."status" = 'active' AND (a."conferidoEm" IS NULL OR a."conferidoEm" < now() - interval '1 hour'))
         OR (c."status" = 'pendente' AND c."liberaEm" <= now() AND (a."conferidoEm" IS NULL OR a."conferidoEm" < now() - interval '1 hour'))
         OR (c."status" IN ('pendente', 'aprovada', 'disponivel') AND (a."conferidoEm" IS NULL OR a."conferidoEm" < now() - interval '24 hours'))
         OR (c."status" IN ('paga', 'cancelada', 'estornada') AND c."criadoEm" > now() - interval '365 days'
             AND (a."conferidoEm" IS NULL OR a."conferidoEm" < now() - interval '7 days'))
       )
       ORDER BY a."tentadoEm" ASC NULLS FIRST, a."conferidoEm" ASC NULLS FIRST
       LIMIT ${limite}`);
    let ok = 0;
    for (const { asaasPaymentId } of candidatas) {
      try {
        await definir(asaasPaymentId, sql`"tentadoEm" = now()`);
        await conferirComAsaas(asaasPaymentId);
        ok++;
      } catch (e) {
        console.warn(`[Afiliados] conciliação falhou para ${asaasPaymentId}:`, e instanceof Error ? e.message : e);
      }
    }
    return ok;
  } catch (e) {
    console.warn("[Afiliados] rotina falhou:", e instanceof Error ? e.message : e);
    return 0;
  }
}

/** Admin: informa o valor estornado quando o Asaas não detalhou. */
export async function informarEstorno(paymentId: string, estornadoCents: number, adminId: number): Promise<void> {
  const [a] = await linhas<{ id: number; estornadoCents: number }>(sql`SELECT "id", "estornadoCents" FROM "afiliadoAtribuicoes" WHERE "asaasPaymentId" = ${paymentId}`);
  if (!a) return;
  await definir(paymentId, sql`"estornadoCents" = ${estornadoCents}, "estornoIncerto" = 0, "versao" = "versao" + 1`);
  await auditar({ quem: adminId, acao: "estorno_informado", alvoTipo: "atribuicao", alvoId: a.id, antes: a.estornadoCents, depois: estornadoCents });
  await sincronizar(paymentId);
}
