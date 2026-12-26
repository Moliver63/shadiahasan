/**
 * SEO e GEO das páginas de curso: /cursos (lista) e /cursos/<slug> (uma por curso).
 *
 * Por quê: a lista de /cursos era montada por JavaScript no navegador, então Google
 * e, principalmente, os robôs de IA (que não rodam JavaScript) viam uma página sem
 * nenhum nome de curso. Aqui o servidor entrega o HTML já com nomes, descrições,
 * preços e dados estruturados.
 *
 * De onde vêm os dados (nada inventado):
 *  - nome, descrição, aulas e duração: os mesmos textos já escritos em
 *    server/assets/paginas/cursos.html (constante CURSOS) e em shared/catalogoSugerido.ts;
 *  - título, textos de venda e PREÇO: tabela contentCollections (só leitura). Sem preço
 *    no banco, a página não mostra preço e não emite Offer.
 *  - CRP e formação: shared/credenciais.ts (formação vazia = bloco oculto).
 *
 * Não toca em pagamento, login nem banco: só SELECT. O botão de compra leva à página
 * /collections/<id>, que já tem o checkout.
 */
import { sql } from "drizzle-orm";
import { slugDoPrograma } from "../shared/afiliados";
import { CRP_SHADIA, FORMACAO_SHADIA, textoCrp } from "../shared/credenciais";
import { faqSchema, jsonLdSeguro, pessoaSchema, organizacaoSchema, textoLimpo } from "../client/src/lib/jsonld";
import { INSTAGRAM_URL, LINKEDIN_URL, OG_IMAGE, SITE_NOME, SITE_URL } from "../client/src/lib/site";

export type VitrineCurso = {
  id: number;
  titulo: RegExp;
  nome: string;
  resumo: string;
  quantidade: string;
  unidade: string;
  conteudo: string;
  /** Duração total em ISO 8601 (schema.org courseWorkload). */
  duracaoIso: string;
  imagem: string;
  largura: number;
  altura: number;
  aulas: string[];
  entrada: string;
};

/** Os quatro cursos à venda. Textos copiados de cursos.html (CURSOS); ids de produção como em catalogoSugerido.ts. */
export const VITRINE: VitrineCurso[] = [
  {
    id: 9, titulo: /pensamentos\s+autom[áa]ticos/i, nome: "Pensamentos Automáticos",
    resumo: "Identifique, compreenda e transforme padrões que sabotam a sua vida.",
    quantidade: "5", unidade: "aulas", conteudo: "1h45 de conteúdo", duracaoIso: "PT1H45M",
    imagem: "/midia/cursos/pensamentos.jpg", largura: 998, altura: 1200,
    aulas: ["Introdução", "O piloto automático da mente", "De onde vêm seus pensamentos", "Pensamentos e emoções, o que vem primeiro?", "Reprogramando a mente: como interromper padrões automáticos"],
    entrada: "Pensamentos automáticos, Introdução",
  },
  {
    id: 1, titulo: /permita-se\s+ser\s+livre/i, nome: "Jornada Permita-se SER LIVRE",
    resumo: "Uma jornada de transformação para reconexão, liberdade e a vida que você merece viver.",
    quantidade: "24", unidade: "aulas", conteudo: "6h15 de conteúdo, 7 módulos", duracaoIso: "PT6H15M",
    imagem: "/midia/cursos/livre.jpg", largura: 1200, altura: 1200,
    aulas: ["Crenças limitantes e como ressignificá-las", "A cura da criança interior", "Superar a rejeição e aceitar as emoções", "Enfrentar os medos e ressignificar o passado", "Amor próprio e relações saudáveis", "Assumir o protagonismo da própria vida"],
    entrada: "Introdução 1",
  },
  {
    id: 2, titulo: /c[óo]digo\s+interno/i, nome: "Jornada do Código Interno",
    resumo: "Uma jornada de reprogramação do subconsciente, uma semana por vez.",
    quantidade: "7", unidade: "semanas", conteudo: "1h30 de conteúdo", duracaoIso: "PT1H30M",
    imagem: "/midia/cursos/codigo.jpg", largura: 1200, altura: 1200,
    aulas: ["Consciência da prosperidade", "Segurança interior", "Mentalidade de crescimento", "Integração da nova identidade", "Abundância, receber e consolidar a nova realidade"],
    entrada: "Semana 1",
  },
  {
    id: 8, titulo: /vida\s+responde/i, nome: "A vida responde ao que você pensa",
    resumo: "Descubra o poder da sua mente para criar uma vida extraordinária.",
    quantidade: "5", unidade: "aulas", conteudo: "37 min de conteúdo", duracaoIso: "PT37M",
    imagem: "/midia/cursos/vida.jpg", largura: 1200, altura: 675,
    aulas: ["O problema não é o problema", "Pensamento cria a postura interna", "Corrigir o pensamento não é negar a realidade", "Quando você se organiza por dentro, a vida responde"],
    entrada: "A vida responde ao que você pensa",
  },
];

export type Curso = {
  v: VitrineCurso;
  id: number;
  nome: string;
  slug: string;
  headline: string | null;
  descricao: string[];
  paraQuem: string[];
  aprender: string[];
  priceCents: number | null;
  originalPriceCents: number | null;
  atualizadoEm: Date | string | null;
};

type Linha = Record<string, any>;
const linhasDe = (r: any): Linha[] => (Array.isArray(r) ? r : r?.rows ?? []);
const linhasDoTexto = (t: unknown): string[] => String(t ?? "").split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
const paragrafos = (t: unknown): string[] => String(t ?? "").split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);

/** Junta a vitrine fixa com a linha do banco (se houver). Sem linha, só os dados do código. */
export function montarCurso(v: VitrineCurso, linha: Linha | null | undefined): Curso {
  const titulo = linha && typeof linha.title === "string" && v.titulo.test(linha.title) ? linha.title.trim() : v.nome;
  const preco = (x: unknown) => (typeof x === "number" && x > 0 ? x : null);
  const priceCents = preco(linha?.priceCents);
  const original = preco(linha?.originalPriceCents);
  return {
    v,
    id: v.id,
    nome: titulo,
    slug: slugDoPrograma(titulo),
    headline: linha?.headline ? String(linha.headline).trim() : null,
    descricao: paragrafos(linha?.salesDescription),
    paraQuem: linhasDoTexto(linha?.forWhom),
    aprender: linhasDoTexto(linha?.learnings),
    priceCents,
    originalPriceCents: priceCents && original && original > priceCents ? original : null,
    atualizadoEm: linha?.updatedAt ?? null,
  };
}

/** Lê os programas ativos (só SELECT). Qualquer falha devolve a vitrine sem preço. */
export async function carregarCursos(): Promise<Curso[]> {
  let linhas: Linha[] = [];
  try {
    const db = await (await import("./db")).getDb();
    if (db) {
      try {
        linhas = linhasDe(await db.execute(sql`SELECT "id","title","headline","salesDescription","forWhom","learnings","priceCents","originalPriceCents","updatedAt" FROM "contentCollections" WHERE "isActive" = 1`));
      } catch {
        // colunas comerciais ainda não criadas: lê só o básico
        linhas = linhasDe(await db.execute(sql`SELECT "id","title","updatedAt" FROM "contentCollections" WHERE "isActive" = 1`));
      }
    }
  } catch (e) {
    console.warn("[SEO] cursos sem dados do banco:", e instanceof Error ? e.message : e);
  }
  return VITRINE.map((v) => montarCurso(v, linhas.find((l) => Number(l.id) === v.id)));
}

// ---------- textos ----------

export function escapar(s: unknown): string {
  return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

export function limitar(txt: string, max: number): string {
  const t = txt.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max - 1);
  const ate = corte.lastIndexOf(" ");
  return `${(ate > max * 0.6 ? corte.slice(0, ate) : corte).replace(/[\s,;:.]+$/, "")}…`;
}

export function brl(cents: number): string {
  return "R$ " + (cents / 100).toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+,)/g, ".");
}

export const TITULO_LISTA = "Cursos de Psicologia e Autoconhecimento | Shadia Hasan";
export const DESCRICAO_LISTA =
  "Quatro cursos online da psicóloga Shadia Hasan sobre pensamentos, emoções e escolhas. Pagamento único ou comece por uma aula de R$ 19,90.";

export function tituloCurso(c: Curso): string {
  const comMarca = `${c.nome} | curso online | ${SITE_NOME}`;
  return comMarca.length <= 60 ? comMarca : limitar(`${c.nome} | ${SITE_NOME}`, 60);
}

export function descricaoCurso(c: Curso): string {
  const h = c.headline?.trim() ?? "";
  const base = h.length > 20 ? (/[.?!]$/.test(h) ? h : `${h}.`) : c.v.resumo;
  const partes = [base, `${c.v.quantidade} ${c.v.unidade}, ${c.v.conteudo}.`, "Curso online da psicóloga Shadia Hasan."];
  if (c.priceCents) partes.push("Pagamento único.");
  return limitar(partes.join(" "), 155);
}

export const DIAS_DE_ACESSO = 7;

export const FAQ_CURSOS: { q: string; aHtml: string; aTexto: string }[] = [
  { q: "O que eu recebo pelos R$ 19,90?", aTexto: "Uma aula completa, a aula de entrada do curso que você escolher. Não é o curso inteiro.", aHtml: "Uma aula completa, a aula de entrada do curso que você escolher. Não é o curso inteiro." },
  { q: "Por quanto tempo tenho acesso ao curso completo?", aTexto: "Por 12 meses, contados da confirmação do pagamento. Quem comprou antes de 26 de dezembro de 2026 continua com acesso sem prazo.", aHtml: "Por 12 meses, contados da confirmação do pagamento. Quem comprou antes de 26 de dezembro de 2026 continua com acesso sem prazo." },
  { q: "Por quanto tempo posso assistir à aula de entrada?", aTexto: `Por ${DIAS_DE_ACESSO} dias, contados a partir da confirmação do pagamento.`, aHtml: `Por <span data-dias>${DIAS_DE_ACESSO}</span> dias, contados a partir da confirmação do pagamento.` },
  { q: "Preciso ter conta para comprar?", aTexto: "Não. Você paga primeiro e a conta é criada quando o pagamento é confirmado. Você recebe o link de acesso.", aHtml: "Não. Você paga primeiro e a conta é criada quando o pagamento é confirmado. Você recebe o link de acesso." },
  { q: "Como pago?", aTexto: "Por Pix, boleto ou cartão.", aHtml: "Por Pix, boleto ou cartão." },
  { q: "E se eu me arrepender do curso completo?", aTexto: "Você tem 7 dias, contados da confirmação do pagamento, para desistir e receber o valor de volta. Basta escrever para contato@shadiahasan.com.", aHtml: "Você tem 7 dias, contados da confirmação do pagamento, para desistir e receber o valor de volta. Basta escrever para contato@shadiahasan.com." },
  { q: "O teste renova sozinho?", aTexto: "Não. É um pagamento único, sem renovação.", aHtml: "Não. É um pagamento único, sem renovação." },
  { q: "E se eu quiser continuar depois?", aTexto: "Você pode comprar o curso completo, com pagamento único e sem mensalidade.", aHtml: "Você pode comprar o curso completo, com pagamento único e sem mensalidade." },
];

export function htmlFaq(): string {
  return FAQ_CURSOS.map((i) => `<details><summary><h3>${escapar(i.q)}</h3></summary><p>${i.aHtml}</p></details>`).join("\n    ");
}

/** Bloco "quem conduz": CRP e formação. Formação vazia não aparece. */
export function htmlCredenciais(): string {
  const crp = textoCrp(CRP_SHADIA);
  const linhas: string[] = [];
  if (crp) linhas.push(`<p class="cred"><b>Registro profissional:</b> ${escapar(crp)}</p>`);
  if (FORMACAO_SHADIA) linhas.push(`<p class="cred"><b>Formação:</b> ${escapar(FORMACAO_SHADIA)}</p>`);
  return linhas.join("\n      ");
}

// ---------- dados estruturados ----------

const urlCurso = (c: Curso) => `${SITE_URL}/cursos/${c.slug}`;

export function cursoSchemaCompleto(c: Curso): Record<string, unknown> {
  const out: Record<string, unknown> = {
    "@type": "Course",
    "@id": `${urlCurso(c)}#curso`,
    name: c.nome,
    description: textoLimpo(c.descricao.length ? c.descricao.slice(0, 2).join(" ") : c.v.resumo, 500),
    url: urlCurso(c),
    inLanguage: "pt-BR",
    image: `${SITE_URL}${c.v.imagem}`,
    provider: { "@id": `${SITE_URL}/#organizacao` },
    instructor: { "@id": `${SITE_URL}/#shadia` },
    hasCourseInstance: { "@type": "CourseInstance", courseMode: "Online", courseWorkload: c.v.duracaoIso },
  };
  if (c.priceCents) {
    out.offers = {
      "@type": "Offer",
      category: "Paid",
      price: (c.priceCents / 100).toFixed(2),
      priceCurrency: "BRL",
      availability: "https://schema.org/InStock",
      url: `${SITE_URL}/collections/${c.id}`,
    };
  }
  return out;
}

function breadcrumb(itens: { nome: string; url: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: itens.map((i, n) => ({ "@type": "ListItem", position: n + 1, name: i.nome, item: i.url })),
  };
}

export function grafoLista(cursos: Curso[]): Record<string, unknown> {
  const { "@context": _a, ...pessoa } = pessoaSchema() as any;
  const faq: any = faqSchema(FAQ_CURSOS.map((i) => ({ q: i.q, a: i.aTexto })));
  const { "@context": _b, ...perguntas } = faq;
  return {
    "@context": "https://schema.org",
    "@graph": [
      pessoa,
      {
        "@type": "ItemList",
        name: "Cursos da psicóloga Shadia Hasan",
        itemListElement: cursos.map((c, n) => ({ "@type": "ListItem", position: n + 1, url: urlCurso(c), item: cursoSchemaCompleto(c) })),
      },
      perguntas,
      breadcrumb([{ nome: "Início", url: `${SITE_URL}/` }, { nome: "Cursos", url: `${SITE_URL}/cursos` }]),
    ],
  };
}

export function grafoCurso(c: Curso): Record<string, unknown> {
  const { "@context": _a, ...pessoa } = pessoaSchema() as any;
  const { "@context": _b, ...org } = organizacaoSchema() as any;
  return {
    "@context": "https://schema.org",
    "@graph": [
      pessoa,
      org,
      cursoSchemaCompleto(c),
      // As mesmas perguntas que aparecem na página, na seção "Perguntas frequentes"
      (({ "@context": _c, ...f }: any) => f)(faqSchema(FAQ_CURSOS.map((i) => ({ q: i.q, a: i.aTexto })))),
      breadcrumb([{ nome: "Início", url: `${SITE_URL}/` }, { nome: "Cursos", url: `${SITE_URL}/cursos` }, { nome: c.nome, url: urlCurso(c) }]),
    ],
  };
}

// ---------- <head> ----------

export function metaSocial(o: { titulo: string; descricao: string; url: string; imagem?: string; tipo?: string }): string {
  const img = o.imagem ?? OG_IMAGE;
  const t = escapar(o.titulo), d = escapar(o.descricao), u = escapar(o.url), i = escapar(img);
  return [
    `<link rel="canonical" href="${u}">`,
    `<meta name="robots" content="index, follow, max-image-preview:large">`,
    `<meta property="og:type" content="${o.tipo ?? "website"}">`,
    `<meta property="og:site_name" content="${SITE_NOME}">`,
    `<meta property="og:locale" content="pt_BR">`,
    `<meta property="og:url" content="${u}">`,
    `<meta property="og:title" content="${t}">`,
    `<meta property="og:description" content="${d}">`,
    `<meta property="og:image" content="${i}">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${SITE_NOME}, psicóloga">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${t}">`,
    `<meta name="twitter:description" content="${d}">`,
    `<meta name="twitter:image" content="${i}">`,
  ].join("\n");
}

const scriptLd = (obj: unknown) => `<script type="application/ld+json">${jsonLdSeguro(obj as any)}</script>`;

/** Troca título e descrição do modelo e acrescenta canonical, Open Graph, Twitter e JSON-LD. */
export function injetarHead(html: string, o: { titulo: string; descricao: string; url: string; grafo: unknown }): string {
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapar(o.titulo)}</title>`)
    .replace(/<meta name="description"[^>]*>/, () => `<meta name="description" content="${escapar(o.descricao)}">`);
  const extra = `${metaSocial(o)}\n${scriptLd(o.grafo)}\n`;
  return out.replace("</head>", () => `${extra}</head>`);
}

// ---------- /cursos ----------

function htmlTile(c: Curso): string {
  const preco = c.priceCents
    ? `<p class="bf-sub"><b>${brl(c.priceCents)}</b>${c.originalPriceCents ? ` <s>${brl(c.originalPriceCents)}</s>` : ""} · pagamento único, sem mensalidade</p>`
    : "";
  return `<article class="tile"><div class="body"><h3><a class="tl-link" href="/cursos/${escapar(c.slug)}">${escapar(c.nome)}</a></h3>` +
    `<div class="chips"><span class="chip">${escapar(c.v.quantidade)} ${escapar(c.v.unidade)}</span><span class="chip">${escapar(c.v.conteudo)}</span></div>` +
    `<p class="desc">${escapar(c.v.resumo)}</p>${preco}` +
    `<div class="entry"><a class="btn btn-fire" href="/cursos/${escapar(c.slug)}">Ver o curso</a></div></div></article>`;
}

/** Monta o HTML final de /cursos a partir do modelo estático. */
export function paginaLista(modelo: string, cursos: Curso[]): string {
  let html = modelo
    .replace('<div class="themes" id="themes"></div>', () => `<div class="themes" id="themes">${cursos.map(htmlTile).join("")}</div>`)
    .replace("<!--FAQ_CURSOS-->", () => htmlFaq())
    .replace("<!--CREDENCIAIS-->", () => htmlCredenciais());
  return injetarHead(html, { titulo: TITULO_LISTA, descricao: DESCRICAO_LISTA, url: `${SITE_URL}/cursos`, grafo: grafoLista(cursos) });
}

// ---------- /cursos/<slug> ----------

const CSS_CURSO = `
:root{--bg:#0c090e;--bg2:#141017;--card:#1b151f;--line:rgba(255,255,255,.1);--tx:#f5efe8;--tx2:#b9adb5;--amber:#f0a26a;--grad:linear-gradient(135deg,#f2b67f 0%,#e0703a 55%,#b9471f 100%);--serif:"Cormorant Garamond",Georgia,serif;--sans:Inter,system-ui,-apple-system,"Segoe UI",sans-serif;color-scheme:dark}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.65 var(--sans);-webkit-font-smoothing:antialiased}
a{color:inherit}h1,h2,h3{font-family:var(--serif);font-weight:600;letter-spacing:-.01em;line-height:1.1;margin:0}
.wrap{max-width:1040px;margin:0 auto;padding:0 max(18px,4vw)}
header{border-bottom:1px solid var(--line)}header .wrap{display:flex;align-items:center;justify-content:space-between;gap:16px;min-height:64px}
.brand{font-family:var(--serif);font-size:22px;font-weight:700;text-decoration:none}.nav{display:flex;gap:18px;font-size:14px;color:var(--tx2)}.nav a{text-decoration:none}.nav a:hover{color:var(--tx)}
.crumbs{font-size:13px;color:var(--tx2);padding:18px 0 0}.crumbs a{text-decoration:none}.crumbs a:hover{text-decoration:underline}
.hero{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(0,.8fr);gap:40px;align-items:center;padding:28px 0 56px}
.kicker{font-size:11px;font-weight:600;letter-spacing:.22em;text-transform:uppercase;color:var(--amber)}
h1{font-size:clamp(38px,6vw,64px);margin:10px 0 16px}.lede{font-size:18px;color:#e2d8de;font-weight:300;margin:0 0 20px}
.chips{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 22px;padding:0;list-style:none}.chips li{border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:4px 13px;font-size:13px;color:var(--tx2)}
.cover{width:100%;height:auto;border-radius:16px;border:1px solid var(--line);display:block}
.preco{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin:0 0 18px}
.preco .por{font:700 34px var(--serif)}.preco s{color:var(--tx2);margin-left:8px}.preco small{display:block;color:var(--tx2);font-size:13px}
.btn{display:inline-flex;align-items:center;justify-content:center;border-radius:8px;padding:14px 26px;font:600 16px var(--sans);text-decoration:none;min-height:48px}
.btn-fire{background:var(--grad);color:#fff;box-shadow:0 8px 30px rgba(224,112,58,.3)}.btn-out{border:1px solid rgba(255,255,255,.3)}.acoes{display:flex;gap:10px;flex-wrap:wrap}
:focus-visible{outline:3px solid var(--amber);outline-offset:3px;border-radius:6px}
section.b{padding:44px 0;border-top:1px solid var(--line)}section.b h2{font-size:clamp(28px,4vw,40px);margin-bottom:16px}
section.b p{max-width:68ch;color:#e2d8de;font-weight:300;margin:0 0 14px}section.b ul{max-width:68ch;padding-left:20px;color:#e2d8de;font-weight:300}section.b li{margin:6px 0}
.cred{color:var(--tx2);font-size:15px;margin:4px 0}.care{background:var(--bg2);border:1px solid var(--line);border-radius:12px;padding:16px 18px;color:var(--tx2);font-size:14px;max-width:68ch}
.outros{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;padding:0;list-style:none}.outros a{display:block;background:var(--card);border:1px solid var(--line);border-radius:12px;padding:14px 16px;text-decoration:none}.outros a:hover{border-color:rgba(240,162,106,.4)}
footer{border-top:1px solid var(--line);padding:26px 0;color:var(--tx2);font-size:14px}
@media(max-width:760px){.hero{grid-template-columns:1fr}.nav{display:none}}
`;

function htmlLista(itens: string[]): string {
  return `<ul>${itens.map((i) => `<li>${escapar(i)}</li>`).join("")}</ul>`;
}

export function paginaCurso(c: Curso, todos: Curso[], extras: { scriptAtribuicao?: string } = {}): string {
  const url = urlCurso(c);
  const titulo = tituloCurso(c);
  const descricao = descricaoCurso(c);
  const sobre = c.descricao.length ? c.descricao.map((p) => `<p>${escapar(p)}</p>`).join("") : `<p>${escapar(c.v.resumo)}</p>`;
  const conteudo = c.aprender.length ? htmlLista(c.aprender) : htmlLista(c.v.aulas);
  const preco = c.priceCents
    ? `<div class="preco"><span class="por">${brl(c.priceCents)}</span>${c.originalPriceCents ? `<s>${brl(c.originalPriceCents)}</s>` : ""}<small>Pagamento único, sem mensalidade. Pix, boleto ou cartão.</small><small class="prazo-acesso"><b>Acesso por 12 meses</b>, contados da confirmação do pagamento.</small></div>`
    : "";
  const cred = htmlCredenciais();
  const outros = todos.filter((o) => o.id !== c.id).map((o) => `<li><a href="/cursos/${escapar(o.slug)}"><b>${escapar(o.nome)}</b><br><small>${escapar(o.v.quantidade)} ${escapar(o.v.unidade)}</small></a></li>`).join("");
  const corpo = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title></title>
<meta name="description" content="">
<link rel="icon" href="/favicon-32x32.png">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&family=Inter:wght@300;400;600&display=swap">
<style>${CSS_CURSO}</style>
</head>
<body>
<header><div class="wrap"><a class="brand" href="/">Shadia Hasan</a><nav class="nav" aria-label="Principal"><a href="/cursos">Cursos</a><a href="/about">Sobre</a><a href="/faq">Perguntas</a><a href="/contact">Contato</a></nav></div></header>
<main class="wrap">
  <nav class="crumbs" aria-label="Você está em"><a href="/">Início</a> › <a href="/cursos">Cursos</a> › <span>${escapar(c.nome)}</span></nav>
  <section class="hero">
    <div>
      <p class="kicker">Curso online da psicóloga Shadia Hasan</p>
      <h1>${escapar(c.nome)}</h1>
      <p class="lede">${escapar(c.headline ?? c.v.resumo)}</p>
      <ul class="chips"><li>${escapar(c.v.quantidade)} ${escapar(c.v.unidade)}</li><li>${escapar(c.v.conteudo)}</li><li>Online, no seu ritmo</li></ul>
      ${preco}
      <div class="acoes"><a class="btn btn-fire" href="/collections/${c.id}">Comprar o curso completo</a><a class="btn btn-out" href="/?comprar=${escapar(c.slug)}#experimente-uma-aula">Testar uma aula por R$&nbsp;19,90</a></div>
    </div>
    <img class="cover" src="${escapar(c.v.imagem)}" width="${c.v.largura}" height="${c.v.altura}" alt="Capa do curso ${escapar(c.nome)}">
  </section>
  <section class="b"><h2>Sobre o curso</h2>${sobre}</section>
  ${c.paraQuem.length ? `<section class="b"><h2>Para quem é</h2>${htmlLista(c.paraQuem)}</section>` : ""}
  <section class="b"><h2>O que você vai ver</h2>${conteudo}<p>Aula de entrada: ${escapar(c.v.entrada)}.</p></section>
  <section class="b"><h2>Perguntas frequentes</h2>${FAQ_CURSOS.map((i) => `<h3>${escapar(i.q)}</h3><p>${i.aHtml}</p>`).join("")}</section>
  <section class="b"><h2>Quem conduz</h2><p><b>Shadia Hasan</b>, psicóloga.</p>
      ${cred}
      <p><a href="/about">Conheça a Shadia</a></p></section>
  <section class="b"><h2>Com cuidado</h2><div class="care">Os cursos são conteúdo educativo e de desenvolvimento pessoal. Não substituem acompanhamento médico ou psicológico, e os resultados variam de pessoa para pessoa.</div></section>
  <section class="b"><h2>Outros cursos</h2><ul class="outros">${outros}</ul></section>
</main>
<footer><div class="wrap">Shadia Hasan · <a href="/terms">Termos</a> · <a href="/privacy">Privacidade</a> · <a href="${INSTAGRAM_URL}" rel="noopener">Instagram</a> · <a href="${LINKEDIN_URL}" rel="noopener">LinkedIn</a></div></footer>
${extras.scriptAtribuicao ?? ""}
</body>
</html>`;
  return injetarHead(corpo, { titulo, descricao, url, grafo: grafoCurso(c) });
}

/** Acha o curso pelo slug do banco ou pelo slug do nome da vitrine (links antigos do /cursos). */
export function acharPorSlug(cursos: Curso[], slug: string): { curso: Curso; canonico: boolean } | null {
  const s = slug.toLowerCase();
  const direto = cursos.find((c) => c.slug === s);
  if (direto) return { curso: direto, canonico: true };
  const alt = cursos.find((c) => slugDoPrograma(c.v.nome) === s || String(c.id) === s);
  return alt ? { curso: alt, canonico: false } : null;
}
