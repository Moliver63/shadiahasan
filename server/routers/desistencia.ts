/**
 * Router: desistencia
 * Pergunta opcional quando alguém fecha o pagamento da aula sem concluir
 * (/cursos). Anônimo: não guarda nome, e-mail, CPF, IP nem sessão.
 */
import { z } from "zod";
import { sql } from "drizzle-orm";
import { publicProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import { desistenciasCompra } from "../../drizzle/schema";

export const MOTIVOS = ["mostrada", "caro", "conhecer_antes", "cpf", "dificuldade", "depois", "outro"] as const;

/** Tira e-mail e sequências longas de números (CPF, telefone, cartão) do campo aberto. */
export function limparTexto(texto: string): string {
  return texto
    .replace(/[^\s@]+@[^\s@]+/g, "[removido]")
    .replace(/\d(?:[\s.\-()/]*\d){7,}/g, "[removido]")
    .trim()
    .slice(0, 300);
}

/** Teto geral por hora: o registro é público e não identifica quem envia. */
const TETO_POR_HORA = 200;
let janela = 0;
let usados = 0;

function dentroDoTeto(agora = Date.now()): boolean {
  const hora = Math.floor(agora / 3_600_000);
  if (hora !== janela) { janela = hora; usados = 0; }
  return ++usados <= TETO_POR_HORA;
}

let tabelaPronta: Promise<unknown> | null = null;

export const desistenciaRouter = router({
  registrar: publicProcedure
    .input(z.object({
      lessonId: z.number().int().positive(),
      motivo: z.enum(MOTIVOS),
      texto: z.string().max(1000).optional(),
    }))
    .mutation(async ({ input }) => {
      const d = await getDb();
      if (!d || !dentroDoTeto()) return { ok: false };
      tabelaPronta ??= d.execute(sql`
        CREATE TABLE IF NOT EXISTS "desistenciasCompra" (
          "id" serial PRIMARY KEY,
          "lessonId" integer NOT NULL,
          "motivo" varchar(20) NOT NULL,
          "texto" varchar(300),
          "createdAt" timestamp NOT NULL DEFAULT now()
        )`).catch((e) => { tabelaPronta = null; throw e; });
      await tabelaPronta;
      const texto = input.motivo === "outro" && input.texto ? limparTexto(input.texto) : "";
      await d.insert(desistenciasCompra).values({ lessonId: input.lessonId, motivo: input.motivo, texto: texto || null });
      return { ok: true };
    }),
});
