import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  VITRINE, montarCurso, paginaLista, paginaCurso, tituloCurso, descricaoCurso, TITULO_LISTA, DESCRICAO_LISTA,
  grafoLista, grafoCurso, acharPorSlug, htmlCredenciais, FAQ_CURSOS, limitar,
} from "./cursosSeo";
import { montarRobots, montarSitemap, PAGINAS_FIXAS, ROBOS_LIBERADOS } from "./_core/seo";

const modelo = fs.readFileSync(path.resolve("server/assets/paginas/cursos.html"), "utf8");
const comPreco = VITRINE.map((v) => montarCurso(v, { title: v.nome, priceCents: 5700, originalPriceCents: 19700, updatedAt: "2026-12-01" }));
const semBanco = VITRINE.map((v) => montarCurso(v, null));

/** Tira os blocos JSON-LD de um HTML e valida cada um como JSON. */
function jsonLds(html: string): any[] {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
}

describe("/cursos (lista)", () => {
  const html = paginaLista(modelo, comPreco);
  it("nomeia os quatro cursos no HTML do servidor, com link para a página de cada um", () => {
    for (const c of comPreco) {
      expect(html).toContain(c.nome);
      expect(html).toContain(`href="/cursos/${c.slug}"`);
    }
  });
  it("título e descrição próprios e dentro dos limites (60 e 155)", () => {
    expect(TITULO_LISTA.length).toBeGreaterThan(21);
    expect(TITULO_LISTA.length).toBeLessThanOrEqual(60);
    expect(DESCRICAO_LISTA.length).toBeLessThanOrEqual(155);
    expect(html).toContain(`<title>${TITULO_LISTA}</title>`);
    expect(html).toContain(`name="description" content="${DESCRICAO_LISTA}"`);
  });
  it("Open Graph, Twitter, canonical e og:image", () => {
    expect(html).toContain('property="og:image" content="https://shadiahasan.com/og-image.jpg"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain('rel="canonical" href="https://shadiahasan.com/cursos"');
  });
  it("JSON-LD válido: Person, ItemList com 4 Course e FAQPage", () => {
    const [grafo] = jsonLds(html);
    const tipos = grafo["@graph"].map((x: any) => x["@type"]);
    expect(tipos).toEqual(expect.arrayContaining(["Person", "ItemList", "FAQPage", "BreadcrumbList"]));
    const lista = grafo["@graph"].find((x: any) => x["@type"] === "ItemList");
    expect(lista.itemListElement).toHaveLength(4);
    expect(lista.itemListElement.every((i: any) => i.item["@type"] === "Course")).toBe(true);
    const faq = grafo["@graph"].find((x: any) => x["@type"] === "FAQPage");
    expect(faq.mainEntity).toHaveLength(FAQ_CURSOS.length);
  });
  it("FAQ com marcação de pergunta (h3 dentro de details/summary) e sem negrito solto", () => {
    expect(html).toContain("<details><summary><h3>O que eu recebo pelos R$ 19,90?</h3></summary>");
    expect((html.match(/<details><summary><h3>/g) ?? []).length).toBe(FAQ_CURSOS.length);
  });
  it("sem marcadores soltos e sem VR/Meta Quest nos metadados", () => {
    expect(html).not.toContain("<!--FAQ_CURSOS-->");
    expect(html).not.toContain("<!--CREDENCIAIS-->");
    const head = html.slice(0, html.indexOf("</head>")).replace(/<style>[\s\S]*?<\/style>/, "");
    expect(head).not.toMatch(/Meta Quest|realidade virtual|\bVR\b/i);
  });
});

describe("/cursos/<slug>", () => {
  const c = comPreco[0];
  const html = paginaCurso(c, comPreco, { scriptAtribuicao: "<script>/* Anuncio */</script>" });
  it("título, descrição, h1, preço do banco e botão de compra", () => {
    expect(tituloCurso(c).length).toBeLessThanOrEqual(60);
    expect(descricaoCurso(c).length).toBeLessThanOrEqual(155);
    expect(html).toContain(`<h1>${c.nome}</h1>`);
    expect(html).toContain("R$ 57,00");
    expect(html).toContain(`href="/collections/${c.id}"`);
    expect(html).toContain(`rel="canonical" href="https://shadiahasan.com/cursos/${c.slug}"`);
  });
  it("JSON-LD de Course com Offer em BRL, duração real e instrutor", () => {
    const g = jsonLds(html)[0]["@graph"];
    const curso = g.find((x: any) => x["@type"] === "Course");
    expect(curso.offers).toMatchObject({ price: "57.00", priceCurrency: "BRL" });
    expect(curso.hasCourseInstance.courseWorkload).toBe("PT1H45M");
    expect(curso.instructor["@id"]).toContain("#shadia");
    expect(g.map((x: any) => x["@type"])).toEqual(expect.arrayContaining(["Person", "Organization", "BreadcrumbList"]));
  });
  it("sem preço no banco, não mostra preço nem emite Offer (nada inventado)", () => {
    const s = semBanco[0];
    const h = paginaCurso(s, semBanco);
    expect(h).not.toMatch(/R\$\s?\d+,\d{2}<\/span>/);
    const curso = jsonLds(h)[0]["@graph"].find((x: any) => x["@type"] === "Course");
    expect(curso.offers).toBeUndefined();
  });
  it("texto do banco é escapado", () => {
    const x = montarCurso(VITRINE[0], { title: VITRINE[0].nome, headline: "<script>alert(1)</script> Olá mundo aqui", priceCents: 5700 });
    const h = paginaCurso(x, [x]);
    expect(h).not.toContain("<script>alert(1)");
  });
  it("slug do banco e slug antigo da vitrine resolvem", () => {
    expect(acharPorSlug(comPreco, c.slug)?.canonico).toBe(true);
    const renomeado = montarCurso(VITRINE[0], { title: "Pensamentos Automáticos (novo)" });
    expect(acharPorSlug([renomeado], "pensamentos-automaticos")?.canonico).toBe(false);
    expect(acharPorSlug(comPreco, "nao-existe")).toBeNull();
  });
  it("CRP e a linha de formação aparecem, sem instituição ou ano inventados", () => {
    expect(htmlCredenciais()).toContain("CRP 12/27052");
    expect(htmlCredenciais()).toContain("Psicologia Transpessoal e em Neurociências (em andamento)");
    expect(htmlCredenciais()).not.toMatch(/PUCRS|Univali|20\d\d/);
  });
  it("grafos são JSON serializável", () => {
    expect(() => JSON.stringify([grafoLista(comPreco), grafoCurso(c)])).not.toThrow();
    expect(limitar("a ".repeat(100), 20).length).toBeLessThanOrEqual(20);
  });
});

describe("metadados sem realidade virtual", () => {
  it("home e demais páginas não citam VR nem Meta Quest nos metadados", () => {
    const tags = fs.readFileSync(path.resolve("client/src/lib/seo-meta-tags.ts"), "utf8");
    const index = fs.readFileSync(path.resolve("client/index.html"), "utf8").split("<script")[0];
    expect(tags).not.toMatch(/realidade virtual|Meta Quest|\bVR\b/i);
    expect(index).not.toMatch(/realidade virtual|Meta Quest|\bVR\b/i);
    expect(modelo).not.toContain("A experiência em VR faz parte da jornada");
  });
});

describe("robots.txt e sitemap", () => {
  const robots = montarRobots("https://shadiahasan.com");
  it("grupos para Googlebot, Bingbot, GPTBot, ClaudeBot e PerplexityBot, cada um com os bloqueios", () => {
    for (const ua of ROBOS_LIBERADOS) {
      const grupo = robots.split("\n\n").find((g) => g.startsWith(`User-agent: ${ua}\n`))!;
      expect(grupo).toBeTruthy();
      expect(grupo).toContain("Allow: /\n");
      expect(grupo).toContain("Disallow: /admin");
      expect(grupo).toContain("Disallow: /minha-area");
    }
    expect(robots).toContain("Sitemap: https://shadiahasan.com/sitemap.xml");
    expect(robots).not.toMatch(/Disallow: \/\s*$/m);
    expect(robots).not.toContain("Disallow: /cursos");
  });
  it("página de divulgação dos afiliados no sitemap e liberada; o painel continua bloqueado", () => {
    const xml = montarSitemap("https://shadiahasan.com", PAGINAS_FIXAS);
    expect(xml).toContain("<loc>https://shadiahasan.com/afiliados</loc>");
    expect(robots).not.toMatch(/Disallow: \/afiliados\s*$/m);
    for (const ua of ROBOS_LIBERADOS) {
      const grupo = robots.split("\n\n").find((g) => g.startsWith(`User-agent: ${ua}\n`))!;
      expect(grupo).toContain("Disallow: /afiliados/painel");
    }
    expect(robots).toContain("Disallow: /admin");
  });
  it("sitemap lista /cursos e as páginas de curso", () => {
    const xml = montarSitemap("https://shadiahasan.com", [...PAGINAS_FIXAS, ...comPreco.map((c) => ({ path: `/cursos/${c.slug}` }))]);
    expect(xml).toContain("<loc>https://shadiahasan.com/cursos</loc>");
    for (const c of comPreco) expect(xml).toContain(`<loc>https://shadiahasan.com/cursos/${c.slug}</loc>`);
  });
});
