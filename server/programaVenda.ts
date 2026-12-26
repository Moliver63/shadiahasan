/**
 * programaVenda.ts — Venda avulsa de Programas (Asaas) e modelo comercial do site.
 * Localização: server/programaVenda.ts
 *
 * O que se vende é o Programa (`contentCollections`): é ele que o aluno vê na
 * vitrine. Comprar um Programa libera todas as aulas que estão nele, sem prazo,
 * pela tabela `programaCompras`. Assinatura e compra avulsa são direitos
 * independentes: `checkUserHasAccess` consulta os dois, e um não mexe no outro.
 *
 * Modelo comercial (`siteSettings.modeloComercial`):
 *   assinatura → como sempre: planos em /pricing. Não abre cobrança avulsa.
 *   avulso     → cada Programa com preço mostra "Quero começar" e tem checkout próprio.
 * Trocar o modelo NÃO cancela assinatura, não revoga compra e não altera cobrança.
 *
 * Fluxo da compra:
 *   1. criarCheckoutPrograma → cobrança única no Asaas, externalReference
 *      "programa:<userId>:<collectionId>", valor lido do banco (nunca do navegador).
 *   2. webhook (asaas.ts → processarEventoPrograma) → CONFIRMED/RECEIVED libera;
 *      REFUNDED/CHARGEBACK revogam SÓ esta compra; DELETED cancela a pendente.
 *   3. conferirComprasPendentes (rotina de 10 min) → rede de segurança do webhook.
 * O acesso nunca é liberado pela URL de retorno do checkout.
 */

import { eq, sql } from "drizzle-orm";
import * as db from "./db";
import { enviarCompraConfirmadaTikTok, registrarAtribuicaoTikTok } from "./tiktokEvents";
import { paymentHistory } from "../drizzle/schema";
import { AsaasError, asaasRequest, ensureAsaasSchema, isAsaasConfigured, todayInSaoPaulo, type AsaasWebhookBody } from "./asaas";
import { isValidCpfCnpj, onlyDigits } from "../shared/br-document";
import { situacaoDoAcesso, VERSAO_TERMOS_ALUNO } from "../shared/acessoCurso";
import {
  BILLING_TYPE, MODELO_PADRAO, METODOS_PADRAO, MODELOS_COMERCIAIS, REF_PROGRAMA, REF_PROGRAMA_CONVIDADO,
  formatarReais, lerRefConvidado, lerRefPrograma, metodosAtivos, precoVendavel, refConvidado, refPrograma, validarPrecos,
  type MetodoPagamento, type MetodosAtivos, type ModeloComercial,
} from "../shared/comercial";

// ─── Schema sob demanda (idempotente, como o resto do projeto) ───────────────

let schemaPronto: Promise<boolean> | null = null;

/** Colunas comerciais do Programa. Também chamada pelo router de coleções. */
export async function garantirColunasComerciais(d: any): Promise<void> {
  await d.execute(sql`
    ALTER TABLE "contentCollections"
      ADD COLUMN IF NOT EXISTS "priceCents" integer,
      ADD COLUMN IF NOT EXISTS "originalPriceCents" integer,
      ADD COLUMN IF NOT EXISTS "headline" varchar(255),
      ADD COLUMN IF NOT EXISTS "salesDescription" text,
      ADD COLUMN IF NOT EXISTS "forWhom" text,
      ADD COLUMN IF NOT EXISTS "learnings" text,
      ADD COLUMN IF NOT EXISTS "ctaText" varchar(120)
  `);
}

export function garantirSchemaComercial(): Promise<boolean> {
  if (!schemaPronto) {
    schemaPronto = (async () => {
      try {
        const d = await db.getDb();
        if (!d) return false;
        await d.execute(sql`
          CREATE TABLE IF NOT EXISTS "siteSettings" (
            "key" varchar(64) PRIMARY KEY,
            "value" text NOT NULL,
            "updatedBy" integer,
            "updatedAt" timestamp NOT NULL DEFAULT now()
          )
        `);
        await d.execute(sql`
          CREATE TABLE IF NOT EXISTS "siteSettingsHistory" (
            "id" serial PRIMARY KEY,
            "key" varchar(64) NOT NULL,
            "oldValue" text,
            "newValue" text NOT NULL,
            "changedBy" integer,
            "changedAt" timestamp NOT NULL DEFAULT now()
          )
        `);
        await d.execute(sql`
          CREATE TABLE IF NOT EXISTS "programaCompras" (
            "id" serial PRIMARY KEY,
            "userId" integer NOT NULL,
            "collectionId" integer NOT NULL,
            "origem" varchar(16) NOT NULL DEFAULT 'asaas',
            "asaasCustomerId" varchar(64),
            "asaasPaymentId" varchar(64) NOT NULL UNIQUE,
            "billingType" varchar(16),
            "invoiceUrl" text,
            "dueDate" varchar(10),
            "amountCents" integer NOT NULL,
            "status" varchar(16) NOT NULL DEFAULT 'pending',
            "paidAt" timestamp,
            "revokedAt" timestamp,
            "revokedReason" text,
            "grantedBy" integer,
            "createdAt" timestamp NOT NULL DEFAULT now(),
            "updatedAt" timestamp NOT NULL DEFAULT now()
          )
        `);
        // Origem do visitante (anúncios): o pagamento acontece fora do site, então
        // a compra só é atribuída à campanha se isto for gravado no checkout.
        await d.execute(sql`
          ALTER TABLE "programaCompras"
            ADD COLUMN IF NOT EXISTS "fbp" varchar(128),
            ADD COLUMN IF NOT EXISTS "fbc" varchar(255),
            ADD COLUMN IF NOT EXISTS "utmSource" varchar(128),
            ADD COLUMN IF NOT EXISTS "utmMedium" varchar(128),
            ADD COLUMN IF NOT EXISTS "utmCampaign" varchar(191),
            ADD COLUMN IF NOT EXISTS "utmContent" varchar(191),
            ADD COLUMN IF NOT EXISTS "landingUrl" text,
            ADD COLUMN IF NOT EXISTS "clientIp" varchar(64),
            ADD COLUMN IF NOT EXISTS "clientUserAgent" text,
            ADD COLUMN IF NOT EXISTS "ga4ClientId" varchar(32),
            ADD COLUMN IF NOT EXISTS "ga4SessionId" varchar(24),
            ADD COLUMN IF NOT EXISTS "capiPurchaseSentAt" timestamp,
            ADD COLUMN IF NOT EXISTS "ga4PurchaseSentAt" timestamp
        `);
        // Compra sem conta ("pagar primeiro, conta depois"), como no teste de 1 aula
        await d.execute(sql`
          CREATE TABLE IF NOT EXISTS "programaConvidados" (
            "id" serial PRIMARY KEY,
            "tokenHash" varchar(64) NOT NULL UNIQUE,
            "name" varchar(120) NOT NULL,
            "email" varchar(320) NOT NULL,
            "cpfHash" varchar(64) NOT NULL,
            "collectionId" integer NOT NULL,
            "asaasCustomerId" varchar(64),
            "asaasPaymentId" varchar(64) UNIQUE,
            "billingType" varchar(16),
            "invoiceUrl" text,
            "dueDate" varchar(10),
            "amountCents" integer NOT NULL,
            "status" varchar(16) NOT NULL DEFAULT 'creating',
            "userId" integer,
            "userCreated" integer NOT NULL DEFAULT 0,
            "paidAt" timestamp,
            "lastCheckAt" timestamp,
            "atribuicao" text,
            "createdAt" timestamp NOT NULL DEFAULT now(),
            "updatedAt" timestamp NOT NULL DEFAULT now()
          )
        `);
        await d.execute(sql`CREATE INDEX IF NOT EXISTS "programaConvidados_cpf_idx" ON "programaConvidados" ("cpfHash")`);
        // Lembretes de pagamento pendente (1 h e 7 h depois), como no teste de 1 aula
        await d.execute(sql`ALTER TABLE "programaConvidados" ADD COLUMN IF NOT EXISTS "remindersSent" integer NOT NULL DEFAULT 0`);
        await d.execute(sql`ALTER TABLE "programaCompras" ADD COLUMN IF NOT EXISTS "remindersSent" integer NOT NULL DEFAULT 0`);
        // Prazo de acesso (12 meses). Vazio = sem prazo (todas as compras anteriores). A linha única de
        // `acessoPrazo` guarda o instante em que a regra passou a valer: só compras criadas depois dele ganham data de fim.
        await d.execute(sql`ALTER TABLE "programaCompras" ADD COLUMN IF NOT EXISTS "acessoAte" timestamp`);
        await d.execute(sql`CREATE TABLE IF NOT EXISTS "acessoPrazo" ("id" integer PRIMARY KEY DEFAULT 1, "inicio" timestamp NOT NULL DEFAULT now(), "meses" integer NOT NULL DEFAULT 12)`);
        await d.execute(sql`INSERT INTO "acessoPrazo" ("id") VALUES (1) ON CONFLICT ("id") DO NOTHING`);
        // Aceite dos Termos de Uso por versão (aviso de "termos novos" para quem já comprou)
        await d.execute(sql`CREATE TABLE IF NOT EXISTS "termosAlunoAceites" ("userId" integer NOT NULL, "versao" varchar(16) NOT NULL, "aceitoEm" timestamp NOT NULL DEFAULT now(), PRIMARY KEY ("userId", "versao"))`);
        // Respostas do Diário da Transformação online, na conta do aluno (uma linha por aluno)
        await d.execute(sql`
          CREATE TABLE IF NOT EXISTS "diarioRespostas" (
            "userId" integer PRIMARY KEY,
            "dados" text NOT NULL,
            "updatedAt" timestamp NOT NULL DEFAULT now()
          )
        `);
        // Carta para a versão futura (Diário da Transformação online): só o texto, só até o envio
        await d.execute(sql`
          CREATE TABLE IF NOT EXISTS "diarioCartas" (
            "id" serial PRIMARY KEY,
            "userId" integer NOT NULL UNIQUE,
            "texto" text,
            "enviarEm" varchar(10) NOT NULL,
            "enviadaEm" timestamp,
            "createdAt" timestamp NOT NULL DEFAULT now(),
            "updatedAt" timestamp NOT NULL DEFAULT now()
          )
        `);
        await d.execute(sql`CREATE INDEX IF NOT EXISTS "programaCompras_user_idx" ON "programaCompras" ("userId", "status")`);
        await d.execute(sql`CREATE INDEX IF NOT EXISTS "programaCompras_col_idx" ON "programaCompras" ("collectionId")`);
        await garantirColunasComerciais(d);
        return true;
      } catch (e) {
        console.error("[Programa] schema init failed:", e instanceof Error ? e.message : e);
        schemaPronto = null;
        return false;
      }
    })();
  }
  return schemaPronto;
}

type Linhas<T> = { rows: T[] };
async function consulta<T = Record<string, any>>(query: ReturnType<typeof sql>): Promise<T[]> {
  const d = await db.getDb();
  if (!d) throw new Error("db indisponível");
  const r = (await d.execute(query)) as unknown as Linhas<T>;
  return r.rows ?? [];
}

// ─── Configurações (modelo comercial e formas de pagamento) ──────────────────

const CACHE_MS = 15_000;
let cache: { em: number; modelo: ModeloComercial; metodos: MetodosAtivos } | null = null;

export async function lerConfigComercial(): Promise<{ modelo: ModeloComercial; metodos: MetodosAtivos }> {
  if (cache && Date.now() - cache.em < CACHE_MS) return { modelo: cache.modelo, metodos: cache.metodos };
  let modelo: ModeloComercial = MODELO_PADRAO;
  let metodos: MetodosAtivos = { ...METODOS_PADRAO };
  try {
    if (await garantirSchemaComercial()) {
      const rows = await consulta<{ key: string; value: string }>(sql`SELECT "key", "value" FROM "siteSettings" WHERE "key" IN ('modeloComercial', 'metodosPagamentoAvulso')`);
      for (const r of rows) {
        if (r.key === "modeloComercial" && (MODELOS_COMERCIAIS as string[]).includes(r.value)) modelo = r.value as ModeloComercial;
        if (r.key === "metodosPagamentoAvulso") {
          try { metodos = metodosAtivos(JSON.parse(r.value)); } catch { /* valor antigo inválido: fica o padrão */ }
        }
      }
    }
  } catch (e) {
    // Falha de leitura nunca muda o modelo: cai no padrão (assinatura), que é o comportamento de sempre.
    console.warn("[Programa] não foi possível ler a configuração comercial:", e instanceof Error ? e.message : e);
  }
  cache = { em: Date.now(), modelo, metodos };
  return { modelo, metodos };
}

async function gravarConfig(chave: string, valor: string, adminId: number): Promise<void> {
  if (!(await garantirSchemaComercial())) throw new Error("Banco indisponível.");
  const d = await db.getDb();
  if (!d) throw new Error("Banco indisponível.");
  await d.transaction(async (tx) => {
    const atual = (await tx.execute(sql`SELECT "value" FROM "siteSettings" WHERE "key" = ${chave} FOR UPDATE`)) as unknown as Linhas<{ value: string }>;
    const antigo = atual.rows?.[0]?.value ?? null;
    if (antigo === valor) return;
    await tx.execute(sql`
      INSERT INTO "siteSettings" ("key", "value", "updatedBy", "updatedAt") VALUES (${chave}, ${valor}, ${adminId}, now())
      ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedBy" = EXCLUDED."updatedBy", "updatedAt" = now()
    `);
    await tx.execute(sql`INSERT INTO "siteSettingsHistory" ("key", "oldValue", "newValue", "changedBy") VALUES (${chave}, ${antigo}, ${valor}, ${adminId})`);
  });
  cache = null;
}

/** Programas ativos com preço válido: os únicos que podem ser vendidos avulso. */
export async function programasAVenda(): Promise<number[]> {
  try {
    if (!(await garantirSchemaComercial())) return [];
    const rows = await consulta<{ id: number; priceCents: number | null }>(sql`
      SELECT "id", "priceCents" FROM "contentCollections" WHERE "isActive" = 1 AND "priceCents" IS NOT NULL
    `);
    return rows.filter((r) => precoVendavel(r.priceCents)).map((r) => Number(r.id));
  } catch {
    return [];
  }
}

/** Só muda a vitrine e o checkout. Não toca em assinatura, compra ou cobrança existente. */
export async function definirModeloComercial(modelo: ModeloComercial, adminId: number): Promise<void> {
  if (!(MODELOS_COMERCIAIS as string[]).includes(modelo)) throw new Error("Modelo comercial inválido.");
  // Sem programa com preço, "Compra individual" deixaria o site sem nada para vender
  if (modelo === "avulso" && (await programasAVenda()).length === 0) {
    throw new Error("Defina o preço de pelo menos um programa ativo antes de ligar a Compra individual.");
  }
  await gravarConfig("modeloComercial", modelo, adminId);
  console.log(`[Programa] modelo comercial → ${modelo} (admin ${adminId})`);
}

export async function definirMetodosPagamento(metodos: MetodosAtivos, adminId: number): Promise<void> {
  const m = metodosAtivos(metodos);
  if (!m.pix && !m.cartao && !m.boleto) throw new Error("Deixe ao menos uma forma de pagamento ligada.");
  await gravarConfig("metodosPagamentoAvulso", JSON.stringify(m), adminId);
}

export async function historicoConfig(): Promise<Array<{ key: string; oldValue: string | null; newValue: string; changedAt: string; adminNome: string | null }>> {
  if (!(await garantirSchemaComercial())) return [];
  return consulta(sql`
    SELECT h."key", h."oldValue", h."newValue", h."changedAt", u."name" AS "adminNome"
      FROM "siteSettingsHistory" h LEFT JOIN "users" u ON u."id" = h."changedBy"
     ORDER BY h."changedAt" DESC LIMIT 20
  `);
}

// ─── Programa à venda ─────────────────────────────────────────────────────────

export type ProgramaVenda = {
  id: number;
  title: string;
  isActive: number;
  priceCents: number | null;
  originalPriceCents: number | null;
};

async function lerPrograma(collectionId: number): Promise<ProgramaVenda | null> {
  const [p] = await consulta<ProgramaVenda>(sql`
    SELECT "id", "title", "isActive", "priceCents", "originalPriceCents"
      FROM "contentCollections" WHERE "id" = ${collectionId} LIMIT 1
  `);
  return p ?? null;
}

/** Admin: salva os preços (centavos) depois de validar no servidor. */
export async function salvarPrecosPrograma(collectionId: number, precoCentavos: number | null, originalCentavos: number | null): Promise<void> {
  const erro = validarPrecos(precoCentavos, originalCentavos);
  if (erro) throw new Error(erro);
  if (!(await garantirSchemaComercial())) throw new Error("Banco indisponível.");
  await consulta(sql`
    UPDATE "contentCollections" SET "priceCents" = ${precoCentavos}, "originalPriceCents" = ${originalCentavos}, "updatedAt" = now()
     WHERE "id" = ${collectionId}
  `);
}

// ─── Acesso ──────────────────────────────────────────────────────────────────

/**
 * O aluno comprou um Programa que contém esta aula? Vale mesmo que o Programa
 * tenha sido desativado depois (quem comprou não perde o que pagou).
 */
export async function temCompraDaAula(userId: number, lessonId: number): Promise<boolean> {
  try {
    if (!(await garantirSchemaComercial())) return false;
    const rows = await consulta(sql`
      SELECT 1 FROM "programaCompras" pc
        JOIN "contentCollectionItems" i ON i."collectionId" = pc."collectionId"
       WHERE pc."userId" = ${userId} AND pc."status" = 'active' AND (pc."acessoAte" IS NULL OR pc."acessoAte" > now()) AND i."lessonId" = ${lessonId}
       LIMIT 1
    `);
    return rows.length > 0;
  } catch (e) {
    console.warn("[Programa] falha ao checar compra:", e instanceof Error ? e.message : e);
    return false;
  }
}

/**
 * O aluno comprou um Programa com esta aula, mas o acesso de 12 meses já terminou
 * (e não há outra compra valendo)? Devolve a data em que terminou, para a tela explicar.
 */
export async function acessoEncerradoDaAula(userId: number, lessonId: number): Promise<Date | null> {
  try {
    if (!(await garantirSchemaComercial())) return null;
    if (await temCompraDaAula(userId, lessonId)) return null; // comprou de novo: o acesso está valendo
    const rows = await consulta<{ fim: Date | string }>(sql`
      SELECT MAX(pc."acessoAte") AS "fim" FROM "programaCompras" pc
        JOIN "contentCollectionItems" i ON i."collectionId" = pc."collectionId"
       WHERE pc."userId" = ${userId} AND pc."status" = 'active' AND pc."acessoAte" IS NOT NULL AND pc."acessoAte" <= now() AND i."lessonId" = ${lessonId}
    `);
    const fim = rows[0]?.fim;
    return fim ? new Date(fim) : null;
  } catch {
    return null;
  }
}

/** Cursos cobertos por Programas comprados (não contam na cota do plano Básico). */
export async function cursosDosProgramasComprados(userId: number): Promise<Set<number>> {
  try {
    if (!(await garantirSchemaComercial())) return new Set();
    const rows = await consulta<{ courseId: number }>(sql`
      SELECT DISTINCT l."courseId" FROM "programaCompras" pc
        JOIN "contentCollectionItems" i ON i."collectionId" = pc."collectionId"
        JOIN "lessons" l ON l."id" = i."lessonId"
       WHERE pc."userId" = ${userId} AND pc."status" = 'active' AND (pc."acessoAte" IS NULL OR pc."acessoAte" > now())
    `);
    return new Set(rows.map((r) => Number(r.courseId)));
  } catch {
    return new Set();
  }
}

/**
 * Presente do Programa (shared/presentes.ts): admin, compra ativa do Programa
 * ou assinatura Premium/VIP ativa. O teste de 1 aula não dá direito.
 */
export async function podeReceberPresente(userId: number, role: string | null | undefined, collectionId: number): Promise<boolean> {
  if (role === "admin" || role === "superadmin") return true;
  if ((await programasComprados(userId)).includes(collectionId)) return true;
  try {
    const rows = await consulta(sql`
      SELECT 1 FROM "subscriptions" WHERE "userId" = ${userId} AND "status" = 'active' AND "plan" IN ('premium', 'vip') LIMIT 1
    `);
    return rows.length > 0;
  } catch {
    return false;
  }
}

export async function programasComprados(userId: number): Promise<number[]> {
  if (!(await garantirSchemaComercial())) return [];
  const rows = await consulta<{ collectionId: number }>(sql`
    SELECT DISTINCT "collectionId" FROM "programaCompras" WHERE "userId" = ${userId} AND "status" = 'active' AND ("acessoAte" IS NULL OR "acessoAte" > now())
  `);
  return rows.map((r) => Number(r.collectionId));
}

export type CompraDoAluno = {
  id: number; collectionId: number; titulo: string; status: string; amountCents: number;
  invoiceUrl: string | null; dueDate: string | null; paidAt: string | null; createdAt: string;
  /** Fim do acesso. Vazio = sem prazo (compras anteriores à regra dos 12 meses). */
  acessoAte: string | null;
};

export async function comprasDoAluno(userId: number): Promise<CompraDoAluno[]> {
  if (!(await garantirSchemaComercial())) return [];
  return consulta<CompraDoAluno>(sql`
    SELECT pc."id", pc."collectionId", c."title" AS "titulo", pc."status", pc."amountCents",
           pc."invoiceUrl", pc."dueDate", pc."paidAt", pc."createdAt", pc."acessoAte"
      FROM "programaCompras" pc LEFT JOIN "contentCollections" c ON c."id" = pc."collectionId"
     WHERE pc."userId" = ${userId} AND pc."status" IN ('active', 'pending', 'refunded', 'revoked')
     ORDER BY pc."createdAt" DESC
  `);
}

// ─── Checkout ────────────────────────────────────────────────────────────────

export class ProgramaError extends Error {
  constructor(message: string, public code: "BAD_REQUEST" | "CONFLICT" | "PRECONDITION_FAILED" | "UNAVAILABLE" | "NOT_FOUND") {
    super(message);
    this.name = "ProgramaError";
  }
}

async function clienteAsaasDoAluno(userId: number): Promise<string | null> {
  const de = async (q: ReturnType<typeof sql>) => (await consulta<{ c: string }>(q).catch(() => []))[0]?.c ?? null;
  return (
    (await de(sql`SELECT "asaasCustomerId" AS c FROM "programaCompras" WHERE "userId" = ${userId} AND "asaasCustomerId" IS NOT NULL ORDER BY "createdAt" DESC LIMIT 1`)) ??
    (await de(sql`SELECT "asaasCustomerId" AS c FROM "trialPasses" WHERE "userId" = ${userId} ORDER BY "createdAt" DESC LIMIT 1`)) ??
    (await de(sql`SELECT "asaasCustomerId" AS c FROM "asaasAccounts" WHERE "userId" = ${userId} ORDER BY "createdAt" DESC LIMIT 1`))
  );
}

export async function criarCheckoutPrograma(params: {
  userId: number;
  userEmail: string;
  userName?: string | null;
  collectionId: number;
  cpfCnpj: string;
  metodo: MetodoPagamento;
  origin: string;
  atribuicao?: Atribuicao | null;
}): Promise<{ url: string; paymentId: string }> {
  if (!isAsaasConfigured()) throw new ProgramaError("Pagamento indisponível no momento.", "PRECONDITION_FAILED");
  if (!(await ensureAsaasSchema()) || !(await garantirSchemaComercial())) throw new ProgramaError("Banco indisponível. Tente de novo em instantes.", "UNAVAILABLE");

  const programa = await programaAVenda(params.collectionId, params.metodo, params.cpfCnpj);
  const amountCents = programa.priceCents as number;

  const minhas = await consulta<{ id: number; status: string; asaasPaymentId: string; invoiceUrl: string | null; dueDate: string | null; amountCents: number; billingType: string | null; acessoAte: Date | string | null }>(sql`
    SELECT "id", "status", "asaasPaymentId", "invoiceUrl", "dueDate", "amountCents", "billingType", "acessoAte"
      FROM "programaCompras" WHERE "userId" = ${params.userId} AND "collectionId" = ${programa.id}
     ORDER BY "createdAt" DESC
  `);
  // Compra com o prazo vencido não bloqueia: o aluno pode comprar de novo para voltar a assistir
  if (minhas.some((c) => c.status === "active" && situacaoDoAcesso(c.acessoAte).tipo !== "expirado")) throw new ProgramaError("Você já tem este programa. É só abrir a Minha Área.", "CONFLICT");

  // Cobrança pendente de hoje, mesmo valor e mesma forma: reaproveita o link (evita duas faturas)
  const hoje = todayInSaoPaulo();
  const billingType = BILLING_TYPE[params.metodo];
  const reaproveitavel = minhas.find((c) => c.status === "pending" && c.dueDate && c.dueDate >= hoje && c.invoiceUrl && c.amountCents === amountCents && c.billingType === billingType);
  if (reaproveitavel?.invoiceUrl) {
    // Cobrança sem indicação ainda pode recebê-la; a que já tem permanece como está
    const { atribuirCobranca } = await import("./afiliados/atribuicao");
    await atribuirCobranca(reaproveitavel.asaasPaymentId, params.collectionId, params.atribuicao?.afiliado, { userId: params.userId, email: params.userEmail, documento: params.cpfCnpj });
    return { url: reaproveitavel.invoiceUrl, paymentId: reaproveitavel.asaasPaymentId };
  }

  let customerId = await clienteAsaasDoAluno(params.userId);
  if (!customerId) {
    const customer = await asaasRequest<{ id: string }>("POST", "/customers", {
      name: params.userName?.trim() || params.userEmail.split("@")[0],
      email: params.userEmail,
      cpfCnpj: onlyDigits(params.cpfCnpj),
      externalReference: `user:${params.userId}`,
    });
    customerId = customer.id;
  }

  // Boleto precisa de prazo para compensar; Pix e cartão vencem hoje.
  const dueDate = params.metodo === "boleto" ? diasDepois(hoje, 3) : hoje;
  const corpo: Record<string, unknown> = {
    customer: customerId,
    billingType,
    value: Number((amountCents / 100).toFixed(2)),
    dueDate,
    description: `Programa ${programa.title} - Shadia Hasan`.slice(0, 500),
    externalReference: refPrograma(params.userId, programa.id),
  };
  const successUrl = `${params.origin}/checkout/success?provider=asaas&programa=${programa.id}`;
  let payment: { id: string; invoiceUrl?: string };
  try {
    payment = await asaasRequest("POST", "/payments", { ...corpo, callback: { successUrl, autoRedirect: false } });
  } catch (e) {
    if (e instanceof AsaasError && e.status === 400 && /callback|successUrl|dom[ií]nio/i.test(e.message)) {
      console.warn("[Programa] successUrl recusada; criando cobrança sem callback:", e.message);
      payment = await asaasRequest("POST", "/payments", corpo);
    } else {
      throw e;
    }
  }
  if (!payment.invoiceUrl) throw new ProgramaError("Cobrança criada, mas o link ainda não está disponível. Tente de novo em instantes.", "UNAVAILABLE");

  // Outras cobranças pendentes deste programa deixam de valer (não pagar duas vezes)
  for (const antiga of minhas.filter((c) => c.status === "pending")) {
    try { await asaasRequest("DELETE", `/payments/${encodeURIComponent(antiga.asaasPaymentId)}`); } catch { /* já paga ou removida */ }
    await consulta(sql`UPDATE "programaCompras" SET "status" = 'cancelled', "updatedAt" = now() WHERE "id" = ${antiga.id} AND "status" = 'pending'`);
  }

  await consulta(sql`
    INSERT INTO "programaCompras" ("userId", "collectionId", "origem", "asaasCustomerId", "asaasPaymentId", "billingType", "invoiceUrl", "dueDate", "amountCents", "status")
    VALUES (${params.userId}, ${programa.id}, 'asaas', ${customerId}, ${payment.id}, ${billingType}, ${payment.invoiceUrl}, ${dueDate}, ${amountCents}, 'pending')
    ON CONFLICT ("asaasPaymentId") DO NOTHING
  `);

  await gravarAtribuicao(payment.id, params.atribuicao);
  const { atribuirCobranca } = await import("./afiliados/atribuicao");
  await atribuirCobranca(payment.id, programa.id, params.atribuicao?.afiliado, { userId: params.userId, email: params.userEmail, documento: params.cpfCnpj });

  await db.upsertProviderPayment({
    userId: params.userId,
    amount: amountCents,
    currency: "BRL",
    status: "pending",
    paymentMethod: `asaas:${billingType.toLowerCase()}`,
    stripeInvoiceId: `asaas:${payment.id}`,
    providerStatus: "PAYMENT_CREATED",
    paymentUrl: payment.invoiceUrl,
    dueDate,
    planSlug: "programa",
    description: descricaoFinanceiro(programa.title),
  }).catch((e) => console.error("[Programa] cobrança pendente não registrada no financeiro:", e));

  console.log(`[Programa] cobrança criada: ${payment.id} user ${params.userId} programa ${programa.id} ${formatarReais(amountCents)}`);
  return { url: payment.invoiceUrl, paymentId: payment.id };
}

/** Regras comuns aos dois checkouts. Preço SEMPRE do banco; o navegador não manda valor. */
async function programaAVenda(collectionId: number, metodo: MetodoPagamento, cpfCnpj: string): Promise<ProgramaVenda> {
  const { modelo, metodos } = await lerConfigComercial();
  if (modelo !== "avulso") throw new ProgramaError("A compra individual não está disponível agora. Veja os planos de assinatura.", "PRECONDITION_FAILED");
  if (!metodos[metodo]) throw new ProgramaError("Esta forma de pagamento não está disponível.", "BAD_REQUEST");
  if (!isValidCpfCnpj(cpfCnpj)) throw new ProgramaError("CPF/CNPJ inválido. Confira os números e tente de novo.", "BAD_REQUEST");
  const programa = await lerPrograma(collectionId);
  if (!programa || programa.isActive !== 1) throw new ProgramaError("Programa não encontrado.", "NOT_FOUND");
  if (!precoVendavel(programa.priceCents)) throw new ProgramaError("Este programa ainda não está à venda.", "PRECONDITION_FAILED");
  return programa;
}

export type Atribuicao = {
  fbp?: string | null; fbc?: string | null;
  utmSource?: string | null; utmMedium?: string | null; utmCampaign?: string | null; utmContent?: string | null;
  landingUrl?: string | null; clientIp?: string | null; clientUserAgent?: string | null;
  ga4ClientId?: string | null; ga4SessionId?: string | null;
  /** TikTok (só com consentimento): ver server/tiktokEvents.ts */
  ttclid?: string | null; ttp?: string | null; tiktokConsent?: boolean | null;
  /** Referência de afiliado assinada pelo servidor (server/afiliados). */
  afiliado?: string | null;
};

/** Grava a origem do visitante na compra. Falha aqui nunca impede a venda. */
async function gravarAtribuicao(paymentId: string, a?: Atribuicao | null): Promise<void> {
  if (!a) return;
  try {
    await consulta(sql`
      UPDATE "programaCompras" SET
        "fbp" = COALESCE("fbp", ${a.fbp ?? null}), "fbc" = COALESCE("fbc", ${a.fbc ?? null}),
        "utmSource" = COALESCE("utmSource", ${a.utmSource ?? null}), "utmMedium" = COALESCE("utmMedium", ${a.utmMedium ?? null}),
        "utmCampaign" = COALESCE("utmCampaign", ${a.utmCampaign ?? null}), "utmContent" = COALESCE("utmContent", ${a.utmContent ?? null}),
        "landingUrl" = COALESCE("landingUrl", ${a.landingUrl ?? null}), "clientIp" = COALESCE("clientIp", ${a.clientIp ?? null}),
        "clientUserAgent" = COALESCE("clientUserAgent", ${a.clientUserAgent ?? null}),
        "ga4ClientId" = COALESCE("ga4ClientId", ${a.ga4ClientId ?? null}), "ga4SessionId" = COALESCE("ga4SessionId", ${a.ga4SessionId ?? null})
      WHERE "asaasPaymentId" = ${paymentId}
    `);
  } catch (e) {
    console.warn("[Programa] atribuição não gravada:", e instanceof Error ? e.message : e);
  }
  await registrarTikTokDaCompra(paymentId, a);
}

/** TikTok: só com consentimento (LGPD). Nunca lança. */
async function registrarTikTokDaCompra(paymentId: string, a?: Atribuicao | null): Promise<void> {
  try {
    const d = await db.getDb();
    if (d) await registrarAtribuicaoTikTok(d as any, paymentId, "programa", a);
  } catch (e) {
    console.warn("[Programa→TikTok] atribuição não gravada:", e instanceof Error ? e.message : e);
  }
}

function diasDepois(dataIso: string, dias: number): string {
  const d = new Date(`${dataIso}T12:00:00-03:00`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function descricaoFinanceiro(titulo: string | null | undefined): string {
  return `Programa ${titulo || ""} (Asaas)`.replace(/\s+/g, " ").trim();
}

// ─── Webhook ─────────────────────────────────────────────────────────────────

export function ehEventoPrograma(body: AsaasWebhookBody): boolean {
  const ref = body.payment?.externalReference || "";
  return REF_PROGRAMA.test(ref) || REF_PROGRAMA_CONVIDADO.test(ref);
}

type Compra = { id: number; userId: number; collectionId: number; status: string; amountCents: number; invoiceUrl: string | null; dueDate: string | null; asaasCustomerId: string | null };

/**
 * Idempotente: CONFIRMED e RECEIVED da mesma cobrança liberam uma vez só, e
 * o financeiro usa a mesma chave `asaas:<id>` (upsert). Um evento repetido
 * já é barrado antes, em `recordAsaasEvent`.
 *
 * Compra sem conta ("programaguest:<convidado>:<programa>"): a conta nasce
 * aqui, quando o pagamento é confirmado, e daí segue o caminho normal.
 */
export async function processarEventoPrograma(body: AsaasWebhookBody): Promise<void> {
  await aplicarEventoPrograma(body);
  // Comissão de afiliado: sempre depois da compra tratada e sem poder derrubá-la.
  const { aoEventoDePrograma } = await import("./afiliados/comissoes");
  await aoEventoDePrograma(body);
}

async function aplicarEventoPrograma(body: AsaasWebhookBody): Promise<void> {
  if (!(await garantirSchemaComercial())) throw new Error("schema comercial indisponível");
  const payment = body.payment!;
  const paymentId = String(payment.id || "");
  if (!paymentId) throw new Error("evento sem id de cobrança");
  const confirmado = body.event === "PAYMENT_CONFIRMED" || body.event === "PAYMENT_RECEIVED";

  const convidado = lerRefConvidado(payment.externalReference);
  let contaNova = false;
  let [compra] = await consulta<Compra>(sql`SELECT * FROM "programaCompras" WHERE "asaasPaymentId" = ${paymentId} LIMIT 1`);

  if (convidado) {
    if (!compra) {
      if (!confirmado) {
        // Ainda sem conta e sem compra: só a compra pendente muda de estado
        if (body.event === "PAYMENT_DELETED") await consulta(sql`UPDATE "programaConvidados" SET "status" = 'cancelled', "updatedAt" = now() WHERE "asaasPaymentId" = ${paymentId} AND "status" = 'pending'`);
        return;
      }
      const m = await materializarConvidado(convidado.convidadoId, paymentId);
      if (!m) return;
      contaNova = m.contaNova;
      [compra] = await consulta<Compra>(sql`SELECT * FROM "programaCompras" WHERE "asaasPaymentId" = ${paymentId} LIMIT 1`);
    } else {
      const [c] = await consulta<{ userCreated: number }>(sql`SELECT "userCreated" FROM "programaConvidados" WHERE "asaasPaymentId" = ${paymentId}`);
      contaNova = c?.userCreated === 1;
    }
    if (!compra) return;
  } else if (!compra) {
    const ref = lerRefPrograma(payment.externalReference);
    if (!ref) return;
    // Registro local perdido: recria pelo externalReference (valor = o cobrado)
    await consulta(sql`
      INSERT INTO "programaCompras" ("userId", "collectionId", "origem", "asaasCustomerId", "asaasPaymentId", "billingType", "invoiceUrl", "dueDate", "amountCents", "status")
      VALUES (${ref.userId}, ${ref.collectionId}, 'asaas', ${payment.customer ?? null}, ${paymentId}, ${payment.billingType ?? null}, ${payment.invoiceUrl ?? null}, ${payment.dueDate ?? null}, ${Math.round(Number(payment.value || 0) * 100)}, 'pending')
      ON CONFLICT ("asaasPaymentId") DO NOTHING
    `);
    [compra] = await consulta<Compra>(sql`SELECT * FROM "programaCompras" WHERE "asaasPaymentId" = ${paymentId} LIMIT 1`);
    if (!compra) return;
  }

  const [prog] = await consulta<{ title: string }>(sql`SELECT "title" FROM "contentCollections" WHERE "id" = ${compra.collectionId}`).catch(() => []);
  const descricao = descricaoFinanceiro(prog?.title);
  const pago = Math.round(Number(payment.value || 0) * 100);

  switch (body.event) {
    case "PAYMENT_CONFIRMED":
    case "PAYMENT_RECEIVED": {
      if (compra.status === "refunded" || compra.status === "revoked") return; // não reativa estorno nem revogação
      if (pago < compra.amountCents) {
        console.warn(`[Programa] valor pago (${payment.value}) menor que o cobrado; ignorado: ${paymentId}`);
        return;
      }
      // UPDATE condicional: só a primeira das chamadas concorrentes "ganha" a ativação
      const ativadas = await consulta(sql`
        UPDATE "programaCompras" SET "status" = 'active', "paidAt" = COALESCE("paidAt", now()), "updatedAt" = now(),
               "acessoAte" = CASE
                 WHEN "acessoAte" IS NULL AND "createdAt" >= (SELECT "inicio" FROM "acessoPrazo" WHERE "id" = 1)
                   THEN COALESCE("paidAt", now()) + make_interval(months => (SELECT "meses" FROM "acessoPrazo" WHERE "id" = 1))
                 ELSE "acessoAte" END
         WHERE "id" = ${compra.id} AND "status" <> 'active' RETURNING "id"
      `);
      await db.upsertProviderPayment({
        userId: compra.userId,
        amount: pago,
        currency: "BRL",
        status: "completed",
        paymentMethod: `asaas${payment.billingType ? `:${payment.billingType.toLowerCase()}` : ""}`,
        stripeInvoiceId: `asaas:${paymentId}`,
        providerStatus: body.event,
        paymentUrl: payment.invoiceUrl || compra.invoiceUrl,
        dueDate: payment.dueDate || compra.dueDate,
        paidAt: payment.paymentDate ? new Date(`${payment.paymentDate.slice(0, 10)}T12:00:00-03:00`) : new Date(),
        refundedAmount: 0,
        planSlug: "programa",
        description: descricao,
      });
      if (convidado) {
        await consulta(sql`UPDATE "programaConvidados" SET "status" = 'paid', "paidAt" = COALESCE("paidAt", now()), "updatedAt" = now() WHERE "asaasPaymentId" = ${paymentId} AND "status" <> 'paid'`);
      }
      if (ativadas.length > 0) {
        console.log(`[Programa] liberado: user ${compra.userId} programa ${compra.collectionId}${convidado ? " (compra sem conta)" : ""}`);
        // Uma vez por cobrança: CONFIRMED e RECEIVED chegam os dois e a Meta não pode contar duas compras.
        await enviarCompraParaMeta(compra.id, paymentId, prog?.title);
        await enviarCompraParaGA4(compra.id, paymentId, prog?.title);
        await enviarCompraParaTikTok(compra.id, paymentId, prog?.title);
        await avisarCompraLiberada(compra, prog?.title ?? "seu programa", pago, payment.billingType, contaNova);
      }
      return;
    }

    case "PAYMENT_REFUNDED":
    case "PAYMENT_CHARGEBACK_REQUESTED": {
      // Revoga SÓ esta compra. Assinatura e outras compras do aluno seguem como estão.
      await consulta(sql`
        UPDATE "programaCompras" SET "status" = 'refunded', "revokedAt" = now(), "revokedReason" = ${body.event}, "updatedAt" = now()
         WHERE "id" = ${compra.id}
      `);
      const d = await db.getDb();
      if (d) await d.update(paymentHistory).set({ status: "refunded", refundedAmount: compra.amountCents, providerStatus: body.event }).where(eq(paymentHistory.stripeInvoiceId, `asaas:${paymentId}`));
      return;
    }

    case "PAYMENT_AWAITING_CHARGEBACK_REVERSAL": {
      // Disputa de chargeback ganha: o dinheiro volta, o acesso volta.
      const r = await consulta(sql`
        UPDATE "programaCompras" SET "status" = 'active', "revokedAt" = NULL, "revokedReason" = NULL, "updatedAt" = now()
         WHERE "id" = ${compra.id} AND "status" = 'refunded' AND "revokedReason" = 'PAYMENT_CHARGEBACK_REQUESTED' RETURNING "id"
      `);
      if (r.length) {
        const d = await db.getDb();
        if (d) await d.update(paymentHistory).set({ status: "completed", refundedAmount: 0, providerStatus: body.event }).where(eq(paymentHistory.stripeInvoiceId, `asaas:${paymentId}`));
        console.log(`[Programa] chargeback revertido: acesso devolvido (compra ${compra.id})`);
      }
      return;
    }

    case "PAYMENT_RESTORED": {
      // Cobrança excluída e depois restaurada no Asaas: volta a ser pendente.
      await consulta(sql`UPDATE "programaCompras" SET "status" = 'pending', "updatedAt" = now() WHERE "id" = ${compra.id} AND "status" = 'cancelled'`);
      if (convidado) await consulta(sql`UPDATE "programaConvidados" SET "status" = 'pending', "updatedAt" = now() WHERE "asaasPaymentId" = ${paymentId} AND "status" = 'cancelled'`);
      return;
    }

    case "PAYMENT_PARTIALLY_REFUNDED": {
      // Estorno parcial é acordo (desconto), não desistência: o acesso continua.
      console.log(`[Programa] estorno parcial na compra ${compra.id}; acesso mantido`);
      const d = await db.getDb();
      if (d) await d.update(paymentHistory).set({ providerStatus: body.event }).where(eq(paymentHistory.stripeInvoiceId, `asaas:${paymentId}`));
      return;
    }

    case "PAYMENT_CHARGEBACK_DISPUTE":
    case "PAYMENT_REFUND_IN_PROGRESS":
      // Em andamento: o acesso só muda no resultado (REFUNDED, CHARGEBACK_REQUESTED ou reversão).
      console.log(`[Programa] ${body.event} na compra ${compra.id}; aguardando resultado`);
      return;

    case "PAYMENT_OVERDUE":
    case "PAYMENT_DELETED": {
      // Só cancela o que não foi pago. Vencida fica pendente (boleto ainda pode compensar);
      // removida no Asaas vira cancelada.
      if (body.event === "PAYMENT_DELETED") {
        await consulta(sql`UPDATE "programaCompras" SET "status" = 'cancelled', "updatedAt" = now() WHERE "id" = ${compra.id} AND "status" = 'pending'`);
      }
      if (compra.status === "pending") {
        await db.upsertProviderPayment({
          userId: compra.userId,
          amount: compra.amountCents,
          currency: "BRL",
          status: body.event === "PAYMENT_DELETED" ? "failed" : "pending",
          paymentMethod: "asaas",
          stripeInvoiceId: `asaas:${paymentId}`,
          providerStatus: body.event,
          paymentUrl: payment.invoiceUrl || compra.invoiceUrl,
          dueDate: payment.dueDate || compra.dueDate,
          planSlug: "programa",
          description: descricao,
        });
      }
      return;
    }

    default:
      console.log(`[Programa] evento sem ação: ${body.event}`);
  }
}

/**
 * E-mail ao aluno e aviso à equipe. Nunca lança: aviso não pode atrapalhar a liberação.
 * O botão do e-mail é um link de acesso de uso único (entra sem senha): quem
 * está no navegador do Facebook, onde o Google bloqueia o login, consegue entrar.
 */
async function avisarCompraLiberada(compra: Compra, titulo: string, centavos: number, billingType: string | undefined, contaNova: boolean): Promise<void> {
  try {
    const [u] = await consulta<{ name: string | null; email: string | null; passwordHash: string | null }>(sql`SELECT "name", "email", "passwordHash" FROM "users" WHERE "id" = ${compra.userId}`);
    const { enviarEmail, enviarAvisoInterno } = await import("./_core/email");
    const L = await import("./_core/emailLayout");
    const destino = `/collections/${compra.collectionId}`;
    let url = `${L.siteUrl()}${destino}`;
    try {
      const { criarLinkDeAcesso } = await import("./linkDeAcesso");
      const { token } = await criarLinkDeAcesso(compra.userId, destino);
      url = `${L.siteUrl()}/api/auth/link?t=${encodeURIComponent(token)}`;
    } catch (e) {
      console.warn("[Programa] link de acesso não criado; vai o link direto:", e instanceof Error ? e.message : e);
    }
    let blocoSenha = L.pequeno("Este botão entra direto na sua conta e vale uma vez, por 7 dias. Não encaminhe este e-mail. Depois, entre como sempre.");
    if (contaNova && !u?.passwordHash) {
      try {
        const crypto = await import("node:crypto");
        const tokenSenha = crypto.randomUUID();
        await consulta(sql`DELETE FROM "password_reset_tokens" WHERE "userId" = ${compra.userId}`);
        await consulta(sql`INSERT INTO "password_reset_tokens" ("userId", "token", "expiresAt") VALUES (${compra.userId}, ${tokenSenha}, now() + interval '7 days')`);
        blocoSenha =
          L.pequeno("Este botão entra direto na sua conta e vale uma vez, por 7 dias. Não encaminhe este e-mail.") +
          L.p("Sua conta foi criada com este e-mail. Para entrar de outro celular ou do computador, crie sua senha:") +
          L.botao("Criar minha senha", `${L.siteUrl()}/reset-password?token=${tokenSenha}&novo=1`);
      } catch (e) {
        console.warn("[Programa] link de criar senha não gerado:", e instanceof Error ? e.message : e);
      }
    }
    if (u?.email) {
      const html = L.layoutEmail({
        departamento: "atendimento",
        preheader: `Pagamento confirmado. ${titulo} já está liberado.`,
        titulo: "Seu programa está liberado",
        corpo:
          L.p(L.saudacao(u.name)) +
          L.p(`Recebemos seu pagamento de ${L.formatarReais(centavos)}. O programa <strong>${L.escapar(titulo)}</strong> já está liberado na sua conta.`) +
          L.botao("Começar agora", url) +
          blocoSenha,
        motivo: "Você recebeu este e-mail porque comprou um programa em shadiahasan.com.",
      });
      await enviarEmail({ departamento: "atendimento", para: u.email, assunto: `Seu programa está liberado: ${titulo}`, html });
    }
    const forma = ({ PIX: "Pix", CREDIT_CARD: "Cartão", BOLETO: "Boleto" } as Record<string, string>)[String(billingType || "").toUpperCase()] || "Asaas";
    const [orig] = await consulta<{ utmSource: string | null; utmCampaign: string | null; utmContent: string | null }>(sql`SELECT "utmSource", "utmCampaign", "utmContent" FROM "programaCompras" WHERE "id" = ${compra.id}`).catch(() => []);
    const origem = [orig?.utmSource, orig?.utmCampaign, orig?.utmContent].filter(Boolean).join(" / ") || "direto (sem UTM)";
    await enviarAvisoInterno(`[Painel] Venda confirmada: ${formatarReais(centavos)}`, [
      `Programa: ${titulo}`,
      `Aluno: ${u?.name || "(sem nome)"} <${u?.email || "sem e-mail"}>${contaNova ? " (conta criada na compra)" : ""}`,
      `Forma: ${forma}`,
      `Origem: ${origem}`,
    ], { texto: "Ver compras", url: `${L.siteUrl()}/admin/comercial` });
  } catch (e) {
    console.warn("[Programa] aviso da compra não enviado:", e instanceof Error ? e.message : e);
  }
}

// ─── Meta (API de Conversões) e GA4 pelo servidor ────────────────────────────
// Mesmo desenho do teste de 1 aula (trial.ts): uma vez por cobrança, nunca
// atrapalha a venda, e sem marcar como enviado quando a Meta recusa.

export async function enviarCompraParaMeta(compraId: number, paymentId: string, titulo?: string): Promise<void> {
  try {
    const { capiConfigurado, enviarCompra } = await import("./metaCapi");
    if (!capiConfigurado()) return;
    const [l] = await consulta<any>(sql`
      SELECT pc."collectionId", pc."userId", pc."amountCents", pc."fbp", pc."fbc", pc."landingUrl", pc."clientIp",
             pc."clientUserAgent", pc."capiPurchaseSentAt", u."email" AS "userEmail",
             EXTRACT(EPOCH FROM pc."paidAt")::bigint AS "pagoEm"
        FROM "programaCompras" pc LEFT JOIN "users" u ON u."id" = pc."userId"
       WHERE pc."id" = ${compraId} LIMIT 1
    `);
    // Sem _fbp/_fbc não houve aceite de cookies de análise: nada vai para a Meta (LGPD).
    if (!l || l.capiPurchaseSentAt || (!l.fbp && !l.fbc)) return;
    const r = await enviarCompra({
      eventId: paymentId,
      eventTime: l.pagoEm ? Number(l.pagoEm) : undefined,
      value: Number(l.amountCents || 0) / 100,
      currency: "BRL",
      contentIds: [`programa:${l.collectionId}`],
      contentName: titulo || "Programa",
      email: l.userEmail,
      externalId: String(l.userId),
      atribuicao: { fbp: l.fbp, fbc: l.fbc, eventSourceUrl: l.landingUrl, clientIpAddress: l.clientIp, clientUserAgent: l.clientUserAgent },
    });
    if (r.ok) {
      await consulta(sql`UPDATE "programaCompras" SET "capiPurchaseSentAt" = now() WHERE "id" = ${compraId}`);
      console.log(`[Programa→Meta] Purchase aceito: ${paymentId}`);
    } else {
      console.warn(`[Programa→Meta] Purchase recusado (${r.status ?? "sem status"}): ${r.erro}`);
    }
  } catch (e) {
    console.warn("[Programa→Meta] falha ao enviar Purchase:", e instanceof Error ? e.message : e);
  }
}

export async function enviarCompraParaTikTok(compraId: number, paymentId: string, titulo?: string): Promise<void> {
  try {
    const d = await db.getDb();
    if (!d) return;
    const [l] = await consulta<any>(sql`
      SELECT pc."collectionId", pc."userId", pc."amountCents", pc."paidAt", u."email" AS "userEmail"
        FROM "programaCompras" pc LEFT JOIN "users" u ON u."id" = pc."userId"
       WHERE pc."id" = ${compraId} LIMIT 1
    `);
    if (!l) return;
    await enviarCompraConfirmadaTikTok(d as any, paymentId, {
      value: Number(l.amountCents || 0) / 100,
      contentId: `programa:${l.collectionId}`,
      contentName: titulo || "Programa",
      email: l.userEmail,
      externalId: String(l.userId),
      eventTime: l.paidAt ? Math.floor(new Date(l.paidAt).getTime() / 1000) : undefined,
    });
  } catch (e) {
    console.warn("[Programa→TikTok] falha ao enviar Purchase:", e instanceof Error ? e.message : e);
  }
}

export async function enviarCompraParaGA4(compraId: number, paymentId: string, titulo?: string): Promise<void> {
  try {
    const { ga4ServidorConfigurado, enviarCompraGA4 } = await import("./ga4");
    if (!ga4ServidorConfigurado()) return;
    const [l] = await consulta<any>(sql`
      SELECT "userId", "collectionId", "amountCents", "ga4ClientId", "ga4SessionId", "ga4PurchaseSentAt",
             EXTRACT(EPOCH FROM "paidAt")::bigint AS "pagoEm"
        FROM "programaCompras" WHERE "id" = ${compraId} LIMIT 1
    `);
    if (!l || l.ga4PurchaseSentAt || !l.ga4ClientId) return;
    const ok = await enviarCompraGA4({
      clientId: String(l.ga4ClientId),
      sessionId: l.ga4SessionId ? String(l.ga4SessionId) : null,
      userId: Number(l.userId) || null,
      transactionId: paymentId,
      valor: Number(l.amountCents || 0) / 100,
      itemId: `programa:${l.collectionId}`,
      itemNome: titulo || "Programa",
      pagoEm: l.pagoEm ? Number(l.pagoEm) : null,
    });
    if (ok) await consulta(sql`UPDATE "programaCompras" SET "ga4PurchaseSentAt" = now() WHERE "id" = ${compraId}`);
  } catch (e) {
    console.warn("[Programa→GA4] falha ao enviar compra:", e instanceof Error ? e.message : e);
  }
}

// ─── Conferência ativa (rede de segurança do webhook) ────────────────────────

const STATUS_PAGO = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);

/** Consulta no Asaas uma cobrança e, se paga, libera pelo mesmo caminho do webhook. */
export async function conferirCobranca(paymentId: string): Promise<"liberada" | "pendente" | "ignorada"> {
  const payment = await asaasRequest<NonNullable<AsaasWebhookBody["payment"]>>("GET", `/payments/${encodeURIComponent(paymentId)}`);
  const ref = payment?.externalReference || "";
  if (!payment || (!REF_PROGRAMA.test(ref) && !REF_PROGRAMA_CONVIDADO.test(ref))) return "ignorada";
  const status = String(payment.status || "").toUpperCase();
  if (!STATUS_PAGO.has(status)) return "pendente";
  await processarEventoPrograma({
    id: `conferencia:${paymentId}`,
    event: status === "CONFIRMED" ? "PAYMENT_CONFIRMED" : "PAYMENT_RECEIVED",
    payment: { ...payment, id: paymentId },
  });
  return "liberada";
}

export async function conferirComprasPendentes(): Promise<number> {
  if (!isAsaasConfigured() || !(await garantirSchemaComercial())) return 0;
  const pendentes = await consulta<{ asaasPaymentId: string }>(sql`
    SELECT "asaasPaymentId" FROM "programaCompras"
     WHERE "status" = 'pending' AND "origem" = 'asaas' AND "createdAt" > now() - interval '10 days'
    UNION
    SELECT "asaasPaymentId" FROM "programaConvidados"
     WHERE "status" = 'pending' AND "asaasPaymentId" IS NOT NULL AND "createdAt" > now() - interval '10 days'
  `);
  let liberadas = 0;
  for (const { asaasPaymentId } of pendentes) {
    try {
      if ((await conferirCobranca(asaasPaymentId)) === "liberada") {
        liberadas++;
        console.log(`[Programa] conferência: ${asaasPaymentId} pago sem webhook; programa liberado`);
      }
    } catch (e) {
      console.warn(`[Programa] conferência falhou para ${asaasPaymentId}:`, e instanceof Error ? e.message : e);
    }
  }
  return liberadas;
}

// ─── Compra sem conta ("pagar primeiro, conta depois") ──────────────────────
//
// Mesmo motivo do teste de 1 aula (campanha 804): exigir login antes de pagar
// derruba a venda, principalmente no navegador do Facebook/Instagram, onde o
// Google bloqueia o login. A pessoa informa nome, e-mail e CPF, paga, e a
// conta nasce quando o Asaas confirma. Regras de segurança iguais às de
// server/trialGuest.ts: limites por IP/CPF/e-mail, token só em hash, login
// automático só para a conta criada por esta compra e por 48 h.

type Convidado = {
  id: number; tokenHash: string; name: string; email: string; collectionId: number; asaasCustomerId: string | null;
  asaasPaymentId: string | null; billingType: string | null; invoiceUrl: string | null; dueDate: string | null;
  amountCents: number; status: string; userId: number | null; userCreated: number; paidAt: Date | null;
  lastCheckAt: Date | null; atribuicao: string | null;
};

export async function criarCompraConvidado(params: {
  nome: string; email: string; cpfCnpj: string; collectionId: number; metodo: MetodoPagamento; origin: string;
  atribuicao?: Atribuicao | null;
}): Promise<{ token: string; invoiceUrl: string; pix: { imagemBase64: string; copiaECola: string } | null; emailMascarado: string }> {
  const g = await import("./trialGuest");
  if (!isAsaasConfigured()) throw new ProgramaError("Pagamento indisponível no momento.", "PRECONDITION_FAILED");
  if (!(await ensureAsaasSchema()) || !(await garantirSchemaComercial())) throw new ProgramaError("Banco indisponível. Tente de novo em instantes.", "UNAVAILABLE");

  const nome = String(params.nome || "").trim().replace(/\s+/g, " ").slice(0, 120);
  const email = g.normalizarEmail(params.email);
  const documento = onlyDigits(params.cpfCnpj);
  if (nome.length < 3 || nome.split(" ").length < 2) throw new ProgramaError("Digite nome e sobrenome.", "BAD_REQUEST");
  if (!g.emailValido(email)) throw new ProgramaError("E-mail inválido. Confira e tente de novo.", "BAD_REQUEST");
  const programa = await programaAVenda(params.collectionId, params.metodo, documento);

  const cpfHash = g.hashDe(documento);
  if (!g.dentroDoLimite(params.atribuicao?.clientIp ?? null, cpfHash, email)) {
    throw new ProgramaError("Muitas tentativas seguidas. Aguarde um pouco e tente de novo.", "BAD_REQUEST");
  }
  const [{ n }] = await consulta<{ n: number }>(sql`SELECT count(*)::int AS n FROM "programaConvidados" WHERE "cpfHash" = ${cpfHash} AND "createdAt" > now() - interval '24 hours'`);
  if (Number(n) >= 4) throw new ProgramaError("Muitas tentativas com este CPF hoje. Fale com a gente pelo WhatsApp.", "BAD_REQUEST");

  // E-mail que já tem conta e já tem o programa: não cobra de novo
  const d = await db.getDb();
  if (!d) throw new ProgramaError("Banco indisponível.", "UNAVAILABLE");
  const { encontrarContaPorEmail } = await import("./emailConta");
  const conta = await encontrarContaPorEmail(d, email);
  if (conta && (await programasComprados(conta.id)).includes(programa.id)) {
    throw new ProgramaError("Este e-mail já tem este programa. Entre na sua conta para assistir.", "CONFLICT");
  }

  const token = g.gerarToken();
  const amountCents = programa.priceCents as number;
  const billingType = BILLING_TYPE[params.metodo];
  const hoje = todayInSaoPaulo();
  const dueDate = params.metodo === "boleto" ? diasDepois(hoje, 3) : hoje;
  const [conv] = await consulta<{ id: number }>(sql`
    INSERT INTO "programaConvidados" ("tokenHash", "name", "email", "cpfHash", "collectionId", "billingType", "dueDate", "amountCents", "status", "atribuicao")
    VALUES (${g.hashDe(token)}, ${nome}, ${email}, ${cpfHash}, ${programa.id}, ${billingType}, ${dueDate}, ${amountCents}, 'creating', ${JSON.stringify(params.atribuicao ?? {})})
    RETURNING "id"
  `);

  try {
    const customer = await asaasRequest<{ id: string }>("POST", "/customers", { name: nome, email, cpfCnpj: documento, externalReference: `guestprograma:${conv.id}` });
    const corpo: Record<string, unknown> = {
      customer: customer.id,
      billingType,
      value: Number((amountCents / 100).toFixed(2)),
      dueDate,
      description: `Programa ${programa.title} - Shadia Hasan`.slice(0, 500),
      externalReference: refConvidado(conv.id, programa.id),
    };
    const successUrl = `${params.origin}/compra/programa`;
    let payment: { id: string; invoiceUrl?: string };
    try {
      payment = await asaasRequest("POST", "/payments", { ...corpo, callback: { successUrl, autoRedirect: false } });
    } catch (e) {
      if (e instanceof AsaasError && e.status === 400 && /callback|successUrl|dom[ií]nio/i.test(e.message)) payment = await asaasRequest("POST", "/payments", corpo);
      else throw e;
    }
    if (!payment.invoiceUrl) throw new Error("cobrança sem link de pagamento");
    await consulta(sql`
      UPDATE "programaConvidados" SET "asaasCustomerId" = ${customer.id}, "asaasPaymentId" = ${payment.id}, "invoiceUrl" = ${payment.invoiceUrl},
             "status" = 'pending', "updatedAt" = now() WHERE "id" = ${conv.id}
    `);
    await registrarTikTokDaCompra(payment.id, params.atribuicao);
    const { atribuirCobranca } = await import("./afiliados/atribuicao");
    await atribuirCobranca(payment.id, programa.id, params.atribuicao?.afiliado, { userId: conta?.id ?? null, email, documento });
    console.log(`[Programa] compra sem conta ${conv.id}: cobrança ${payment.id} programa ${programa.id}${conta ? " (e-mail já tem conta)" : ""}`);
    return {
      token,
      invoiceUrl: payment.invoiceUrl,
      pix: params.metodo === "pix" ? await g.buscarPix(payment.id) : null,
      emailMascarado: g.mascararEmail(email),
    };
  } catch (e) {
    await consulta(sql`UPDATE "programaConvidados" SET "status" = 'failed', "updatedAt" = now() WHERE "id" = ${conv.id}`);
    console.error(`[Programa] falha ao criar cobrança da compra sem conta ${conv.id}:`, e instanceof Error ? e.message : e);
    if (e instanceof AsaasError && e.status === 400) throw new ProgramaError(`O Asaas recusou os dados: ${e.message}`, "BAD_REQUEST");
    throw new ProgramaError("Não foi possível gerar o pagamento agora. Tente de novo em instantes.", "UNAVAILABLE");
  }
}

function codigoDeIndicacao(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  for (let i = 0; i < 8; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}

/**
 * Pagamento confirmado de uma compra sem conta: acha ou cria a conta e grava a
 * compra (pendente) com a origem do visitante. A ativação segue no webhook.
 * Idempotente: webhook, conferência e tela de "aguardando" podem chegar juntos.
 */
async function materializarConvidado(convidadoId: number, paymentId: string): Promise<{ userId: number; contaNova: boolean } | null> {
  const d = await db.getDb();
  if (!d) throw new Error("db indisponível");
  const [c] = await consulta<Convidado>(sql`SELECT * FROM "programaConvidados" WHERE "id" = ${convidadoId} LIMIT 1`);
  if (!c || c.asaasPaymentId !== paymentId) {
    console.warn(`[Programa] compra sem conta ${convidadoId} não confere com a cobrança ${paymentId}`);
    return null;
  }
  let userId = c.userId;
  let contaNova = c.userCreated === 1;
  if (!userId) {
    const { encontrarContaPorEmail } = await import("./emailConta");
    const existente = await encontrarContaPorEmail(d, c.email);
    if (existente) {
      userId = existente.id;
      contaNova = false;
    } else {
      const [criado] = await consulta<{ id: number }>(sql`
        INSERT INTO "users" ("email", "name", "emailVerified", "loginMethod", "role", "plan", "referralCode")
        VALUES (${c.email}, ${c.name}, 0, 'email', 'user', 'free', ${codigoDeIndicacao()})
        ON CONFLICT DO NOTHING RETURNING "id"
      `);
      if (criado) {
        userId = Number(criado.id);
        contaNova = true;
        console.log(`[Programa] conta ${userId} criada pela compra sem conta ${c.id}`);
      } else {
        const outra = await encontrarContaPorEmail(d, c.email);
        if (!outra) throw new Error("conta não criada");
        userId = outra.id;
        const [releitura] = await consulta<{ userCreated: number }>(sql`SELECT "userCreated" FROM "programaConvidados" WHERE "id" = ${c.id}`);
        contaNova = releitura?.userCreated === 1;
      }
    }
    await consulta(sql`UPDATE "programaConvidados" SET "userId" = ${userId}, "userCreated" = ${contaNova ? 1 : 0}, "updatedAt" = now() WHERE "id" = ${c.id} AND "userId" IS NULL`);
  }
  await consulta(sql`
    INSERT INTO "programaCompras" ("userId", "collectionId", "origem", "asaasCustomerId", "asaasPaymentId", "billingType", "invoiceUrl", "dueDate", "amountCents", "status")
    VALUES (${userId}, ${c.collectionId}, 'asaas', ${c.asaasCustomerId}, ${paymentId}, ${c.billingType}, ${c.invoiceUrl}, ${c.dueDate}, ${c.amountCents}, 'pending')
    ON CONFLICT ("asaasPaymentId") DO NOTHING
  `);
  let atrib: Atribuicao | null = null;
  try { atrib = c.atribuicao ? JSON.parse(c.atribuicao) : null; } catch { atrib = null; }
  await gravarAtribuicao(paymentId, atrib);
  return { userId: userId!, contaNova };
}

export type StatusConvidado = {
  situacao: "pendente" | "paga" | "cancelada";
  collectionId: number;
  invoiceUrl: string | null;
  pix: { imagemBase64: string; copiaECola: string } | null;
  emailMascarado: string;
  entrarSozinho: { userId: number; email: string } | null;
  donoId: number | null;
  compra: { id: string; valorCentavos: number } | null;
};

const pixEmCache = new Map<string, { imagemBase64: string; copiaECola: string } | null>();

/** Tela "aguardando": se ainda pendente, pergunta ao Asaas na hora (no máximo a cada 5 s). */
export async function statusConvidado(token: string): Promise<StatusConvidado | null> {
  if (!token || token.length < 20 || !(await garantirSchemaComercial())) return null;
  const g = await import("./trialGuest");
  let [c] = await consulta<Convidado>(sql`SELECT * FROM "programaConvidados" WHERE "tokenHash" = ${g.hashDe(token)} LIMIT 1`);
  if (!c) return null;
  const podeConferir = !c.lastCheckAt || Date.now() - new Date(c.lastCheckAt).getTime() > 5000;
  if (c.status === "pending" && c.asaasPaymentId && podeConferir) {
    await consulta(sql`UPDATE "programaConvidados" SET "lastCheckAt" = now() WHERE "id" = ${c.id}`);
    try {
      await conferirCobranca(c.asaasPaymentId);
      [c] = await consulta<Convidado>(sql`SELECT * FROM "programaConvidados" WHERE "id" = ${c.id} LIMIT 1`);
    } catch (e) {
      console.warn(`[Programa] conferência imediata falhou (compra sem conta ${c.id}):`, e instanceof Error ? e.message : e);
    }
  }
  const r = g.decidirRetorno({ status: c.status, userId: c.userId, userCreated: c.userCreated, paidAt: c.paidAt ? new Date(c.paidAt) : null });
  let pix: StatusConvidado["pix"] = null;
  if (r.situacao === "pendente" && c.asaasPaymentId && c.billingType === "PIX") {
    if (!pixEmCache.has(c.asaasPaymentId)) pixEmCache.set(c.asaasPaymentId, await g.buscarPix(c.asaasPaymentId));
    pix = pixEmCache.get(c.asaasPaymentId) ?? null;
    if (pixEmCache.size > 500) pixEmCache.clear();
  }
  return {
    situacao: r.situacao,
    collectionId: c.collectionId,
    invoiceUrl: c.invoiceUrl,
    pix,
    emailMascarado: g.mascararEmail(c.email),
    entrarSozinho: r.entrarSozinho && c.userId ? { userId: c.userId, email: c.email } : null,
    donoId: r.situacao === "paga" ? c.userId : null,
    compra: r.situacao === "paga" && c.asaasPaymentId ? { id: c.asaasPaymentId, valorCentavos: c.amountCents } : null,
  };
}

const reenvios = new Map<number, number[]>();
/** Compra paga numa conta que já existia: manda o link de acesso para o e-mail da compra (3/h). */
export async function reenviarLinkConvidado(token: string): Promise<{ enviado: boolean; emailMascarado: string } | null> {
  if (!token || token.length < 20 || !(await garantirSchemaComercial())) return null;
  const g = await import("./trialGuest");
  const [c] = await consulta<Convidado>(sql`SELECT * FROM "programaConvidados" WHERE "tokenHash" = ${g.hashDe(token)} LIMIT 1`);
  if (!c || c.status !== "paid" || !c.userId) return null;
  const agora = Date.now();
  const recentes = (reenvios.get(c.id) ?? []).filter((t) => agora - t < 60 * 60 * 1000);
  if (recentes.length >= 3) throw new ProgramaError("Já enviamos o link há pouco. Confira a caixa de entrada e o spam.", "BAD_REQUEST");
  reenvios.set(c.id, [...recentes, agora]);
  const { enviarLinkDeAcesso } = await import("./trialGuestEmail");
  const enviado = await enviarLinkDeAcesso({ userId: c.userId, destino: `/collections/${c.collectionId}` });
  return { enviado, emailMascarado: g.mascararEmail(c.email) };
}

// ─── Catálogo inicial (preços e textos pedidos pelo proprietário) ────────────

/**
 * Preenche preço e textos dos Programas conhecidos (shared/catalogoSugerido.ts)
 * que ainda estão SEM preço E SEM texto de venda. Nunca sobrescreve o que o
 * admin já salvou, então pode rodar a cada subida do servidor.
 */
export async function aplicarCatalogoInicial(): Promise<number> {
  if (!(await garantirSchemaComercial())) return 0;
  const { TEXTOS_SUGERIDOS } = await import("../shared/catalogoSugerido");
  let aplicados = 0;
  for (const [idTexto, t] of Object.entries(TEXTOS_SUGERIDOS)) {
    const id = Number(idTexto);
    const [p] = await consulta<{ title: string; priceCents: number | null; salesDescription: string | null }>(sql`
      SELECT "title", "priceCents", "salesDescription" FROM "contentCollections" WHERE "id" = ${id} LIMIT 1
    `);
    if (!p || p.priceCents != null || p.salesDescription != null || !t.titulo.test(p.title)) continue;
    if (validarPrecos(t.priceCents, t.originalPriceCents)) continue;
    const r = await consulta(sql`
      UPDATE "contentCollections" SET "priceCents" = ${t.priceCents}, "originalPriceCents" = ${t.originalPriceCents},
             "headline" = ${t.headline}, "salesDescription" = ${t.salesDescription}, "forWhom" = ${t.forWhom},
             "learnings" = ${t.learnings}, "ctaText" = ${t.ctaText}, "updatedAt" = now()
       WHERE "id" = ${id} AND "priceCents" IS NULL AND "salesDescription" IS NULL RETURNING "id"
    `);
    if (r.length) {
      aplicados++;
      console.log(`[Programa] catálogo inicial aplicado: ${p.title} (${formatarReais(t.originalPriceCents)} por ${formatarReais(t.priceCents)})`);
    }
  }
  return aplicados;
}

// ─── Lembretes de pagamento pendente ─────────────────────────────────────────

/**
 * Pix/boleto gerado e não pago: dois lembretes por e-mail (1 h e 7 h depois),
 * enquanto a cobrança vale. Cada envio é "reservado" no banco antes (UPDATE
 * condicional), então não sai duplicado; se o e-mail falhar, a reserva volta.
 */
export async function enviarLembretesProgramas(): Promise<number> {
  if (!(await garantirSchemaComercial())) return 0;
  const { sendPaymentReminderEmail } = await import("./_core/email");
  const hoje = todayInSaoPaulo();
  let enviados = 0;
  const pendentes = await consulta<{ tabela: string; id: number; n: number; email: string | null; nome: string | null; invoiceUrl: string; billingType: string | null; dueDate: string; titulo: string | null }>(sql`
    SELECT 'convidado' AS "tabela", c."id", c."remindersSent" AS "n", c."email", c."name" AS "nome", c."invoiceUrl", c."billingType", c."dueDate", p."title" AS "titulo"
      FROM "programaConvidados" c LEFT JOIN "contentCollections" p ON p."id" = c."collectionId"
     WHERE c."status" = 'pending' AND c."invoiceUrl" IS NOT NULL AND c."dueDate" >= ${hoje} AND c."remindersSent" < 2
       AND c."createdAt" < now() - (CASE WHEN c."remindersSent" = 0 THEN interval '1 hour' ELSE interval '7 hours' END)
    UNION ALL
    SELECT 'compra', pc."id", pc."remindersSent", u."email", u."name", pc."invoiceUrl", pc."billingType", pc."dueDate", p."title"
      FROM "programaCompras" pc JOIN "users" u ON u."id" = pc."userId" LEFT JOIN "contentCollections" p ON p."id" = pc."collectionId"
     WHERE pc."status" = 'pending' AND pc."origem" = 'asaas' AND pc."invoiceUrl" IS NOT NULL AND pc."dueDate" >= ${hoje} AND pc."remindersSent" < 2
       AND NOT EXISTS (SELECT 1 FROM "programaConvidados" c2 WHERE c2."asaasPaymentId" = pc."asaasPaymentId")
       AND pc."createdAt" < now() - (CASE WHEN pc."remindersSent" = 0 THEN interval '1 hour' ELSE interval '7 hours' END)
  `);
  for (const l of pendentes) {
    if (!l.email) continue;
    const reservar = l.tabela === "convidado"
      ? sql`UPDATE "programaConvidados" SET "remindersSent" = ${l.n + 1} WHERE "id" = ${l.id} AND "remindersSent" = ${l.n} AND "status" = 'pending' RETURNING "id"`
      : sql`UPDATE "programaCompras" SET "remindersSent" = ${l.n + 1} WHERE "id" = ${l.id} AND "remindersSent" = ${l.n} AND "status" = 'pending' RETURNING "id"`;
    if ((await consulta(reservar)).length === 0) continue;
    const boleto = l.billingType === "BOLETO";
    const r = await sendPaymentReminderEmail(l.email, l.nome ?? "", {
      invoiceUrl: l.invoiceUrl,
      what: `o programa ${l.titulo ?? ""}`.trim(),
      note: boleto
        ? "O boleto vale até a data de vencimento. Se você já pagou, ignore este lembrete: a compensação pode levar até 3 dias úteis."
        : "O link de pagamento vale até o fim de hoje. Se você já pagou, ignore este lembrete.",
    });
    if (r.success) {
      enviados++;
    } else {
      const devolver = l.tabela === "convidado"
        ? sql`UPDATE "programaConvidados" SET "remindersSent" = ${l.n} WHERE "id" = ${l.id} AND "remindersSent" = ${l.n + 1}`
        : sql`UPDATE "programaCompras" SET "remindersSent" = ${l.n} WHERE "id" = ${l.id} AND "remindersSent" = ${l.n + 1}`;
      await consulta(devolver);
    }
  }
  if (enviados) console.log(`[Programa] ${enviados} lembrete(s) de pagamento enviado(s)`);
  return enviados;
}

/** Admin: manda de novo o e-mail com link de acesso de uma compra liberada. */
export async function reenviarAcessoCompra(compraId: number): Promise<{ email: string }> {
  if (!(await garantirSchemaComercial())) throw new ProgramaError("Banco indisponível.", "UNAVAILABLE");
  const [c] = await consulta<{ userId: number; collectionId: number; status: string; email: string | null }>(sql`
    SELECT pc."userId", pc."collectionId", pc."status", u."email" FROM "programaCompras" pc JOIN "users" u ON u."id" = pc."userId" WHERE pc."id" = ${compraId}
  `);
  if (!c) throw new ProgramaError("Compra não encontrada.", "NOT_FOUND");
  if (c.status !== "active") throw new ProgramaError("Só dá para reenviar o acesso de uma compra liberada.", "CONFLICT");
  if (!c.email) throw new ProgramaError("O aluno não tem e-mail cadastrado.", "PRECONDITION_FAILED");
  const { enviarLinkDeAcesso } = await import("./trialGuestEmail");
  const ok = await enviarLinkDeAcesso({ userId: c.userId, destino: `/collections/${c.collectionId}` });
  if (!ok) throw new ProgramaError("O e-mail não pôde ser enviado agora. Tente de novo em instantes.", "UNAVAILABLE");
  return { email: c.email };
}

// ─── Diário online: respostas na conta ───────────────────────────────────────

export const LIMITE_DIARIO_BYTES = 400_000;

export async function lerDiario(userId: number): Promise<unknown | null> {
  if (!(await garantirSchemaComercial())) return null;
  const [r] = await consulta<{ dados: string }>(sql`SELECT "dados" FROM "diarioRespostas" WHERE "userId" = ${userId} LIMIT 1`);
  if (!r) return null;
  try { return JSON.parse(r.dados); } catch { return null; }
}

/** Grava o diário inteiro do aluno. Só aceita objeto JSON e até ~400 KB. */
export async function salvarDiario(userId: number, dados: unknown): Promise<void> {
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) throw new ProgramaError("Formato inválido.", "BAD_REQUEST");
  const texto = JSON.stringify(dados);
  if (Buffer.byteLength(texto, "utf8") > LIMITE_DIARIO_BYTES) throw new ProgramaError("O diário ficou grande demais para salvar. Fale com a gente.", "BAD_REQUEST");
  if (!(await garantirSchemaComercial())) throw new ProgramaError("Banco indisponível.", "UNAVAILABLE");
  await consulta(sql`
    INSERT INTO "diarioRespostas" ("userId", "dados", "updatedAt") VALUES (${userId}, ${texto}, now())
    ON CONFLICT ("userId") DO UPDATE SET "dados" = EXCLUDED."dados", "updatedAt" = now()
  `);
}

// ─── Diário online: carta para a versão futura ───────────────────────────────

function seisMesesDepois(hojeIso: string): string {
  const d = new Date(`${hojeIso}T12:00:00-03:00`);
  d.setUTCMonth(d.getUTCMonth() + 6);
  return d.toISOString().slice(0, 10);
}

/** Agenda (ou reagenda) a carta do aluno para daqui a 6 meses. Uma por aluno. */
export async function agendarCarta(userId: number, texto: string): Promise<{ enviarEm: string }> {
  const limpo = String(texto ?? "").trim().slice(0, 20_000);
  if (limpo.length < 20) throw new ProgramaError("Escreva um pouco mais antes de agendar.", "BAD_REQUEST");
  if (!(await garantirSchemaComercial())) throw new ProgramaError("Banco indisponível.", "UNAVAILABLE");
  const enviarEm = seisMesesDepois(todayInSaoPaulo());
  await consulta(sql`
    INSERT INTO "diarioCartas" ("userId", "texto", "enviarEm") VALUES (${userId}, ${limpo}, ${enviarEm})
    ON CONFLICT ("userId") DO UPDATE SET "texto" = EXCLUDED."texto", "enviarEm" = EXCLUDED."enviarEm", "enviadaEm" = NULL, "updatedAt" = now()
  `);
  return { enviarEm };
}

export async function cartaAgendada(userId: number): Promise<{ enviarEm: string | null }> {
  if (!(await garantirSchemaComercial())) return { enviarEm: null };
  const [c] = await consulta<{ enviarEm: string }>(sql`SELECT "enviarEm" FROM "diarioCartas" WHERE "userId" = ${userId} AND "enviadaEm" IS NULL LIMIT 1`);
  return { enviarEm: c?.enviarEm ?? null };
}

/** Rotina: manda as cartas do dia e apaga o texto depois do envio. */
export async function enviarCartasDoDia(): Promise<number> {
  if (!(await garantirSchemaComercial())) return 0;
  const hoje = todayInSaoPaulo();
  const devidas = await consulta<{ id: number; texto: string; email: string | null; name: string | null; createdAt: string }>(sql`
    SELECT c."id", c."texto", u."email", u."name", c."createdAt" FROM "diarioCartas" c JOIN "users" u ON u."id" = c."userId"
     WHERE c."enviadaEm" IS NULL AND c."texto" IS NOT NULL AND c."enviarEm" <= ${hoje} LIMIT 50
  `);
  let enviadas = 0;
  for (const c of devidas) {
    if (!c.email) continue;
    // Reserva antes de enviar (não duplica com duas instâncias); se falhar, devolve
    const r = await consulta(sql`UPDATE "diarioCartas" SET "enviadaEm" = now() WHERE "id" = ${c.id} AND "enviadaEm" IS NULL RETURNING "id"`);
    if (!r.length) continue;
    try {
      const { enviarEmail } = await import("./_core/email");
      const L = await import("./_core/emailLayout");
      const escrita = new Date(c.createdAt).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Sao_Paulo" });
      const corpoCarta = L.escapar(c.texto).replace(/\r?\n/g, "<br>");
      const html = L.layoutEmail({
        departamento: "atendimento",
        preheader: "Uma carta que você escreveu para você mesma há seis meses.",
        titulo: "Uma carta sua chegou",
        corpo:
          L.p(L.saudacao(c.name)) +
          L.p(`Em ${escrita}, no Diário da Transformação, você escreveu esta carta para ler hoje:`) +
          `<div style="border-left:3px solid #c9a7e0;padding:12px 16px;margin:16px 0;font-family:Georgia,serif;font-size:16px;line-height:1.6;color:#2b2b2b">${corpoCarta}</div>` +
          L.p("Vale reler com calma e perceber o que mudou desde então. Se quiser, volte ao diário e escreva o que leva com você agora.") +
          L.botao("Abrir meu diário", `${L.siteUrl()}/presentes/diario`),
        motivo: "Você recebeu este e-mail porque agendou esta carta no Diário da Transformação.",
      });
      const ok = await enviarEmail({ departamento: "atendimento", para: c.email, assunto: "Sua carta de seis meses atrás", html });
      if (!ok.success) throw new Error(ok.error || "envio recusado");
      await consulta(sql`UPDATE "diarioCartas" SET "texto" = NULL, "updatedAt" = now() WHERE "id" = ${c.id}`);
      enviadas++;
    } catch (e) {
      await consulta(sql`UPDATE "diarioCartas" SET "enviadaEm" = NULL WHERE "id" = ${c.id}`);
      console.warn(`[Diário] carta ${c.id} não enviada:`, e instanceof Error ? e.message : e);
    }
  }
  if (enviadas) console.log(`[Diário] ${enviadas} carta(s) enviada(s)`);
  return enviadas;
}

// ─── Admin ───────────────────────────────────────────────────────────────────

export type CompraAdmin = {
  id: number; userId: number; nome: string | null; email: string | null; collectionId: number; programa: string | null;
  origem: string; status: string; amountCents: number; billingType: string | null; asaasPaymentId: string;
  invoiceUrl: string | null; dueDate: string | null; paidAt: string | null; createdAt: string; revokedReason: string | null;
};

export async function listarComprasAdmin(filtro: { collectionId?: number; status?: string; busca?: string }): Promise<CompraAdmin[]> {
  if (!(await garantirSchemaComercial())) return [];
  const busca = filtro.busca?.trim() ? `%${filtro.busca.trim()}%` : null;
  return consulta<CompraAdmin>(sql`
    SELECT pc."id", pc."userId", u."name" AS "nome", u."email", pc."collectionId", c."title" AS "programa",
           pc."origem", pc."status", pc."amountCents", pc."billingType", pc."asaasPaymentId", pc."invoiceUrl",
           pc."dueDate", pc."paidAt", pc."createdAt", pc."revokedReason"
      FROM "programaCompras" pc
      LEFT JOIN "users" u ON u."id" = pc."userId"
      LEFT JOIN "contentCollections" c ON c."id" = pc."collectionId"
     WHERE (${filtro.collectionId ?? null}::int IS NULL OR pc."collectionId" = ${filtro.collectionId ?? null}::int)
       AND (${filtro.status ?? null}::text IS NULL OR pc."status" = ${filtro.status ?? null}::text)
       AND (${busca}::text IS NULL OR u."email" ILIKE ${busca}::text OR u."name" ILIKE ${busca}::text)
     ORDER BY pc."createdAt" DESC
     LIMIT 300
  `);
}

export async function resumoPorPrograma(): Promise<Array<{ collectionId: number; programa: string; vendas: number; receitaCents: number; pendentes: number; estornos: number }>> {
  if (!(await garantirSchemaComercial())) return [];
  const rows = await consulta<any>(sql`
    SELECT c."id" AS "collectionId", c."title" AS "programa",
           COUNT(*) FILTER (WHERE pc."status" = 'active' AND pc."origem" = 'asaas') AS "vendas",
           COALESCE(SUM(pc."amountCents") FILTER (WHERE pc."status" = 'active' AND pc."origem" = 'asaas'), 0) AS "receitaCents",
           COUNT(*) FILTER (WHERE pc."status" = 'pending') AS "pendentes",
           COUNT(*) FILTER (WHERE pc."status" = 'refunded') AS "estornos"
      FROM "contentCollections" c LEFT JOIN "programaCompras" pc ON pc."collectionId" = c."id"
     GROUP BY c."id", c."title", c."order" ORDER BY c."order"
  `);
  return rows.map((r) => ({ ...r, vendas: Number(r.vendas), receitaCents: Number(r.receitaCents), pendentes: Number(r.pendentes), estornos: Number(r.estornos) }));
}

/** Liberação manual (cortesia, compra fora do site). Fica marcada como "manual", sem valor. */
export async function liberarManual(email: string, collectionId: number, adminId: number): Promise<void> {
  if (!(await garantirSchemaComercial())) throw new ProgramaError("Banco indisponível.", "UNAVAILABLE");
  const programa = await lerPrograma(collectionId);
  if (!programa) throw new ProgramaError("Programa não encontrado.", "NOT_FOUND");
  const d = await db.getDb();
  if (!d) throw new ProgramaError("Banco indisponível.", "UNAVAILABLE");
  // Mesma regra do login e da compra sem conta: sem diferença de maiúscula e, no Gmail, de pontos/"+"
  const { encontrarContaPorEmail } = await import("./emailConta");
  const u = await encontrarContaPorEmail(d, email.trim().toLowerCase());
  if (!u) throw new ProgramaError("Nenhuma conta com este e-mail. A pessoa precisa se cadastrar primeiro.", "NOT_FOUND");
  const userId = Number(u.id);
  if ((await programasComprados(userId)).includes(collectionId)) throw new ProgramaError("O aluno já tem este programa.", "CONFLICT");
  await consulta(sql`
    INSERT INTO "programaCompras" ("userId", "collectionId", "origem", "asaasPaymentId", "amountCents", "status", "paidAt", "grantedBy")
    VALUES (${userId}, ${collectionId}, 'manual', ${`manual:${userId}:${collectionId}:${Date.now()}`}, 0, 'active', now(), ${adminId})
  `);
}

/** Revogação manual. Não estorna nada no Asaas: estorno é feito no painel do Asaas. */
export async function revogarCompra(compraId: number, motivo: string, adminId: number): Promise<void> {
  if (!(await garantirSchemaComercial())) throw new ProgramaError("Banco indisponível.", "UNAVAILABLE");
  const r = await consulta(sql`
    UPDATE "programaCompras" SET "status" = 'revoked', "revokedAt" = now(),
           "revokedReason" = ${`${motivo.trim().slice(0, 300)} (admin ${adminId})`}, "updatedAt" = now()
     WHERE "id" = ${compraId} AND "status" = 'active' RETURNING "id", "asaasPaymentId"
  `);
  if (r.length === 0) throw new ProgramaError("Só dá para revogar uma compra ativa.", "CONFLICT");
  const { sincronizarSemFalhar } = await import("./afiliados/comissoes");
  await sincronizarSemFalhar(String(r[0].asaasPaymentId));
}


// ─── Termos de Uso: aviso de versão nova para quem já comprou ───────────────

export type SituacaoTermosAluno = { versaoAtual: string; aceita: boolean; precisaAceitar: boolean };

/** Só precisa aceitar quem já tem compra de programa (ativa ou encerrada) e ainda não aceitou a versão atual. */
export async function situacaoTermosAluno(userId: number): Promise<SituacaoTermosAluno> {
  const versaoAtual = VERSAO_TERMOS_ALUNO;
  if (!(await garantirSchemaComercial())) return { versaoAtual, aceita: false, precisaAceitar: false };
  const [a] = await consulta(sql`SELECT 1 FROM "termosAlunoAceites" WHERE "userId" = ${userId} AND "versao" = ${versaoAtual} LIMIT 1`);
  if (a) return { versaoAtual, aceita: true, precisaAceitar: false };
  const [c] = await consulta(sql`SELECT 1 FROM "programaCompras" WHERE "userId" = ${userId} AND "status" = 'active' LIMIT 1`);
  return { versaoAtual, aceita: false, precisaAceitar: !!c };
}

export async function aceitarTermosAluno(userId: number): Promise<void> {
  if (!(await garantirSchemaComercial())) throw new ProgramaError("Banco indisponível.", "UNAVAILABLE");
  await consulta(sql`INSERT INTO "termosAlunoAceites" ("userId", "versao") VALUES (${userId}, ${VERSAO_TERMOS_ALUNO}) ON CONFLICT DO NOTHING`);
}
