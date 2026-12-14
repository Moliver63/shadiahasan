/**
 * relatorioVendas.ts — o que acontece entre o clique em "comprar" e o pagamento.
 * Localização: server/relatorioVendas.ts
 *
 * Três leituras para o admin (/admin/comercial) e um resumo diário por e-mail:
 *  1. Desistências: respostas da pergunta opcional da /cursos, por motivo e por curso.
 *     O admin pode apagar uma resposta (ex.: o próprio teste).
 *  2. Aula de R$ 19,90 (trialPasses): pedidos criados e pagos por curso, e a forma
 *     de pagamento dos pagos (vem do payment_history, gravada pelo webhook do Asaas).
 *  3. Curso completo (programaCompras): pedidos criados e pagos por curso e forma.
 *
 * Resumo diário: às 8h (São Paulo) vai para EMAIL_AVISOS_ADMIN, o mesmo destino dos
 * avisos de venda. Uma vez por dia, garantido pela tabela emailAvisosEnviados
 * (chave "resumo-diario:AAAA-MM-DD"), mesmo com reinício ou mais de uma instância.
 * Para desligar: RESUMO_DIARIO_DESLIGADO=1.
 *
 * Datas: as colunas são `timestamp` sem fuso, gravadas em UTC pelo Postgres do Render.
 * O dia é o de São Paulo (UTC-3, sem horário de verão desde 2019).
 */
import { sql } from "drizzle-orm";
import * as db from "./db";

export const MOTIVOS_DESISTENCIA = ["mostrada", "caro", "conhecer_antes", "cpf", "dificuldade", "depois", "outro"] as const;
export type MotivoDesistencia = (typeof MOTIVOS_DESISTENCIA)[number];

export const ROTULO_MOTIVO: Record<string, string> = {
  mostrada: "Pergunta mostrada",
  caro: "Achou caro para uma aula",
  conhecer_antes: "Queria conhecer melhor antes",
  cpf: "Não quis informar o CPF",
  dificuldade: "Dificuldade ou faltou forma de pagar",
  depois: "Vai pensar e volta depois",
  outro: "Outro motivo",
};

const FORMA: Record<string, string> = { pix: "Pix", boleto: "Boleto", credit_card: "Cartão", debit_card: "Cartão de débito" };

/** "asaas:pix" → "Pix"; "PIX" → "Pix"; sem forma → "Não informada". */
export function nomeDaForma(bruto?: string | null): string {
  const chave = String(bruto || "").toLowerCase().replace(/^asaas:?/, "");
  return FORMA[chave] || "Não informada";
}

type Linhas<T> = { rows?: T[] };

async function consulta<T = Record<string, any>>(query: ReturnType<typeof sql>): Promise<T[]> {
  const d = await db.getDb();
  if (!d) throw new Error("db indisponível");
  const r = (await d.execute(query)) as unknown as Linhas<T>;
  return r.rows ?? [];
}

// ─── Tabela das desistências ─────────────────────────────────────────────────

let tabelaPronta: Promise<boolean> | null = null;

/**
 * Cria a tabela das respostas se faltar. Chamada na subida do servidor e antes de
 * cada leitura ou gravação, para o painel não depender de alguém já ter respondido.
 */
export function garantirTabelaDesistencias(): Promise<boolean> {
  if (!tabelaPronta) {
    tabelaPronta = (async () => {
      try {
        const d = await db.getDb();
        if (!d) { tabelaPronta = null; return false; }
        await d.execute(sql`
          CREATE TABLE IF NOT EXISTS "desistenciasCompra" (
            "id" serial PRIMARY KEY,
            "lessonId" integer NOT NULL,
            "motivo" varchar(20) NOT NULL,
            "texto" varchar(300),
            "createdAt" timestamp NOT NULL DEFAULT now()
          )`);
        return true;
      } catch (e) {
        console.warn("[Desistências] falha ao criar tabela:", e instanceof Error ? e.message : e);
        tabelaPronta = null;
        return false;
      }
    })();
  }
  return tabelaPronta;
}

// ─── Período ─────────────────────────────────────────────────────────────────

/** Dia de São Paulo (AAAA-MM-DD) de um instante. */
export function diaEmSaoPaulo(agora = new Date()): string {
  return agora.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

/** Hora (0 a 23) em São Paulo. */
export function horaEmSaoPaulo(agora = new Date()): number {
  return Number(agora.toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hourCycle: "h23" }));
}

/** Instantes UTC de início e fim (exclusivo) de um dia de São Paulo. */
export function janelaDoDia(dia: string): { de: string; ate: string } {
  const de = new Date(`${dia}T00:00:00-03:00`);
  const ate = new Date(de.getTime() + 24 * 60 * 60 * 1000);
  return { de: de.toISOString(), ate: ate.toISOString() };
}

/** Dia anterior (AAAA-MM-DD). */
export function diaAnterior(dia: string): string {
  const d = new Date(`${dia}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}

export type Periodo = { de: string; ate: string };

/** Últimos N dias até agora (N = 0 → tudo). */
export function periodoDosUltimosDias(dias: number, agora = new Date()): Periodo {
  const ate = new Date(agora.getTime() + 60_000).toISOString();
  const de = dias > 0 ? new Date(agora.getTime() - dias * 24 * 60 * 60 * 1000).toISOString() : "2000-01-01T00:00:00.000Z";
  return { de, ate };
}

// Coluna timestamp (UTC sem fuso) comparada com instante ISO.
const dentro = (coluna: ReturnType<typeof sql>, p: Periodo) =>
  sql`${coluna} >= (${p.de}::timestamptz AT TIME ZONE 'UTC') AND ${coluna} < (${p.ate}::timestamptz AT TIME ZONE 'UTC')`;

// ─── 1. Desistências ─────────────────────────────────────────────────────────

export type ResumoDesistencias = {
  mostradas: number;
  respostas: number;
  porMotivo: Array<{ motivo: string; rotulo: string; total: number }>;
  porCurso: Array<{ curso: string; mostradas: number; respostas: number }>;
  recentes: Array<{ id: number; motivo: string; rotulo: string; texto: string | null; curso: string; em: string }>;
};

export async function resumoDesistencias(p: Periodo): Promise<ResumoDesistencias> {
  const vazio: ResumoDesistencias = { mostradas: 0, respostas: 0, porMotivo: [], porCurso: [], recentes: [] };
  if (!(await garantirTabelaDesistencias())) return vazio;
  const filtro = dentro(sql`d."createdAt"`, p);
  const [motivos, cursos, recentes] = await Promise.all([
    consulta<{ motivo: string; total: string }>(sql`
      SELECT d."motivo", COUNT(*) AS "total" FROM "desistenciasCompra" d WHERE ${filtro} GROUP BY 1`),
    consulta<{ curso: string | null; mostradas: string; respostas: string }>(sql`
      SELECT c."title" AS "curso",
             COUNT(*) FILTER (WHERE d."motivo" = 'mostrada') AS "mostradas",
             COUNT(*) FILTER (WHERE d."motivo" <> 'mostrada') AS "respostas"
        FROM "desistenciasCompra" d
        LEFT JOIN "lessons" l ON l."id" = d."lessonId"
        LEFT JOIN "courses" c ON c."id" = l."courseId"
       WHERE ${filtro}
       GROUP BY 1 ORDER BY 2 DESC, 1`),
    consulta<{ id: number; motivo: string; texto: string | null; curso: string | null; em: string }>(sql`
      SELECT d."id", d."motivo", d."texto", c."title" AS "curso",
             to_char(d."createdAt", 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS "em"
        FROM "desistenciasCompra" d
        LEFT JOIN "lessons" l ON l."id" = d."lessonId"
        LEFT JOIN "courses" c ON c."id" = l."courseId"
       WHERE ${filtro}
       ORDER BY d."id" DESC LIMIT 100`),
  ]);
  const total = (m: string) => Number(motivos.find((x) => x.motivo === m)?.total ?? 0);
  return {
    mostradas: total("mostrada"),
    respostas: motivos.filter((x) => x.motivo !== "mostrada").reduce((s, x) => s + Number(x.total), 0),
    porMotivo: MOTIVOS_DESISTENCIA.filter((m) => m !== "mostrada")
      .map((m) => ({ motivo: m, rotulo: ROTULO_MOTIVO[m], total: total(m) }))
      .sort((a, b) => b.total - a.total),
    porCurso: cursos.map((c) => ({ curso: c.curso || "Curso não identificado", mostradas: Number(c.mostradas), respostas: Number(c.respostas) })),
    recentes: recentes.map((r) => ({
      id: Number(r.id), motivo: r.motivo, rotulo: ROTULO_MOTIVO[r.motivo] || r.motivo, texto: r.texto,
      curso: r.curso || "Curso não identificado", em: r.em,
    })),
  };
}

/** Apaga uma resposta (ex.: teste do próprio admin). Retorna se apagou. */
export async function apagarDesistencia(id: number): Promise<boolean> {
  if (!(await garantirTabelaDesistencias())) return false;
  const r = await consulta(sql`DELETE FROM "desistenciasCompra" WHERE "id" = ${id} RETURNING "id"`);
  return r.length > 0;
}

// ─── 2 e 3. Pedidos por curso ────────────────────────────────────────────────

export type LinhaPedidos = {
  curso: string;
  criados: number;
  pagos: number;
  aguardando: number;
  cancelados: number;
  receitaCents: number;
  pagosPorForma: Record<string, number>;
};

function agrupar(rows: Array<{ curso: string | null; status: string; pago: boolean; forma: string | null; total: string; receita: string | null }>): LinhaPedidos[] {
  const mapa = new Map<string, LinhaPedidos>();
  for (const r of rows) {
    const curso = r.curso || "Curso não identificado";
    const l = mapa.get(curso) ?? { curso, criados: 0, pagos: 0, aguardando: 0, cancelados: 0, receitaCents: 0, pagosPorForma: {} };
    const n = Number(r.total);
    l.criados += n;
    if (r.pago) {
      l.pagos += n;
      l.receitaCents += Number(r.receita || 0);
      const forma = nomeDaForma(r.forma);
      l.pagosPorForma[forma] = (l.pagosPorForma[forma] ?? 0) + n;
    } else if (r.status === "pending") l.aguardando += n;
    else l.cancelados += n;
    mapa.set(curso, l);
  }
  return Array.from(mapa.values()).sort((a, b) => b.pagos - a.pagos || b.criados - a.criados || a.curso.localeCompare(b.curso));
}

/** Aula de R$ 19,90: pedido criado = cobrança emitida no Asaas. Pago = webhook confirmou (paidAt). */
export async function pedidosAulaPorCurso(p: Periodo): Promise<LinhaPedidos[]> {
  try {
    const rows = await consulta<any>(sql`
      SELECT c."title" AS "curso", t."status", (t."paidAt" IS NOT NULL) AS "pago", ph."paymentMethod" AS "forma",
             COUNT(*) AS "total", SUM(t."amountCents") FILTER (WHERE t."paidAt" IS NOT NULL) AS "receita"
        FROM "trialPasses" t
        LEFT JOIN "courses" c ON c."id" = t."courseId"
        LEFT JOIN "payment_history" ph ON ph."stripeInvoiceId" = 'asaas:' || t."asaasPaymentId"
       WHERE ${dentro(sql`t."createdAt"`, p)}
       GROUP BY 1, 2, 3, 4`);
    return agrupar(rows);
  } catch (e) {
    console.warn("[Relatório] aula por curso:", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Curso completo (Programa): só compras pelo Asaas; liberação manual fica de fora. */
export async function pedidosCursoCompletoPorCurso(p: Periodo): Promise<LinhaPedidos[]> {
  try {
    const rows = await consulta<any>(sql`
      SELECT c."title" AS "curso", pc."status", (pc."paidAt" IS NOT NULL) AS "pago", pc."billingType" AS "forma",
             COUNT(*) AS "total", SUM(pc."amountCents") FILTER (WHERE pc."paidAt" IS NOT NULL) AS "receita"
        FROM "programaCompras" pc
        LEFT JOIN "contentCollections" c ON c."id" = pc."collectionId"
       WHERE pc."origem" = 'asaas' AND ${dentro(sql`pc."createdAt"`, p)}
       GROUP BY 1, 2, 3, 4`);
    return agrupar(rows);
  } catch (e) {
    // Sem a tabela (modelo comercial nunca usado) não há o que mostrar.
    return [];
  }
}

export async function relatorioCompleto(p: Periodo) {
  const [desistencias, aula, cursoCompleto] = await Promise.all([
    resumoDesistencias(p), pedidosAulaPorCurso(p), pedidosCursoCompletoPorCurso(p),
  ]);
  return { periodo: p, desistencias, aula, cursoCompleto };
}

// ─── Resumo diário por e-mail ────────────────────────────────────────────────

const reais = (c: number) => (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

function linhasPedidos(titulo: string, linhas: LinhaPedidos[]): string[] {
  if (!linhas.length) return [`${titulo}: nenhum pedido.`];
  const tot = linhas.reduce((s, l) => ({ criados: s.criados + l.criados, pagos: s.pagos + l.pagos, receita: s.receita + l.receitaCents }), { criados: 0, pagos: 0, receita: 0 });
  const saida = [`${titulo}: ${tot.criados} pedido(s) criado(s), ${tot.pagos} pago(s), ${reais(tot.receita)}.`];
  for (const l of linhas) {
    const formas = Object.entries(l.pagosPorForma).map(([f, n]) => `${n} ${f}`).join(", ");
    saida.push(`• ${l.curso}: ${l.criados} criado(s), ${l.pagos} pago(s)${formas ? ` (${formas})` : ""}${l.aguardando ? `, ${l.aguardando} aguardando` : ""}.`);
  }
  return saida;
}

/** Texto do resumo (puro, testável). */
export function montarResumo(dia: string, r: Awaited<ReturnType<typeof relatorioCompleto>>): { assunto: string; linhas: string[] } {
  const [a, m, d] = dia.split("-");
  const data = `${d}/${m}/${a}`;
  const des = r.desistencias;
  const linhas = [`Resumo de ${data} (dia inteiro, horário de Brasília).`];
  linhas.push(...linhasPedidos("Aula de R$ 19,90", r.aula));
  linhas.push(...linhasPedidos("Curso completo", r.cursoCompleto));
  if (!des.mostradas && !des.respostas) {
    linhas.push("Desistências: ninguém fechou o pagamento sem concluir.");
  } else {
    linhas.push(`Desistências: a pergunta apareceu ${des.mostradas} vez(es) e teve ${des.respostas} resposta(s).`);
    for (const x of des.porMotivo.filter((x) => x.total > 0)) linhas.push(`• ${x.rotulo}: ${x.total}`);
    for (const x of des.recentes.filter((x) => x.motivo === "outro" && x.texto).slice(0, 5)) linhas.push(`• "${x.texto}" (${x.curso})`);
  }
  const pagos = r.aula.reduce((s, l) => s + l.pagos, 0) + r.cursoCompleto.reduce((s, l) => s + l.pagos, 0);
  return { assunto: `Resumo de vendas de ${data}: ${pagos} venda(s) paga(s)`, linhas };
}

/** Reserva o envio do dia. Retorna false se já foi reservado (enviado ou em envio). */
async function reservar(chave: string): Promise<boolean> {
  const { ensureAvisosSchema } = await import("./emailAvisos");
  if (!(await ensureAvisosSchema())) return false;
  const r = await consulta(sql`
    INSERT INTO "emailAvisosEnviados" ("chave", "userId", "tipo") VALUES (${chave}, NULL, 'resumo_diario')
    ON CONFLICT DO NOTHING RETURNING "chave"`);
  return r.length > 0;
}

async function liberar(chave: string) {
  await consulta(sql`DELETE FROM "emailAvisosEnviados" WHERE "chave" = ${chave}`).catch(() => undefined);
}

/** Envia o resumo do dia anterior, uma vez. Retorna o que aconteceu (para log e teste). */
export async function enviarResumoDiario(agora = new Date()): Promise<"enviado" | "ja_enviado" | "cedo" | "desligado" | "falhou"> {
  if (process.env.RESUMO_DIARIO_DESLIGADO === "1") return "desligado";
  if (horaEmSaoPaulo(agora) < 8) return "cedo";
  const hoje = diaEmSaoPaulo(agora);
  const ontem = diaAnterior(hoje);
  const chave = `resumo-diario:${ontem}`;
  if (!(await reservar(chave))) return "ja_enviado";
  try {
    const rel = await relatorioCompleto(janelaDoDia(ontem));
    const { assunto, linhas } = montarResumo(ontem, rel);
    const { enviarAvisoInterno } = await import("./_core/email");
    const { siteUrl } = await import("./_core/emailLayout");
    const r = await enviarAvisoInterno(assunto, linhas, { texto: "Ver no painel", url: `${siteUrl()}/admin/comercial` });
    if (!r.success) {
      console.warn(`[Resumo diário] não enviado: ${r.error}`);
      await liberar(chave);
      return "falhou";
    }
    console.log(`[Resumo diário] enviado (${ontem})`);
    return "enviado";
  } catch (e) {
    console.warn("[Resumo diário] falhou:", e instanceof Error ? e.message : e);
    await liberar(chave);
    return "falhou";
  }
}

let agendadorLigado = false;

/** Confere a cada 15 min; envia na primeira rodada a partir das 8h de São Paulo. */
export function iniciarResumoDiario() {
  if (agendadorLigado) return;
  agendadorLigado = true;
  const rodar = () => { void enviarResumoDiario().catch(() => undefined); };
  setTimeout(() => { rodar(); setInterval(rodar, 15 * 60_000).unref(); }, 2 * 60_000).unref();
}
