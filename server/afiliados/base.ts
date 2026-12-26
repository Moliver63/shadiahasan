/**
 * afiliados/base.ts — tabelas (criadas sob demanda, como no resto do projeto),
 * segredo, criptografia, configuração e auditoria do programa de afiliados.
 *
 * Regra do módulo: erro aqui nunca impede uma compra nem a liberação de um curso.
 */
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from "node:crypto";
import { sql, type SQL } from "drizzle-orm";
import * as db from "../db";
import { garantirSchemaComercial } from "../programaVenda";
import { lerConfigGravada, validarConfig, type ConfigAfiliados } from "../../shared/afiliados";

export class AfiliadoError extends Error {
  constructor(message: string, public code: "BAD_REQUEST" | "CONFLICT" | "PRECONDITION_FAILED" | "FORBIDDEN" | "NOT_FOUND" = "BAD_REQUEST") {
    super(message);
    this.name = "AfiliadoError";
  }
}

// ─── Banco ───────────────────────────────────────────────────────────────────

export type Executor = { execute: (q: SQL) => Promise<unknown> };

export async function banco(): Promise<any> {
  const d = await db.getDb();
  if (!d) throw new Error("db indisponível");
  return d;
}

export async function linhas<T = Record<string, any>>(q: SQL, ex?: Executor): Promise<T[]> {
  const r = (await (ex ?? (await banco())).execute(q)) as { rows?: T[] };
  return r.rows ?? [];
}

export async function transacao<T>(fn: (tx: Executor) => Promise<T>): Promise<T> {
  const d = await banco();
  return d.transaction(fn);
}

const TABELAS: SQL[] = [
  sql`CREATE TABLE IF NOT EXISTS "afiliados" (
    "id" serial PRIMARY KEY,
    "userId" integer NOT NULL UNIQUE,
    "codigo" varchar(12) NOT NULL UNIQUE,
    "status" varchar(12) NOT NULL DEFAULT 'pendente',
    "motivoStatus" text,
    "nome" varchar(120) NOT NULL,
    "email" varchar(320) NOT NULL,
    "whatsapp" varchar(20) NOT NULL,
    "documentoCifrado" text NOT NULL,
    "documentoHash" varchar(64) NOT NULL UNIQUE,
    "documentoFinal" varchar(4) NOT NULL,
    "redes" text,
    "termosVersao" varchar(16) NOT NULL,
    "termosAceitosEm" timestamp NOT NULL DEFAULT now(),
    "percentualProprio" integer,
    "ipHash" varchar(64),
    "criadoEm" timestamp NOT NULL DEFAULT now(),
    "aprovadoEm" timestamp
  )`,
  // Origem do cadastro (utm do anúncio que trouxe a pessoa), para ler custo por cadastro aprovado
  sql`ALTER TABLE "afiliados" ADD COLUMN IF NOT EXISTS "origem" varchar(191)`,
  // Última mudança de regras que o afiliado já viu no painel (id do siteSettingsHistory). Vazio = ainda não marcada.
  sql`ALTER TABLE "afiliados" ADD COLUMN IF NOT EXISTS "regrasVistasId" integer`,
  sql`CREATE TABLE IF NOT EXISTS "afiliadoDadosPagamento" (
    "afiliadoId" integer PRIMARY KEY,
    "tipoChave" varchar(12) NOT NULL,
    "chaveCifrada" text NOT NULL,
    "chaveFinal" varchar(8) NOT NULL,
    "titular" varchar(120) NOT NULL,
    "atualizadoEm" timestamp NOT NULL DEFAULT now()
  )`,
  // Titularidade da chave: confereDocumento = a chave é o CPF/CNPJ do cadastro (o sistema comparou ao salvar);
  // titularConfirmado* = a equipe confirmou o titular de uma chave de outro tipo. Trocar a chave zera a confirmação.
  sql`ALTER TABLE "afiliadoDadosPagamento" ADD COLUMN IF NOT EXISTS "confereDocumento" integer NOT NULL DEFAULT 0`,
  sql`ALTER TABLE "afiliadoDadosPagamento" ADD COLUMN IF NOT EXISTS "titularConfirmadoEm" timestamp`,
  sql`ALTER TABLE "afiliadoDadosPagamento" ADD COLUMN IF NOT EXISTS "titularConfirmadoPor" integer`,
  // Chaves CPF/CNPJ já passavam pela comparação com o cadastro ao serem salvas
  sql`UPDATE "afiliadoDadosPagamento" SET "confereDocumento" = 1 WHERE "tipoChave" IN ('cpf', 'cnpj') AND "confereDocumento" = 0`,
  sql`CREATE TABLE IF NOT EXISTS "afiliadoCliques" (
    "id" serial PRIMARY KEY,
    "afiliadoId" integer NOT NULL,
    "collectionId" integer,
    "visitante" varchar(64) NOT NULL,
    "utmSource" varchar(128),
    "utmMedium" varchar(128),
    "utmCampaign" varchar(191),
    "utmContent" varchar(191),
    "suspeito" varchar(32),
    "criadoEm" timestamp NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS "afiliadoCliques_af_idx" ON "afiliadoCliques" ("afiliadoId", "criadoEm")`,
  sql`CREATE TABLE IF NOT EXISTS "afiliadoAtribuicoes" (
    "id" serial PRIMARY KEY,
    "asaasPaymentId" varchar(64) NOT NULL UNIQUE,
    "afiliadoId" integer NOT NULL,
    "cliqueId" integer,
    "collectionId" integer NOT NULL,
    "percentual" integer NOT NULL,
    "diasLiberacao" integer NOT NULL,
    "clicadoEm" timestamp NOT NULL,
    "bloqueio" varchar(24),
    "confirmadoEm" timestamp,
    "recebidoEm" timestamp,
    "valorPagoCents" integer,
    "estornadoCents" integer NOT NULL DEFAULT 0,
    "estornoIncerto" integer NOT NULL DEFAULT 0,
    "desfeita" varchar(48),
    "emDisputa" integer NOT NULL DEFAULT 0,
    "conferidoEm" timestamp,
    "tentadoEm" timestamp,
    "versao" integer NOT NULL DEFAULT 0,
    "criadoEm" timestamp NOT NULL DEFAULT now()
  )`,
  sql`CREATE TABLE IF NOT EXISTS "afiliadoComissoes" (
    "id" serial PRIMARY KEY,
    "asaasPaymentId" varchar(64) NOT NULL UNIQUE,
    "afiliadoId" integer NOT NULL,
    "collectionId" integer NOT NULL,
    "baseCents" integer NOT NULL,
    "percentual" integer NOT NULL,
    "valorCents" integer NOT NULL,
    "status" varchar(12) NOT NULL DEFAULT 'pendente',
    "motivo" varchar(48),
    "liberaEm" timestamp NOT NULL,
    "saqueId" integer,
    "pagaEm" timestamp,
    "criadoEm" timestamp NOT NULL DEFAULT now(),
    "atualizadoEm" timestamp NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS "afiliadoComissoes_af_idx" ON "afiliadoComissoes" ("afiliadoId", "status")`,
  // Extrato: só recebe linhas novas. O saldo é a soma.
  sql`CREATE TABLE IF NOT EXISTS "afiliadoExtrato" (
    "id" serial PRIMARY KEY,
    "afiliadoId" integer NOT NULL,
    "tipo" varchar(12) NOT NULL,
    "valorCents" integer NOT NULL,
    "comissaoId" integer,
    "saqueId" integer,
    "nota" varchar(120),
    "criadoEm" timestamp NOT NULL DEFAULT now()
  )`,
  sql`CREATE INDEX IF NOT EXISTS "afiliadoExtrato_af_idx" ON "afiliadoExtrato" ("afiliadoId")`,
  sql`CREATE TABLE IF NOT EXISTS "afiliadoSaques" (
    "id" serial PRIMARY KEY,
    "afiliadoId" integer NOT NULL,
    "valorCents" integer NOT NULL,
    "status" varchar(12) NOT NULL DEFAULT 'solicitado',
    "pedidoEm" timestamp NOT NULL DEFAULT now(),
    "aprovadoPor" integer,
    "aprovadoEm" timestamp,
    "pagoPor" integer,
    "pagoEm" timestamp,
    "comprovante" varchar(140),
    "motivo" text
  )`,
  // Um pedido em aberto por afiliado
  sql`CREATE UNIQUE INDEX IF NOT EXISTS "afiliadoSaques_aberto_idx" ON "afiliadoSaques" ("afiliadoId") WHERE "status" IN ('solicitado', 'aprovado')`,
  // O mesmo comprovante Pix não paga dois saques
  sql`CREATE UNIQUE INDEX IF NOT EXISTS "afiliadoSaques_comprovante_idx" ON "afiliadoSaques" ("comprovante") WHERE "comprovante" IS NOT NULL`,
  sql`CREATE TABLE IF NOT EXISTS "afiliadoMateriais" (
    "id" serial PRIMARY KEY,
    "collectionId" integer,
    "tipo" varchar(12) NOT NULL,
    "titulo" varchar(160) NOT NULL,
    "texto" text,
    "url" text,
    "ativo" integer NOT NULL DEFAULT 1,
    "criadoEm" timestamp NOT NULL DEFAULT now(),
    "atualizadoEm" timestamp NOT NULL DEFAULT now()
  )`,
  sql`CREATE TABLE IF NOT EXISTS "afiliadoAuditoria" (
    "id" serial PRIMARY KEY,
    "quemUserId" integer,
    "acao" varchar(48) NOT NULL,
    "alvoTipo" varchar(24) NOT NULL,
    "alvoId" integer,
    "antes" text,
    "depois" text,
    "em" timestamp NOT NULL DEFAULT now()
  )`,
  // Um envio de documentos. Datas e apontamentos cifrados; apagados no fim do prazo.
  sql`CREATE TABLE IF NOT EXISTS "afiliadoVerificacoes" (
    "id" serial PRIMARY KEY,
    "afiliadoId" integer NOT NULL,
    "tipoIdentidade" varchar(4) NOT NULL,
    "nascimentoCifrado" text,
    "consentimentoVersao" varchar(16) NOT NULL,
    "situacao" varchar(24) NOT NULL DEFAULT 'aguardando',
    "achadosCifrado" text,
    "modelo" varchar(64),
    "tentativas" integer NOT NULL DEFAULT 0,
    "tentadoEm" timestamp,
    "analisadoEm" timestamp,
    "decisao" varchar(12),
    "motivoDecisao" text,
    "decididoPor" integer,
    "decididoEm" timestamp,
    "apagadoEm" timestamp,
    "enviadoEm" timestamp NOT NULL DEFAULT now()
  )`,
  sql`CREATE UNIQUE INDEX IF NOT EXISTS "afiliadoVerificacoes_aberta_idx" ON "afiliadoVerificacoes" ("afiliadoId") WHERE "decisao" IS NULL AND "apagadoEm" IS NULL`,
  sql`CREATE TABLE IF NOT EXISTS "afiliadoDocumentos" (
    "id" serial PRIMARY KEY,
    "verificacaoId" integer NOT NULL,
    "slot" varchar(24) NOT NULL,
    "mime" varchar(32) NOT NULL,
    "tamanho" integer NOT NULL,
    "conteudo" bytea
  )`,
  sql`CREATE INDEX IF NOT EXISTS "afiliadoDocumentos_ver_idx" ON "afiliadoDocumentos" ("verificacaoId")`,
  // Campanha de 12 meses: quando a venda ficou válida (liberada) pela primeira vez. Desempate do ranking.
  sql`ALTER TABLE "afiliadoComissoes" ADD COLUMN IF NOT EXISTS "validaEm" timestamp`,
  sql`CREATE INDEX IF NOT EXISTS "afiliadoComissoes_valida_idx" ON "afiliadoComissoes" ("afiliadoId", "criadoEm") WHERE "status" IN ('disponivel', 'paga')`,
  // Um prêmio por afiliado: o índice único é a trava contra resgate duplicado, mesmo com dois cliques ao mesmo tempo.
  sql`CREATE TABLE IF NOT EXISTS "afiliadoCampanhaEscolhas" (
    "id" serial PRIMARY KEY,
    "afiliadoId" integer NOT NULL UNIQUE,
    "tipo" varchar(8) NOT NULL,
    "metaNaEscolha" integer NOT NULL,
    "vendasNaEscolha" integer NOT NULL,
    "regrasVersao" varchar(32) NOT NULL,
    "status" varchar(12) NOT NULL DEFAULT 'escolhido',
    "nota" varchar(300),
    "escolhidoEm" timestamp NOT NULL DEFAULT now(),
    "atualizadoEm" timestamp NOT NULL DEFAULT now(),
    "entregueEm" timestamp
  )`,
];

let pronto: Promise<boolean> | null = null;

export function garantirSchemaAfiliados(): Promise<boolean> {
  if (!pronto) {
    pronto = (async () => {
      try {
        if (!(await garantirSchemaComercial())) throw new Error("schema comercial indisponível");
        const d = await banco();
        for (const t of TABELAS) await d.execute(t);
        return true;
      } catch (e) {
        console.error("[Afiliados] schema init failed:", e instanceof Error ? e.message : e);
        pronto = null;
        return false;
      }
    })();
  }
  return pronto;
}

export async function exigirSchema(): Promise<void> {
  if (!(await garantirSchemaAfiliados())) throw new AfiliadoError("Banco indisponível. Tente de novo em instantes.", "PRECONDITION_FAILED");
}

// ─── Segredo e criptografia ──────────────────────────────────────────────────
// Chave própria (AFILIADOS_SEGREDO): trocar os segredos de sessão não pode
// tornar documentos e chaves Pix ilegíveis.

export function segredoConfigurado(): boolean {
  return (process.env.AFILIADOS_SEGREDO || "").length >= 32;
}

function chave(uso: "cifra" | "hash" | "referencia"): Buffer {
  if (!segredoConfigurado()) throw new AfiliadoError("Programa de afiliados sem chave de segurança configurada.", "PRECONDITION_FAILED");
  return Buffer.from(hkdfSync("sha256", process.env.AFILIADOS_SEGREDO as string, "shadia-afiliados", uso, 32));
}

export function hashSeguro(valor: string): string {
  return createHmac("sha256", chave("hash")).update(valor).digest("hex");
}

export function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave("cifra"), iv);
  const corpo = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), corpo.toString("base64url")].join(".");
}

export function decifrar(pacote: string): string {
  const [v, iv, tag, corpo] = pacote.split(".");
  if (v !== "v1" || !iv || !tag || !corpo) throw new Error("formato cifrado desconhecido");
  const d = createDecipheriv("aes-256-gcm", chave("cifra"), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(corpo, "base64url")), d.final()]).toString("utf8");
}

/** Arquivos: mesmo AES-256-GCM, em binário (versão, iv, tag, conteúdo). */
export function cifrarArquivo(dados: Buffer): Buffer {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave("cifra"), iv);
  const corpo = Buffer.concat([c.update(dados), c.final()]);
  return Buffer.concat([Buffer.from([1]), iv, c.getAuthTag(), corpo]);
}

export function decifrarArquivo(pacote: Buffer): Buffer {
  if (pacote.length < 29 || pacote[0] !== 1) throw new Error("formato cifrado desconhecido");
  const d = createDecipheriv("aes-256-gcm", chave("cifra"), pacote.subarray(1, 13));
  d.setAuthTag(pacote.subarray(13, 29));
  return Buffer.concat([d.update(pacote.subarray(29)), d.final()]);
}

/** Referência assinada pelo servidor: mudar código, clique ou data no navegador a invalida. */
export type Referencia = { codigo: string; cliqueId: number | null; em: number };

export function assinarReferencia(r: Referencia): string {
  const corpo = Buffer.from(JSON.stringify([r.codigo, r.cliqueId, r.em])).toString("base64url");
  // Separador sem ponto: URL com ponto é tratada como arquivo pelo servidor de desenvolvimento
  return `${corpo}~${createHmac("sha256", chave("referencia")).update(corpo).digest("base64url")}`;
}

export function lerReferencia(token: string | null | undefined): Referencia | null {
  if (!token || token.length > 400 || !segredoConfigurado()) return null;
  const [corpo, assinatura] = token.split("~");
  if (!corpo || !assinatura) return null;
  const esperada = createHmac("sha256", chave("referencia")).update(corpo).digest();
  const recebida = Buffer.from(assinatura, "base64url");
  if (recebida.length !== esperada.length || !timingSafeEqual(recebida, esperada)) return null;
  try {
    const [codigo, cliqueId, em] = JSON.parse(Buffer.from(corpo, "base64url").toString("utf8"));
    if (typeof codigo !== "string" || typeof em !== "number") return null;
    return { codigo, cliqueId: typeof cliqueId === "number" ? cliqueId : null, em };
  } catch {
    return null;
  }
}

// ─── Configuração (siteSettings, com histórico) ──────────────────────────────

const CHAVE_CONFIG = "afiliadosConfig";

export async function lerConfig(): Promise<ConfigAfiliados> {
  if (!(await garantirSchemaAfiliados())) return lerConfigGravada(null);
  const [r] = await linhas<{ value: string }>(sql`SELECT "value" FROM "siteSettings" WHERE "key" = ${CHAVE_CONFIG}`);
  return lerConfigGravada(r?.value);
}

/** Ligado de verdade: chave ligada no painel E segredo no servidor. */
export async function programaLigado(): Promise<boolean> {
  try {
    return segredoConfigurado() && (await lerConfig()).ativo;
  } catch {
    return false;
  }
}

export async function gravarConfig(nova: ConfigAfiliados, adminId: number): Promise<ConfigAfiliados> {
  const erro = validarConfig(nova);
  if (erro) throw new AfiliadoError(erro);
  if (nova.ativo && !segredoConfigurado()) throw new AfiliadoError("Configure AFILIADOS_SEGREDO (32 caracteres ou mais) no servidor antes de ligar o programa.", "PRECONDITION_FAILED");
  await exigirSchema();
  const valor = JSON.stringify(nova);
  await transacao(async (tx) => {
    const [atual] = await linhas<{ value: string }>(sql`SELECT "value" FROM "siteSettings" WHERE "key" = ${CHAVE_CONFIG} FOR UPDATE`, tx);
    if (atual?.value === valor) return;
    await tx.execute(sql`
      INSERT INTO "siteSettings" ("key", "value", "updatedBy", "updatedAt") VALUES (${CHAVE_CONFIG}, ${valor}, ${adminId}, now())
      ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedBy" = EXCLUDED."updatedBy", "updatedAt" = now()`);
    await tx.execute(sql`INSERT INTO "siteSettingsHistory" ("key", "oldValue", "newValue", "changedBy") VALUES (${CHAVE_CONFIG}, ${atual?.value ?? null}, ${valor}, ${adminId})`);
    await auditar({ quem: adminId, acao: "regras_alteradas", alvoTipo: "config", antes: atual?.value, depois: valor }, tx);
  });
  return nova;
}

// ─── Auditoria ───────────────────────────────────────────────────────────────

export async function auditar(
  a: { quem: number | null; acao: string; alvoTipo: string; alvoId?: number | null; antes?: unknown; depois?: unknown },
  ex?: Executor,
): Promise<void> {
  const txt = (v: unknown) => (v === undefined || v === null ? null : typeof v === "string" ? v : JSON.stringify(v));
  await linhas(
    sql`INSERT INTO "afiliadoAuditoria" ("quemUserId", "acao", "alvoTipo", "alvoId", "antes", "depois")
        VALUES (${a.quem}, ${a.acao}, ${a.alvoTipo}, ${a.alvoId ?? null}, ${txt(a.antes)}, ${txt(a.depois)})`,
    ex,
  );
}

// ─── Histórico das regras de comissão ────────────────────────────────────────

export type MudancaDeRegras = {
  id: number; em: string; quemId: number | null; quemNome: string | null;
  antes: ConfigAfiliados | null; depois: ConfigAfiliados;
};

/** Mudanças gravadas em siteSettingsHistory (mais recente primeiro). Quem mexeu, quando, valor antigo e novo. */
export async function historicoDeRegras(limite = 100): Promise<MudancaDeRegras[]> {
  if (!(await garantirSchemaAfiliados())) return [];
  const rows = await linhas<{ id: number; em: string; quemId: number | null; quemNome: string | null; antes: string | null; depois: string }>(sql`
    SELECT h."id", h."changedAt"::text AS "em", h."changedBy" AS "quemId", u."name" AS "quemNome", h."oldValue" AS "antes", h."newValue" AS "depois"
      FROM "siteSettingsHistory" h LEFT JOIN "users" u ON u."id" = h."changedBy"
     WHERE h."key" = ${CHAVE_CONFIG} ORDER BY h."id" DESC LIMIT ${limite}`);
  return rows.map((r) => ({
    id: Number(r.id), em: r.em, quemId: r.quemId, quemNome: r.quemNome,
    antes: r.antes ? lerConfigGravada(r.antes) : null, depois: lerConfigGravada(r.depois),
  }));
}
