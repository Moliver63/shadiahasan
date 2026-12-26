/**
 * cortesias.ts — aulas liberadas de presente, sem cobrança e sem prazo.
 *
 * Fica separado de `trialPasses` de propósito: aquela tabela é venda (entra no
 * relatório de vendas, nas conversões da Meta e do GA4, e o checkout reaproveita
 * o cliente do Asaas gravado nela). Um presente não pode aparecer em nenhum
 * desses lugares.
 *
 * Hoje a única origem é o presente de cadastro dos afiliados
 * (`shared/brindeAfiliado.ts`). A tabela é criada em tempo de execução, como as
 * outras tabelas novas do projeto.
 */
import { sql } from "drizzle-orm";
import * as db from "./db";
import { BRINDE_AFILIADO } from "../shared/brindeAfiliado";

let schemaPronto: Promise<boolean> | null = null;

export function garantirSchemaCortesias(): Promise<boolean> {
  if (!schemaPronto) {
    schemaPronto = (async () => {
      try {
        const d = await db.getDb();
        if (!d) return false;
        await d.execute(sql`
          CREATE TABLE IF NOT EXISTS "acessosCortesia" (
            "id" serial PRIMARY KEY,
            "userId" integer NOT NULL,
            "lessonId" integer NOT NULL,
            "courseId" integer NOT NULL,
            "origem" varchar(40) NOT NULL,
            "criadoEm" timestamp NOT NULL DEFAULT now(),
            UNIQUE ("userId", "lessonId")
          )
        `);
        return true;
      } catch (e) {
        console.warn("[Cortesias] tabela indisponível:", e instanceof Error ? e.message : e);
        schemaPronto = null;
        return false;
      }
    })();
  }
  return schemaPronto;
}

type Linha = { lessonId: number; courseId: number; criadoEm: Date };

async function consulta<T>(q: ReturnType<typeof sql>): Promise<T[]> {
  const d = await db.getDb();
  if (!d) return [];
  const r = (await d.execute(q)) as { rows?: T[] };
  return r.rows ?? [];
}

/** O aluno ganhou esta aula de presente? Nunca lança. */
export async function temCortesia(userId: number, lessonId: number): Promise<boolean> {
  try {
    if (!(await garantirSchemaCortesias())) return false;
    const [l] = await consulta<{ id: number }>(sql`SELECT "id" FROM "acessosCortesia" WHERE "userId" = ${userId} AND "lessonId" = ${lessonId} LIMIT 1`);
    return !!l;
  } catch (e) {
    console.warn("[Cortesias] falha ao conferir:", e instanceof Error ? e.message : e);
    return false;
  }
}

/** Aulas de presente do aluno, para a Minha Área. Nunca lança. */
export async function cortesiasDoAluno(userId: number): Promise<Linha[]> {
  try {
    if (!(await garantirSchemaCortesias())) return [];
    const linhas = await consulta<{ lessonId: number; courseId: number; criadoEm: string | Date }>(
      sql`SELECT "lessonId", "courseId", "criadoEm" FROM "acessosCortesia" WHERE "userId" = ${userId} ORDER BY "criadoEm"`);
    return linhas.map((l) => ({ lessonId: Number(l.lessonId), courseId: Number(l.courseId), criadoEm: new Date(l.criadoEm) }));
  } catch (e) {
    console.warn("[Cortesias] falha ao listar:", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Aulas que formam o presente de afiliado, na ordem do Programa. */
export async function aulasDoBrindeAfiliado(): Promise<Array<{ lessonId: number; courseId: number }>> {
  const linhas = await consulta<{ lessonId: number; courseId: number }>(sql`
    SELECT l."id" AS "lessonId", l."courseId" AS "courseId"
      FROM "contentCollectionItems" i JOIN "lessons" l ON l."id" = i."lessonId"
     WHERE i."collectionId" = ${BRINDE_AFILIADO.programaId}
     ORDER BY i."order", i."id"
     LIMIT ${BRINDE_AFILIADO.itens}`);
  return linhas.map((l) => ({ lessonId: Number(l.lessonId), courseId: Number(l.courseId) }));
}

/**
 * Libera o presente de afiliado para este usuário. Idempotente: pode rodar a
 * cada abertura do painel. Quem chama decide se a pessoa tem direito.
 * Nunca lança; devolve a primeira aula liberada (ou já liberada).
 */
export async function liberarBrindeAfiliado(userId: number): Promise<number | null> {
  if (!BRINDE_AFILIADO.ativo) return null;
  try {
    if (!(await garantirSchemaCortesias())) return null;
    const aulas = await aulasDoBrindeAfiliado();
    for (const a of aulas) {
      await consulta(sql`
        INSERT INTO "acessosCortesia" ("userId", "lessonId", "courseId", "origem")
        VALUES (${userId}, ${a.lessonId}, ${a.courseId}, ${BRINDE_AFILIADO.origem})
        ON CONFLICT ("userId", "lessonId") DO NOTHING`);
    }
    return aulas[0]?.lessonId ?? null;
  } catch (e) {
    console.warn("[Cortesias] presente de afiliado não liberado:", e instanceof Error ? e.message : e);
    return null;
  }
}

/** O afiliado tem direito ao presente? Cadastro feito, documentos enviados e não bloqueado. */
export function temDireitoAoBrinde(status: string, situacaoDocumentos: string): boolean {
  return BRINDE_AFILIADO.ativo && status !== "bloqueado" && situacaoDocumentos !== "nao_enviado";
}
