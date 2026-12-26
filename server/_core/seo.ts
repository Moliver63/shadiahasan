/**
 * SEO do servidor: sitemap.xml e robots.txt gerados na hora.
 *
 * Achado (31/10/2026): os dois arquivos eram estáticos, escritos para
 * shadiahasan.club (domínio antigo), e o sitemap tinha só 7 páginas fixas, sem os
 * cursos nem os programas. O Google recebia um mapa apontando para outro domínio.
 *
 * Agora o endereço vem do domínio canônico (CANONICAL_HOST, padrão shadiahasan.com),
 * o mesmo usado no redirecionamento do domínio técnico do Render, e a lista de
 * páginas inclui cursos publicados e programas ativos. Se o banco falhar, o sitemap
 * ainda sai com as páginas fixas.
 */
import type { Request, Response, Router } from "express";
import express from "express";
import { hostCanonico } from "./canonicalHost";
import { textoCrp } from "../../shared/credenciais";
import { APRESENTACAO_SHADIA, CRIACOES_PRINCIPAIS, GRADUACOES, POS_GRADUACOES, rotuloGraduacao, rotuloPos } from "../../shared/formacao";
import { INSTAGRAM_URL, LINKEDIN_URL } from "../../client/src/lib/site";

export type ItemSitemap = { path: string; lastmod?: Date | string | null; changefreq?: string; priority?: number };

/** https://shadiahasan.com (sem barra no fim). */
export function urlCanonica(env: NodeJS.ProcessEnv = process.env): string {
  return `https://${hostCanonico(env) ?? "shadiahasan.com"}`;
}

/** Páginas públicas fixas. Telas de login/cadastro ficam de fora: não têm valor de busca. */
export const PAGINAS_FIXAS: ItemSitemap[] = [
  { path: "/", changefreq: "weekly", priority: 1.0 },
  { path: "/cursos", changefreq: "weekly", priority: 0.9 },
  { path: "/pricing", changefreq: "monthly", priority: 0.9 },
  { path: "/afiliados", changefreq: "monthly", priority: 0.6 },
  { path: "/autoavaliacao", changefreq: "monthly", priority: 0.7 },
  { path: "/about", changefreq: "monthly", priority: 0.8 },
  { path: "/faq", changefreq: "monthly", priority: 0.6 },
  { path: "/diario", changefreq: "monthly", priority: 0.6 },
  { path: "/neuroplasticidade", changefreq: "monthly", priority: 0.7 },
  { path: "/contact", changefreq: "yearly", priority: 0.5 },
  { path: "/privacy", changefreq: "yearly", priority: 0.2 },
  { path: "/terms", changefreq: "yearly", priority: 0.2 },
];

export function escaparXml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
}

function dataIso(d: Date | string | null | undefined): string | null {
  if (!d) return null;
  const x = d instanceof Date ? d : new Date(d);
  return Number.isNaN(x.getTime()) ? null : x.toISOString().slice(0, 10);
}

export function montarSitemap(base: string, itens: ItemSitemap[]): string {
  const vistos = new Set<string>();
  const linhas: string[] = [];
  for (const it of itens) {
    const loc = `${base}${it.path === "/" ? "/" : it.path}`;
    if (vistos.has(loc)) continue;
    vistos.add(loc);
    const lastmod = dataIso(it.lastmod);
    linhas.push(
      "  <url>\n" +
        `    <loc>${escaparXml(loc)}</loc>\n` +
        (lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : "") +
        (it.changefreq ? `    <changefreq>${it.changefreq}</changefreq>\n` : "") +
        (it.priority != null ? `    <priority>${it.priority.toFixed(1)}</priority>\n` : "") +
        "  </url>",
    );
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${linhas.join("\n")}\n</urlset>\n`;
}

/** Áreas que não devem aparecer no Google (logado, admin, API e rotas de pagamento). */
export const CAMINHOS_BLOQUEADOS = [
  "/admin",
  "/dashboard",
  "/minha-area",
  "/my-courses",
  "/my-subscription",
  "/edit-profile",
  "/messages",
  "/profile",
  "/certificates",
  "/community",
  "/lesson/",
  "/ebook/",
  "/presentes/",
  "/afiliados/painel",
  "/checkout/",
  "/compra/",
  "/login",
  "/signup",
  "/forgot-password",
  "/reset-password",
  "/verify-email",
  "/api/",
];

/** Robôs de busca e de IA citados de propósito: liberados nas páginas públicas, com o mesmo bloqueio de áreas logadas. */
export const ROBOS_LIBERADOS = ["Googlebot", "Bingbot", "GPTBot", "ClaudeBot", "PerplexityBot"];

/**
 * Um grupo por robô citado. Em robots.txt o robô segue só o grupo mais específico dele,
 * então cada grupo repete a lista de bloqueios (senão o "User-agent: *" deixaria de valer para ele).
 */
export function montarRobots(base: string): string {
  const regras = "Allow: /\n" + CAMINHOS_BLOQUEADOS.map((c) => `Disallow: ${c}`).join("\n");
  const grupos = [...ROBOS_LIBERADOS, "*"].map((ua) => `User-agent: ${ua}\n${regras}`);
  return `${grupos.join("\n\n")}\n\nSitemap: ${base}/sitemap.xml\n`;
}

/**
 * Páginas de curso com conteúdo (/cursos/<slug>). Ficam de fora de propósito: /courses e
 * /courses/<slug> (telas do app, sem texto próprio para a busca) e /collections/<id> (a tela de
 * compra do mesmo programa que já tem a página /cursos/<slug>). Só entra rota real, com conteúdo.
 * Sai mesmo sem banco, só sem data de atualização.
 */
export async function paginasDinamicas(): Promise<ItemSitemap[]> {
  const itens: ItemSitemap[] = [];
  try {
    const { carregarCursos } = await import("../cursosSeo");
    for (const c of await carregarCursos()) {
      itens.push({ path: `/cursos/${c.slug}`, lastmod: c.atualizadoEm, changefreq: "weekly", priority: 0.9 });
    }
  } catch (e) {
    console.warn("[SEO] páginas de curso fora do sitemap:", e instanceof Error ? e.message : e);
  }
  return itens;
}

/**
 * /llms.txt: resumo para assistentes de IA (formato llmstxt.org: título, resumo em citação e listas de links).
 * Tudo vem das mesmas fontes do site (formação, credenciais e cursos), sem texto próprio que possa divergir.
 */
export function montarLlmsTxt(
  base: string,
  cursos: { nome: string; slug: string; resumo: string; priceCents?: number | null }[],
): string {
  const crp = textoCrp();
  const brl = (c: number) => `R$ ${(c / 100).toFixed(2).replace(".", ",")}`;
  const linhas: string[] = [
    "# Shadia Hasan",
    "",
    `> ${APRESENTACAO_SHADIA}${crp ? ` ${crp}.` : ""} Cursos online de psicologia e autoconhecimento, em vídeo, para assistir no próprio ritmo.`,
    "",
    "## Quem é",
    "",
    ...(crp ? [`- Registro profissional: ${crp}.`] : []),
    `- Graduações: ${GRADUACOES.map(rotuloGraduacao).join("; ")}.`,
    `- Pós-graduações: ${POS_GRADUACOES.map(rotuloPos).join("; ")}.`,
    `- Criações autorais (metodologias dela, não técnicas regulamentadas): ${CRIACOES_PRINCIPAIS.map((c) => c.nome).join("; ")}.`,
    "",
    "## Cursos",
    "",
    ...cursos.map(
      (c) => `- [${c.nome}](${base}/cursos/${c.slug}): ${c.resumo}${c.priceCents ? ` ${brl(c.priceCents)}, pagamento único.` : ""}`,
    ),
    "",
    "## Páginas principais",
    "",
    `- [Início](${base}/): cursos e apresentação.`,
    `- [Todos os cursos](${base}/cursos): lista dos quatro cursos, aula de entrada de R$ 19,90 e perguntas frequentes.`,
    `- [Sobre](${base}/about): formação completa e criações.`,
    `- [Perguntas frequentes](${base}/faq)`,
    `- [Contato](${base}/contact)`,
    `- [Programa de afiliados](${base}/afiliados)`,
    "",
    "## Perfis",
    "",
    `- [Instagram](${INSTAGRAM_URL})`,
    `- [LinkedIn](${LINKEDIN_URL})`,
    "",
    "## Observação",
    "",
    "- O conteúdo dos cursos é educativo e de desenvolvimento pessoal e não substitui acompanhamento médico ou psicológico.",
    "",
  ];
  return linhas.join("\n");
}

/** Guarda o resultado por 10 min: o rastreador pode pedir o sitemap várias vezes seguidas. */
let cache: { em: number; xml: string; base: string } | null = null;
const VALIDADE_MS = 10 * 60 * 1000;

export function limparCacheSitemap() {
  cache = null;
}

export function rotasSeo(): Router {
  const r = express.Router();

  r.get("/robots.txt", (_req: Request, res: Response) => {
    res.type("text/plain").set("Cache-Control", "public, max-age=3600").send(montarRobots(urlCanonica()));
  });

  r.get("/llms.txt", async (_req: Request, res: Response) => {
    const base = urlCanonica();
    let cursos: { nome: string; slug: string; resumo: string; priceCents?: number | null }[] = [];
    try {
      const { carregarCursos } = await import("../cursosSeo");
      cursos = (await carregarCursos()).map((c) => ({ nome: c.nome, slug: c.slug, resumo: c.v.resumo, priceCents: c.priceCents }));
    } catch (e) {
      console.warn("[SEO] llms.txt sem a lista de cursos:", e instanceof Error ? e.message : e);
    }
    res.type("text/plain; charset=utf-8").set("Cache-Control", "public, max-age=3600").send(montarLlmsTxt(base, cursos));
  });

  r.get("/sitemap.xml", async (_req: Request, res: Response) => {
    const base = urlCanonica();
    if (!cache || cache.base !== base || Date.now() - cache.em > VALIDADE_MS) {
      const xml = montarSitemap(base, [...PAGINAS_FIXAS, ...(await paginasDinamicas())]);
      cache = { em: Date.now(), xml, base };
    }
    res.type("application/xml").set("Cache-Control", "public, max-age=3600").send(cache.xml);
  });

  return r;
}
