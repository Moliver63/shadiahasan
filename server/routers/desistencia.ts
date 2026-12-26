/**
 * Router: desistencia
 * Pergunta opcional quando alguém fecha o pagamento da aula sem concluir
 * (/cursos). Anônimo: não guarda nome, e-mail, CPF, IP nem sessão.
 */
import { z } from "zod";
import { adminProcedure, publicProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import { desistenciasCompra } from "../../drizzle/schema";
import { MOTIVOS_DESISTENCIA, apagarDesistencia, garantirTabelaDesistencias, periodoDosUltimosDias, relatorioCompleto } from "../relatorioVendas";

export const MOTIVOS = MOTIVOS_DESISTENCIA;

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
      if (!(await garantirTabelaDesistencias())) return { ok: false };
      const texto = input.motivo === "outro" && input.texto ? limparTexto(input.texto) : "";
      await d.insert(desistenciasCompra).values({ lessonId: input.lessonId, motivo: input.motivo, texto: texto || null });
      return { ok: true };
    }),

  /** Painel /admin/comercial: desistências, aula de R$ 19,90 e curso completo por curso. */
  relatorio: adminProcedure
    .input(z.object({ dias: z.number().int().min(0).max(365).default(7) }).optional())
    .query(async ({ input }) => relatorioCompleto(periodoDosUltimosDias(input?.dias ?? 7))),

  /** Apaga uma resposta (ex.: teste do próprio admin). */
  apagar: adminProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ input }) => ({ apagada: await apagarDesistencia(input.id) })),
});
