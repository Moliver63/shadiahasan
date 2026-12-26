/**
 * GET /cursos/:curso?ref=AF12345 — link rastreável do afiliado.
 *
 * Registra o clique no servidor, assina a referência e leva à página do
 * programa, preservando UTMs e identificadores de anúncio. Com o programa
 * desligado, ou código inválido, a pessoa só é levada ao curso.
 */
import { Router } from "express";
import { sql } from "drizzle-orm";
import { slugDoPrograma } from "../../shared/afiliados";
import { linhas } from "../afiliados/base";
import { registrarClique } from "../afiliados/atribuicao";
import { excedeuLimite, ipDoPedido } from "../afiliados/limite";

const router = Router();

const REPASSAR = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term", "fbclid", "ttclid", "gclid"];

export async function destinoDoLink(
  curso: string,
  query: Record<string, unknown>,
  pedido: { ip: string | null; userAgent?: string },
): Promise<string> {
  const texto = (k: string) => (typeof query[k] === "string" ? (query[k] as string) : undefined);
  const programas = await linhas<{ id: number; title: string }>(sql`SELECT "id", "title" FROM "contentCollections" WHERE "isActive" = 1`);
  const alvo = programas.find((p) => slugDoPrograma(p.title) === curso.toLowerCase() || String(p.id) === curso);
  const params = new URLSearchParams();
  for (const k of REPASSAR) {
    const v = texto(k);
    if (v) params.set(k, v.slice(0, 500));
  }
  const codigo = texto("ref");
  if (codigo && !excedeuLimite(`link|${pedido.ip}`, 60, 60_000) && !excedeuLimite(`codigo|${codigo.slice(0, 12)}`, 300, 60_000)) {
    const referencia = await registrarClique({
      codigo, collectionId: alvo ? Number(alvo.id) : null, ip: pedido.ip, userAgent: pedido.userAgent,
      utm: { source: texto("utm_source"), medium: texto("utm_medium"), campaign: texto("utm_campaign"), content: texto("utm_content") },
    }).catch((e) => {
      console.warn("[Afiliados] clique não registrado:", e instanceof Error ? e.message : e);
      return null;
    });
    if (referencia) params.set("af", referencia);
  }
  // Com indicação o destino tem de ser o site em React: a página estática /cursos
  // não lê o `af` e a venda ficaria sem afiliado.
  const caminho = alvo ? `/collections/${alvo.id}` : params.has("af") ? "/courses" : "/cursos";
  const q = params.toString();
  return q ? `${caminho}?${q}` : caminho;
}

// Precisa ser montado antes da página estática /cursos, que ignoraria o ?ref=.
router.get(["/cursos", "/cursos/:curso"], async (req, res, next) => {
  const curso = (req.params as { curso?: string }).curso ?? "";
  // Sem ?ref= não é link de afiliado: /cursos e /cursos/<slug> são páginas públicas (cursosPagina.ts).
  if (typeof req.query.ref !== "string") return next();
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  try {
    res.redirect(302, await destinoDoLink(curso, req.query as Record<string, unknown>, { ip: ipDoPedido(req), userAgent: req.headers["user-agent"] }));
  } catch (e) {
    console.warn("[Afiliados] link não resolvido:", e instanceof Error ? e.message : e);
    res.redirect(302, "/cursos");
  }
});

export default router;
