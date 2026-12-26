/**
 * caixaEmailExtras.ts — rascunhos, modelos e contador do dia da caixa de e-mail
 * (/admin/emails).
 *
 * Fica à parte de server/caixaEmail.ts de propósito: aqui nada recebe nem envia
 * e-mail. As regras de envio, os remetentes, as caixas e o webhook de recebimento
 * continuam onde estavam. As tabelas novas são criadas em tempo de execução
 * (mesmo desenho das outras da caixa) e também descritas em drizzle/schema.ts.
 */

import { and, count, desc, eq, gte, sql } from "drizzle-orm";
import * as db from "./db";
import { emailEnviados, emailModelos, emailRascunhos } from "../drizzle/schema";
import { ensureCaixaSchema } from "./caixaEmail";

export type Rascunho = typeof emailRascunhos.$inferSelect;
export type Modelo = typeof emailModelos.$inferSelect;

let extrasProntos: Promise<boolean> | null = null;

export function ensureExtrasSchema(): Promise<boolean> {
  if (!extrasProntos) {
    extrasProntos = (async () => {
      try {
        if (!(await ensureCaixaSchema())) {
          extrasProntos = null;
          return false;
        }
        const d = await db.getDb();
        if (!d) {
          extrasProntos = null;
          return false;
        }
        await d.execute(sql`
          CREATE TABLE IF NOT EXISTS "emailRascunhos" (
            "id" serial PRIMARY KEY,
            "criadoPor" integer NOT NULL,
            "tipo" varchar(12) NOT NULL,
            "caixaId" integer,
            "mensagemOrigemId" integer,
            "para" varchar(320) NOT NULL DEFAULT '',
            "assunto" varchar(500) NOT NULL DEFAULT '',
            "corpo" text NOT NULL DEFAULT '',
            "criadoEm" timestamp NOT NULL DEFAULT now(),
            "atualizadoEm" timestamp NOT NULL DEFAULT now()
          )
        `);
        await d.execute(
          sql`CREATE INDEX IF NOT EXISTS "emailRascunhos_autor_idx" ON "emailRascunhos" ("criadoPor", "atualizadoEm" DESC)`,
        );
        await d.execute(sql`
          CREATE TABLE IF NOT EXISTS "emailModelos" (
            "id" serial PRIMARY KEY,
            "nome" varchar(120) NOT NULL,
            "assunto" varchar(300) NOT NULL DEFAULT '',
            "corpo" text NOT NULL,
            "criadoPor" integer,
            "criadoEm" timestamp NOT NULL DEFAULT now(),
            "atualizadoEm" timestamp NOT NULL DEFAULT now()
          )
        `);
        return true;
      } catch (e) {
        console.error("[Caixa] falha ao criar tabelas de rascunhos/modelos:", e instanceof Error ? e.message : e);
        extrasProntos = null;
        return false;
      }
    })();
  }
  return extrasProntos;
}

async function bancoExtras() {
  if (!(await ensureExtrasSchema())) return null;
  return db.getDb();
}

// ─── Contador do dia ─────────────────────────────────────────────────────────

/**
 * Quantos e-mails a caixa enviou hoje (novos e respostas gravados em
 * `emailEnviados`), contando o dia de Brasília. `criadoEm` é guardado em UTC;
 * a meia-noite de Brasília é calculada no próprio banco, sem depender do fuso do
 * servidor. Encaminhamentos não são gravados em `emailEnviados`, então não entram.
 */
export async function contarEnviadosHoje(): Promise<number> {
  if (!(await ensureCaixaSchema())) return 0;
  const d = await db.getDb();
  if (!d) return 0;
  const inicioDoDiaUtc = sql`((date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo')) AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'UTC'`;
  const [linha] = await d.select({ total: count() }).from(emailEnviados).where(gte(emailEnviados.criadoEm, inicioDoDiaUtc as never));
  return Number(linha?.total ?? 0);
}

// ─── Rascunhos ───────────────────────────────────────────────────────────────

export async function listarRascunhos(userId: number, caixaId?: number | null): Promise<Rascunho[]> {
  const d = await bancoExtras();
  if (!d) return [];
  const cond = caixaId
    ? and(eq(emailRascunhos.criadoPor, userId), eq(emailRascunhos.caixaId, caixaId))
    : eq(emailRascunhos.criadoPor, userId);
  return d.select().from(emailRascunhos).where(cond).orderBy(desc(emailRascunhos.atualizadoEm)).limit(100);
}

export type RascunhoEntrada = {
  id?: number;
  tipo: "novo" | "responder";
  caixaId?: number | null;
  mensagemOrigemId?: number | null;
  para: string;
  assunto: string;
  corpo: string;
};

/**
 * Cria ou atualiza o rascunho de quem escreve. Se o `id` não existe mais (apagado
 * em outra aba, por exemplo), grava um novo para não perder o texto.
 */
export async function salvarRascunho(userId: number, entrada: RascunhoEntrada): Promise<{ id: number; atualizadoEm: Date } | null> {
  const d = await bancoExtras();
  if (!d) return null;
  const valores = {
    tipo: entrada.tipo,
    caixaId: entrada.caixaId ?? null,
    mensagemOrigemId: entrada.tipo === "responder" ? (entrada.mensagemOrigemId ?? null) : null,
    para: entrada.para,
    assunto: entrada.assunto,
    corpo: entrada.corpo,
    atualizadoEm: new Date(),
  };
  if (entrada.id) {
    const [atual] = await d
      .update(emailRascunhos)
      .set(valores)
      .where(and(eq(emailRascunhos.id, entrada.id), eq(emailRascunhos.criadoPor, userId)))
      .returning({ id: emailRascunhos.id, atualizadoEm: emailRascunhos.atualizadoEm });
    if (atual) return atual;
  }
  const [novo] = await d
    .insert(emailRascunhos)
    .values({ ...valores, criadoPor: userId })
    .returning({ id: emailRascunhos.id, atualizadoEm: emailRascunhos.atualizadoEm });
  return novo ?? null;
}

export async function excluirRascunho(userId: number, id: number): Promise<void> {
  const d = await bancoExtras();
  if (!d) return;
  await d.delete(emailRascunhos).where(and(eq(emailRascunhos.id, id), eq(emailRascunhos.criadoPor, userId)));
}

// ─── Modelos ─────────────────────────────────────────────────────────────────

export async function listarModelos(): Promise<Modelo[]> {
  const d = await bancoExtras();
  if (!d) return [];
  return d.select().from(emailModelos).orderBy(emailModelos.nome).limit(200);
}

export type ModeloEntrada = { id?: number; nome: string; assunto: string; corpo: string };

export async function salvarModelo(userId: number, entrada: ModeloEntrada): Promise<Modelo | null> {
  const d = await bancoExtras();
  if (!d) return null;
  const valores = { nome: entrada.nome, assunto: entrada.assunto, corpo: entrada.corpo, atualizadoEm: new Date() };
  if (entrada.id) {
    const [atual] = await d.update(emailModelos).set(valores).where(eq(emailModelos.id, entrada.id)).returning();
    return atual ?? null;
  }
  const [novo] = await d
    .insert(emailModelos)
    .values({ ...valores, criadoPor: userId })
    .returning();
  return novo ?? null;
}

export async function excluirModelo(id: number): Promise<void> {
  const d = await bancoExtras();
  if (!d) return;
  await d.delete(emailModelos).where(eq(emailModelos.id, id));
}
