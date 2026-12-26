/**
 * GET /cursos: página de vendas com os quatro cursos, a aula de entrada (R$ 19,90) e os planos.
 * Página estática (server/assets/paginas/cursos.html), pública. Os botões levam à oferta da home
 * (/#experimente-uma-aula), onde acontece a compra. O prazo de acesso exibido ("7 dias") está fixo
 * no HTML (DIAS_DE_ACESSO); se TRIAL_VALID_DAYS mudar em produção, ajuste lá.
 */
import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { acharPorSlug, carregarCursos, paginaCurso, paginaLista } from "../cursosSeo";

const router = Router();

let modelo: string | null = null;
function lerModelo(): string | null {
  if (modelo) return modelo;
  const bases = [process.cwd(), path.resolve(path.dirname(new URL(import.meta.url).pathname), "..")];
  for (const base of bases) {
    for (const rel of ["server/assets/paginas/cursos.html", "assets/paginas/cursos.html"]) {
      const p = path.join(base, rel);
      if (fs.existsSync(p)) return (modelo = fs.readFileSync(p, "utf8"));
    }
  }
  return null;
}

/**
 * IDs dos rastreadores para a página estática (mesmas variáveis do site). São
 * públicos; mesmo assim, só passa o que tem formato de ID, para nada estranho
 * entrar no HTML.
 */
export function configDeRastreio(env: NodeJS.ProcessEnv = process.env) {
  const id = (formato: RegExp, ...valores: Array<string | undefined>) =>
    valores.map((v) => (v || "").trim()).find((v) => formato.test(v)) || "";
  return {
    ga4: id(/^G-[A-Z0-9]{4,20}$/, env.VITE_GA4_ID, env.GA4_MEASUREMENT_ID, "G-DGCPN51SD6"),
    meta: id(/^\d{5,20}$/, env.VITE_META_PIXEL_ID, env.META_PIXEL_ID),
    tiktok: id(/^[A-Z0-9]{10,40}$/, env.VITE_TIKTOK_PIXEL_ID, env.TIKTOK_PIXEL_ID),
    clarity: id(/^[a-z0-9]{6,20}$/, env.VITE_CLARITY_ID, "z3xy56e2y4"),
  };
}

export function comRastreio(html: string, env: NodeJS.ProcessEnv = process.env): string {
  const trecho = `<script>window.__rastreio=${JSON.stringify(configDeRastreio(env))};</script>\n<script src="/rastreio-cursos.js" defer></script>\n`;
  return html.replace("</body>", () => `${trecho}</body>`);
}

/** Script que repassa fbclid e utm para os links de compra (o mesmo da página /cursos). */
export function scriptDeAtribuicao(html: string): string {
  return html.match(/<script>\s*\/\* Anuncio[\s\S]*?<\/script>/)?.[0] ?? "";
}

router.get("/cursos", async (_req, res) => {
  const html = lerModelo();
  if (!html) return res.status(404).type("text/plain").send("Página não encontrada.");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.type("html").send(comRastreio(paginaLista(html, await carregarCursos())));
});

// Uma página por curso. Com ?ref= o link do afiliado (afiliadosLink.ts) responde antes.
router.get("/cursos/:slug", async (req, res) => {
  const html = lerModelo();
  if (!html) return res.status(404).type("text/plain").send("Página não encontrada.");
  const cursos = await carregarCursos();
  const achado = acharPorSlug(cursos, String(req.params.slug ?? ""));
  if (!achado) {
    res.status(404).setHeader("X-Robots-Tag", "noindex");
    return res.type("html").send('<!DOCTYPE html><meta charset="utf-8"><title>Curso não encontrado | Shadia Hasan</title><meta name="robots" content="noindex"><p>Curso não encontrado. <a href="/cursos">Ver todos os cursos</a>.</p>');
  }
  if (!achado.canonico) {
    const q = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
    return res.redirect(301, `/cursos/${achado.curso.slug}${q}`);
  }
  res.setHeader("Cache-Control", "public, max-age=300");
  res.type("html").send(comRastreio(paginaCurso(achado.curso, cursos, { scriptAtribuicao: scriptDeAtribuicao(html) })));
});

export default router;
