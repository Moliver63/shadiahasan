/**
 * Páginas públicas com conteúdo no HTML que o servidor entrega (e 404 de verdade).
 *
 * Problema (reauditoria de 26/12/2026): `/`, `/about`, `/faq`, `/contact`, `/pricing` e as demais
 * rotas do app devolviam a casca vazia do SPA (cerca de 8 palavras, sem H1, sem canonical) e
 * qualquer endereço inexistente respondia 200. Robôs de IA em geral não executam JavaScript.
 *
 * Solução: o servidor lê o `index.html` do build e, para cada rota pública, troca título,
 * descrição, canonical, Open Graph e Twitter, acrescenta o JSON-LD da página e coloca o texto
 * real dentro de `<div id="root">`. O React (createRoot, sem hidratar) substitui esse texto
 * quando carrega, então a tela da pessoa não muda. Rota que o app não conhece responde 404.
 *
 * A lista de rotas válidas (ROTAS_DO_APP) tem um teste que a compara com o App.tsx: rota nova
 * no app sem entrar aqui reprova o teste, em vez de virar 404 em produção.
 */
import fs from "node:fs";
import path from "node:path";
import type { Request, RequestHandler, Response } from "express";
import { FAQS_SITE } from "../shared/faqSite";
import {
  APRESENTACAO_SHADIA,
  CARREIRA_ARTISTICA,
  CRIACOES_OUTRAS,
  CRIACOES_PRINCIPAIS,
  GRADUACOES,
  POS_GRADUACOES,
  POS_RESUMO,
  TEMAS_DE_ESTUDO,
  rotuloGraduacao,
  rotuloPos,
} from "../shared/formacao";
import { textoCrp } from "../shared/credenciais";
import { faqSchema, jsonLdSeguro } from "../client/src/lib/jsonld";
import { getSEOMetaTags } from "../client/src/lib/seo-meta-tags";
import { INSTAGRAM_URL, LINKEDIN_URL, OG_IMAGE, SITE_NOME, SITE_URL } from "../client/src/lib/site";
import { brl, carregarCursos, escapar, type Curso } from "./cursosSeo";

// ---------------------------------------------------------------------------
// Rotas do app
// ---------------------------------------------------------------------------

/** Rotas abertas ao público e indexáveis (têm conteúdo próprio no HTML do servidor). */
export const ROTAS_PUBLICAS = [
  "/", "/about", "/faq", "/contact", "/pricing", "/courses", "/ebooks", "/autoavaliacao",
  "/afiliados", "/afiliados/termos", "/afiliados/campanha", "/terms", "/privacy",
];

/** Telas que existem, mas não são para a busca (login, área logada, admin, pagamento). Respondem 200 com noindex. */
export const ROTAS_RESTRITAS = [
  "/login", "/signup", "/forgot-password", "/reset-password", "/verify-email",
  "/checkout/success", "/compra/aguardando", "/compra/programa",
  "/lesson/:id", "/minha-area", "/my-courses", "/dashboard", "/dashboard/referrals", "/ebook/:id",
  "/certificates", "/profile", "/community/explore", "/community/connections", "/messages",
  "/edit-profile", "/my-subscription", "/afiliados/painel", "/certificado/:numero",
  "/admin", "/admin/:resto*",
];

/** Rotas servidas por outras rotas do Express (páginas do servidor) que o SPA também declara. */
export const ROTAS_DO_SERVIDOR = ["/diario", "/cursos", "/cursos/:curso", "/neuroplasticidade", "/presentes/diario", "/avaliacao/:token"];

/** Rotas com parâmetro que dependem do banco: curso (/courses/:slug) e programa (/collections/:id). */
export const ROTAS_COM_PARAMETRO = ["/courses/:slug", "/collections/:id"];

export const ROTAS_DO_APP = [...ROTAS_PUBLICAS, ...ROTAS_RESTRITAS, ...ROTAS_DO_SERVIDOR, ...ROTAS_COM_PARAMETRO, "/404"];

function padraoParaRegex(padrao: string): RegExp {
  const partes = padrao
    .split("/")
    .filter(Boolean)
    .map((p) => (p.endsWith("*") ? "(?:/.*)?" : p.startsWith(":") ? "/[^/]+" : `/${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
  return new RegExp(`^${partes.join("") || "/"}/?$`, "i");
}

const REGEX_ROTAS = ROTAS_DO_APP.map(padraoParaRegex);
const REGEX_RESTRITAS = ROTAS_RESTRITAS.map(padraoParaRegex);

export function limparCaminho(url: string): string {
  const p = (url.split(/[?#]/)[0] || "/").replace(/\/{2,}/g, "/");
  return p.length > 1 ? p.replace(/\/+$/, "") : p;
}

export function rotaExiste(caminho: string): boolean {
  return REGEX_ROTAS.some((r) => r.test(caminho));
}
export function rotaRestrita(caminho: string): boolean {
  return REGEX_RESTRITAS.some((r) => r.test(caminho));
}

// ---------------------------------------------------------------------------
// Conteúdo por página
// ---------------------------------------------------------------------------

export interface PaginaPublica {
  titulo: string;
  descricao: string;
  /** Caminho do canonical (padrão: o próprio caminho). */
  canonico?: string;
  corpo: string;
  /** Objetos JSON-LD a mais além do grafo fixo do index.html. */
  grafos?: unknown[];
  indexar?: boolean;
}

const li = (itens: string[]) => `<ul>${itens.map((i) => `<li>${i}</li>`).join("")}</ul>`;
const h2 = (t: string) => `<h2>${escapar(t)}</h2>`;
const p = (t: string) => `<p>${escapar(t)}</p>`;
const link = (href: string, texto: string) => `<a href="${escapar(href)}">${escapar(texto)}</a>`;
const externo = (href: string, texto: string) => `<a href="${escapar(href)}" rel="noopener" target="_blank">${escapar(texto)}</a>`;

function listaDeCursos(cursos: Curso[]): string {
  return li(
    cursos.map((c) => {
      const preco = c.priceCents ? ` ${brl(c.priceCents)}, pagamento único.` : "";
      return `${link(`/cursos/${c.slug}`, c.nome)}: ${escapar(c.v.resumo)}${escapar(preco)}`;
    }),
  );
}

function corpoHome(cursos: Curso[]): string {
  const crp = textoCrp();
  const nomes = CRIACOES_PRINCIPAIS.map((c) => c.nome).join(", ").replace(/, ([^,]*)$/, " e $1");
  return [
    `<h1>Jornada de Transformação Interior</h1>`,
    p("Programas de autoconhecimento com a psicóloga Shadia Hasan. Aulas em vídeo para assistir no seu ritmo, pelo celular ou computador."),
    crp ? p(`Psicóloga, ${crp}, com ${POS_RESUMO}.`) : "",
    p(`Criações autorais: ${nomes}.`),
    h2("Cursos"),
    listaDeCursos(cursos),
    `<p>${link("/cursos", "Ver todos os cursos")}</p>`,
    h2("Sobre Shadia Hasan"),
    p("Estou aqui para caminhar ao seu lado. Com empatia e escuta genuína, ofereço apoio individual para que você descubra seu verdadeiro potencial e construa uma vida com mais propósito."),
    p("Cada pessoa é única, e sua jornada merece atenção personalizada. Juntos, vamos criar um caminho de transformação que respeita seu ritmo e suas necessidades."),
    `<p>${link("/about", "Conheça a formação da Shadia")} · ${link("/faq", "Perguntas frequentes")} · ${link("/contact", "Contato")}</p>`,
    `<p>${externo(INSTAGRAM_URL, "Instagram")} · ${externo(LINKEDIN_URL, "LinkedIn")}</p>`,
  ].join("\n");
}

function corpoSobre(): string {
  const crp = textoCrp();
  return [
    `<h1>Sobre Shadia Hasan</h1>`,
    p("Estou aqui para caminhar ao seu lado. Com escuta genuína e apoio individual, vamos juntos descobrir seu verdadeiro potencial."),
    crp ? p(`Psicóloga registrada, ${crp}.`) : "",
    h2("Formação"),
    p(APRESENTACAO_SHADIA),
    `<h3>Graduações</h3>${li(GRADUACOES.map((g) => escapar(rotuloGraduacao(g))))}`,
    `<h3>Pós-graduações</h3>${li(
      POS_GRADUACOES.map((x) => `${escapar(rotuloPos(x))}${x.pesquisa ? `. Tema de pesquisa: ${escapar(x.pesquisa)}` : ""}`),
    )}`,
    `<h3>Temas que estuda</h3>${li(TEMAS_DE_ESTUDO.map(escapar))}`,
    h2("Criações"),
    p("Metodologias e programas autorais da Shadia Hasan."),
    li(CRIACOES_PRINCIPAIS.map((c) => `<b>${escapar(c.nome)}</b>${c.frase ? `. ${escapar(c.frase)}` : ""}`)),
    `<h3>Outras criações</h3>${li(CRIACOES_OUTRAS.map((c) => `<b>${escapar(c.nome)}</b>${c.frase ? `: ${escapar(c.frase)}` : ""}`))}`,
    p(CARREIRA_ARTISTICA),
    `<p>${link("/cursos", "Ver os cursos")} · ${link("/contact", "Contato")} · ${externo(INSTAGRAM_URL, "Instagram")} · ${externo(LINKEDIN_URL, "LinkedIn")}</p>`,
  ].join("\n");
}

function corpoFaq(): string {
  return [
    `<h1>Perguntas Frequentes</h1>`,
    p("Encontre respostas para as dúvidas mais comuns sobre nossos programas, planos e tecnologia VR."),
    ...FAQS_SITE.map(
      (g) => `<h2>${escapar(g.category)}</h2>\n` + g.questions.map((q) => `<h3>${escapar(q.q)}</h3>\n<p>${escapar(q.a)}</p>`).join("\n"),
    ),
    `<p>Ainda tem dúvidas? ${link("/contact", "Fale com a gente")}.</p>`,
  ].join("\n");
}

function corpoContato(): string {
  return [
    `<h1>Entre em Contato</h1>`,
    p("Estamos aqui para ajudar você em sua jornada de transformação. Escolha a melhor forma de contato."),
    h2("Canais"),
    li([
      `E-mail: ${link("mailto:contato@shadiahasan.com", "contato@shadiahasan.com")}`,
      `WhatsApp: ${externo("https://wa.me/5547991665536", "falar pelo WhatsApp")}`,
      `Instagram: ${externo(INSTAGRAM_URL, "@shadia_hasan")}`,
      `LinkedIn: ${externo(LINKEDIN_URL, "perfil da Shadia Hasan")}`,
    ]),
    h2("Horário de atendimento"),
    li(["Segunda a sexta: 9h às 18h", "Sábado: 9h às 13h", "Domingo: fechado", "Horário de Brasília (GMT-3)"]),
  ].join("\n");
}

function corpoPrecos(cursos: Curso[]): string {
  return [
    `<h1>Você escolhe o programa e paga uma vez só</h1>`,
    p("Cursos de psicologia e autoconhecimento da psicóloga Shadia Hasan. Cada curso é um pagamento único, sem mensalidade."),
    h2("Cursos"),
    listaDeCursos(cursos),
    p("Também é possível começar por uma aula avulsa de R$ 19,90."),
    `<p>${link("/cursos", "Ver os cursos em detalhe")} · ${link("/faq", "Perguntas frequentes")}</p>`,
  ].join("\n");
}

const RESTO: Record<string, { titulo: string; descricao: string; h1: string; texto: string }> = {
  "/courses": {
    titulo: "Programas e Cursos Online",
    descricao: getSEOMetaTags("/courses").description,
    h1: "Programas e cursos online",
    texto: "Cursos online de psicologia e autoconhecimento da psicóloga Shadia Hasan sobre pensamentos, emoções e escolhas.",
  },
  "/ebooks": {
    titulo: "E-books de psicologia e autoconhecimento",
    descricao: "E-books da psicóloga Shadia Hasan para ler no seu ritmo, sobre pensamentos, emoções e escolhas.",
    h1: "E-books de psicologia e autoconhecimento",
    texto: "E-books da psicóloga Shadia Hasan para ler no seu ritmo, sobre pensamentos, emoções e escolhas.",
  },
  "/autoavaliacao": {
    titulo: "Autoavaliação: como você se comunica quando o assunto é difícil",
    descricao: "Responda 8 situações do dia a dia e veja seu padrão de comunicação em conflitos. Leva 2 minutos e o resultado aparece na hora.",
    h1: "Como você se comunica quando o assunto é difícil?",
    texto: "São 8 situações do dia a dia: no trabalho, na família, entre amigos. Você escolhe o que mais se parece com o que você faz de verdade, não com o que gostaria de fazer. Leva 2 minutos.",
  },
  "/afiliados": {
    titulo: "Programa de afiliados",
    descricao: "Para quem cria conteúdo ou já divulga produtos digitais: indique os cursos de autoconhecimento da psicóloga Shadia Hasan e receba 20% por venda válida.",
    h1: "Indique cursos de autoconhecimento para quem já acompanha você",
    texto: "Para quem cria conteúdo ou já divulga produtos digitais: indique os cursos de autoconhecimento da psicóloga Shadia Hasan e receba 20% por venda válida. Cadastro gratuito. Os ganhos dependem das suas vendas.",
  },
  "/afiliados/termos": {
    titulo: "Termos do programa de afiliados",
    descricao: "Regras de participação, comissão, pagamento e uso de dados do programa de afiliados.",
    h1: "Termos do programa de afiliados",
    texto: "Regras de participação, comissão, pagamento e uso de dados do programa de afiliados.",
  },
  "/afiliados/campanha": {
    titulo: "Regulamento da campanha de afiliados",
    descricao: "Regras da campanha nacional de 12 meses para afiliados: metas, prêmios, ranking e validação das vendas.",
    h1: "Regulamento da campanha de afiliados",
    texto: "Regras da campanha nacional de 12 meses para afiliados: metas, prêmios, ranking e validação das vendas.",
  },
  "/terms": {
    titulo: getSEOMetaTags("/terms").title,
    descricao: getSEOMetaTags("/terms").description,
    h1: "Termos de Uso",
    texto: getSEOMetaTags("/terms").description,
  },
  "/privacy": {
    titulo: getSEOMetaTags("/privacy").title,
    descricao: getSEOMetaTags("/privacy").description,
    h1: "Política de Privacidade",
    texto: getSEOMetaTags("/privacy").description,
  },
};

/** Páginas que ficam fora do Google mesmo sendo públicas (o programa de afiliados pode estar desligado). */
const NAO_INDEXAR = new Set<string>([]);

export async function montarPagina(caminho: string, cursos?: Curso[]): Promise<PaginaPublica | null> {
  const todos = async () => cursos ?? (await carregarCursos());
  switch (caminho) {
    case "/": {
      const m = getSEOMetaTags("/");
      return { titulo: m.title, descricao: m.description, corpo: corpoHome(await todos()) };
    }
    case "/about": {
      const m = getSEOMetaTags("/about");
      return { titulo: m.title, descricao: m.description, corpo: corpoSobre() };
    }
    case "/faq": {
      const m = getSEOMetaTags("/faq");
      const ld = faqSchema(FAQS_SITE.flatMap((g) => g.questions));
      return { titulo: m.title, descricao: m.description, corpo: corpoFaq(), grafos: ld ? [ld] : [] };
    }
    case "/contact": {
      const m = getSEOMetaTags("/contact");
      return { titulo: m.title, descricao: m.description, corpo: corpoContato() };
    }
    case "/pricing": {
      const m = getSEOMetaTags("/pricing");
      return { titulo: m.title, descricao: m.description, corpo: corpoPrecos(await todos()) };
    }
  }
  const r = RESTO[caminho];
  if (r) {
    return {
      titulo: r.titulo,
      descricao: r.descricao,
      corpo: `<h1>${escapar(r.h1)}</h1>\n${p(r.texto)}\n<p>${link("/cursos", "Ver os cursos")} · ${link("/contact", "Contato")}</p>`,
      indexar: !NAO_INDEXAR.has(caminho),
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// HTML
// ---------------------------------------------------------------------------

const ESTILO_SSR =
  "max-width:760px;margin:0 auto;padding:32px 20px 64px;font-family:inherit;line-height:1.6";

/** Remove do modelo as tags que a página vai redefinir (o React-Helmet marca com data-rh). */
function limparHead(html: string): string {
  return html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(/<meta\b[^>]*\bname="(?:description|keywords|robots|twitter:title|twitter:description)"[^>]*>\s*/gi, "")
    .replace(/<meta\b[^>]*\bproperty="(?:og:title|og:description|og:url)"[^>]*>\s*/gi, "")
    .replace(/<link\b[^>]*\brel="canonical"[^>]*>\s*/gi, "");
}

export function aplicarPagina(shell: string, pg: PaginaPublica, caminho: string): string {
  const url = `${SITE_URL}${pg.canonico ?? (caminho === "/" ? "/" : caminho)}`;
  const t = escapar(pg.titulo), d = escapar(pg.descricao), u = escapar(url);
  const head = [
    `<title>${t}</title>`,
    `<meta name="description" content="${d}">`,
    `<meta name="robots" content="${pg.indexar === false ? "noindex, follow" : "index, follow, max-image-preview:large"}">`,
    `<link rel="canonical" href="${u}">`,
    `<meta property="og:title" content="${t}">`,
    `<meta property="og:description" content="${d}">`,
    `<meta property="og:url" content="${u}">`,
    `<meta name="twitter:title" content="${t}">`,
    `<meta name="twitter:description" content="${d}">`,
    ...(pg.grafos ?? []).map((g) => `<script type="application/ld+json">${jsonLdSeguro(g as any)}</script>`),
  ].join("\n    ");
  const corpo = `<main data-ssr="1" style="${ESTILO_SSR}">\n${pg.corpo}\n</main>`;
  return limparHead(shell)
    .replace("</head>", () => `    ${head}\n  </head>`)
    .replace('<div id="root"></div>', () => `<div id="root">${corpo}</div>`);
}

/** 404 com a casca do app (o React mostra a tela "página não encontrada") e noindex. */
export function aplicarNaoEncontrada(shell: string): string {
  const titulo = `Página não encontrada | ${SITE_NOME}`;
  return limparHead(shell).replace("</head>", () => `    <title>${escapar(titulo)}</title>\n    <meta name="robots" content="noindex">\n  </head>`);
}

export function aplicarRestrita(shell: string): string {
  return limparHead(shell).replace(
    "</head>",
    () => `    <title>${escapar(SITE_NOME)}</title>\n    <meta name="robots" content="noindex, nofollow">\n  </head>`,
  );
}

// ---------------------------------------------------------------------------
// Existência de curso e programa (banco)
// ---------------------------------------------------------------------------

export type Consulta = (tipo: "curso" | "programa", valor: string) => Promise<{ titulo: string; descricao: string } | null | undefined>;

/**
 * `null` = não existe; `undefined` = não deu para saber (banco fora do ar): a página segue como 200,
 * para uma falha do banco não virar 404 em página que existe.
 */
export const consultarBanco: Consulta = async (tipo, valor) => {
  try {
    const { getDb } = await import("./db");
    const db = await getDb();
    if (!db) return undefined;
    const { sql } = await import("drizzle-orm");
    const linhas = (r: any): any[] => (Array.isArray(r) ? r : r?.rows ?? []);
    if (tipo === "curso") {
      const r = linhas(await db.execute(sql`SELECT "title", "description" FROM "courses" WHERE "slug" = ${valor} AND "isPublished" = 1 LIMIT 1`));
      return r[0] ? { titulo: String(r[0].title ?? ""), descricao: String(r[0].description ?? "") } : null;
    }
    const id = Number(valor);
    if (!Number.isInteger(id)) return null;
    const r = linhas(await db.execute(sql`SELECT "title", "description" FROM "contentCollections" WHERE "id" = ${id} AND "isActive" = 1 LIMIT 1`));
    return r[0] ? { titulo: String(r[0].title ?? ""), descricao: String(r[0].description ?? "") } : null;
  } catch {
    return undefined;
  }
};

// ---------------------------------------------------------------------------
// Manipulador do Express (produção)
// ---------------------------------------------------------------------------

function lerShell(distPath: string): string | null {
  try {
    return fs.readFileSync(path.resolve(distPath, "index.html"), "utf8");
  } catch {
    return null;
  }
}

export function criarManipuladorSpa(distPath: string, consulta: Consulta = consultarBanco): RequestHandler {
  return async (req: Request, res: Response) => {
    const shell = lerShell(distPath);
    if (!shell) return void res.status(500).type("text/plain").send("Site em manutenção.");
    const caminho = limparCaminho(req.originalUrl || req.url);
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    res.type("html");

    // Arquivo com extensão que não existe, ou API sem rota: 404 simples, sem a casca do app.
    if (/\.[a-z0-9]{1,6}$/i.test(caminho) || caminho.startsWith("/api/")) {
      return void res.status(404).type("text/plain").send("Não encontrado.");
    }
    if (caminho === "/404" || !rotaExiste(caminho)) return void res.status(404).send(aplicarNaoEncontrada(shell));
    if (rotaRestrita(caminho)) return void res.status(200).send(aplicarRestrita(shell));

    const cursoM = caminho.match(/^\/courses\/([^/]+)$/i);
    const progM = caminho.match(/^\/collections\/([^/]+)$/i);
    if (cursoM || progM) {
      const slug = decodeURIComponent((cursoM ?? progM)![1]);
      const achou = await consulta(cursoM ? "curso" : "programa", slug);
      if (achou === null) return void res.status(404).send(aplicarNaoEncontrada(shell));
      const titulo = achou?.titulo ? `${achou.titulo} | ${SITE_NOME}` : getSEOMetaTags("/courses").title;
      const descricao = achou?.descricao ? achou.descricao.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 155) : getSEOMetaTags("/courses").description;
      return void res.status(200).send(
        aplicarPagina(shell, {
          titulo,
          descricao,
          corpo: `<h1>${escapar(achou?.titulo || "Curso")}</h1>\n${p(descricao)}\n<p>${link("/cursos", "Ver os cursos")}</p>`,
        }, caminho),
      );
    }

    const pg = await montarPagina(caminho);
    if (!pg) return void res.status(200).send(aplicarRestrita(shell)); // rota do app sem página pública (ex.: /diario cai aqui só se o servidor não a atendeu)
    return void res.status(200).send(aplicarPagina(shell, pg, caminho));
  };
}

export { OG_IMAGE };
