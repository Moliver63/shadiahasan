/**
 * Dados estruturados (schema.org) que o Google lê para entender quem é o site,
 * quais cursos existem e quais perguntas ele responde. Funções puras, sem React.
 */
import { INSTAGRAM_URL, LINKEDIN_URL, LOGO_URL, SITE_NOME, SITE_URL, urlAbsoluta } from "./site";
import { textoCrp } from "../../../shared/credenciais";
import { GRADUACOES, POS_GRADUACOES, TEMAS_DE_ESTUDO } from "../../../shared/formacao";

type Json = Record<string, unknown>;

export const PESSOA_ID = `${SITE_URL}/#shadia`;

export function organizacaoSchema(): Json {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": `${SITE_URL}/#organizacao`,
    name: SITE_NOME,
    url: SITE_URL,
    logo: LOGO_URL,
    description: "Cursos online de psicologia e autoconhecimento com a psicóloga Shadia Hasan.",
    sameAs: [INSTAGRAM_URL, LINKEDIN_URL],
    founder: { "@id": PESSOA_ID },
  };
}

/** Shadia como pessoa. CRP e formação só entram quando cadastrados em shared/credenciais.ts. */
export function pessoaSchema(): Json {
  const crp = textoCrp();
  const out: Json = {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": PESSOA_ID,
    name: SITE_NOME,
    jobTitle: "Psicóloga",
    url: SITE_URL,
    image: `${SITE_URL}/midia/cursos/topo.jpg`,
    sameAs: [INSTAGRAM_URL, LINKEDIN_URL],
    worksFor: { "@id": `${SITE_URL}/#organizacao` },
  };
  const credenciais: Json[] = [];
  if (crp) {
    credenciais.push({
      "@type": "EducationalOccupationalCredential",
      credentialCategory: "Registro profissional",
      name: crp,
    });
  }
  // Graduações e pós. A pós em andamento (Neurociências, PUCRS) entra marcada como "em andamento", a pedido da Shadia,
  // sem ano de conclusão: o schema.org não tem campo de status, então o texto do nome e da descrição diz a situação.
  for (const g of GRADUACOES) {
    credenciais.push({
      "@type": "EducationalOccupationalCredential",
      credentialCategory: "Graduação",
      name: `Graduação em ${g.nome}`,
    });
  }
  for (const p of POS_GRADUACOES) {
    credenciais.push({
      "@type": "EducationalOccupationalCredential",
      credentialCategory: "Pós-graduação",
      name: `Pós-graduação em ${p.nome}${p.emAndamento ? " (em andamento)" : ""}`,
      ...(p.emAndamento ? { description: `Em andamento${p.instituicao ? `, ${p.instituicao}` : ""}.` } : {}),
    });
  }
  if (credenciais.length) out.hasCredential = credenciais;
  // alumniOf só com instituição informada: Univali (graduação) e PUCRS (pós em andamento, a pedido da Shadia).
  const nomes = [...GRADUACOES, ...POS_GRADUACOES].map((x) => x.instituicao).filter((n): n is string => !!n);
  const instituicoes = Array.from(new Set(nomes)).map((name) => ({ "@type": "CollegeOrUniversity", name }));
  if (instituicoes.length) out.alumniOf = instituicoes;
  out.knowsAbout = [...TEMAS_DE_ESTUDO];
  return out;
}

export function siteSchema(): Json {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${SITE_URL}/#site`,
    name: SITE_NOME,
    url: SITE_URL,
    inLanguage: "pt-BR",
    publisher: { "@id": `${SITE_URL}/#organizacao` },
  };
}

/** Tira HTML e espaços repetidos de um texto vindo do admin e limita o tamanho. */
export function textoLimpo(t: string | null | undefined, max = 300): string {
  const s = (t ?? "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s;
}

export function cursoSchema(c: { title: string; slug: string; description?: string | null; thumbnail?: string | null }): Json | null {
  const nome = textoLimpo(c.title, 120);
  const descricao = textoLimpo(c.description);
  // Google exige nome e descrição para o curso; sem descrição é melhor não emitir.
  if (!nome || !descricao) return null;
  const out: Json = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: nome,
    description: descricao,
    url: urlAbsoluta(`/courses/${encodeURIComponent(c.slug)}`),
    inLanguage: "pt-BR",
    provider: { "@type": "Organization", name: SITE_NOME, sameAs: SITE_URL },
  };
  if (c.thumbnail && /^https?:\/\//.test(c.thumbnail)) out.image = c.thumbnail;
  return out;
}

/** Programa (contentCollections) como Course; com preço quando está à venda. */
export function programaSchema(p: { id: number; title: string; description?: string | null; coverUrl?: string | null; priceCents?: number | null }): Json | null {
  const nome = textoLimpo(p.title, 120);
  const descricao = textoLimpo(p.description);
  if (!nome || !descricao) return null;
  const url = urlAbsoluta(`/collections/${p.id}`);
  const out: Json = {
    "@context": "https://schema.org",
    "@type": "Course",
    name: nome,
    description: descricao,
    url,
    inLanguage: "pt-BR",
    provider: { "@type": "Organization", name: SITE_NOME, sameAs: SITE_URL },
  };
  if (p.coverUrl && /^https?:\/\//.test(p.coverUrl)) out.image = p.coverUrl;
  if (typeof p.priceCents === "number" && p.priceCents > 0) {
    out.offers = {
      "@type": "Offer",
      category: "Paid",
      price: (p.priceCents / 100).toFixed(2),
      priceCurrency: "BRL",
      availability: "https://schema.org/InStock",
      url,
    };
    out.hasCourseInstance = { "@type": "CourseInstance", courseMode: "Online", courseWorkload: "PT1H" };
  }
  return out;
}

export function faqSchema(itens: { q: string; a: string }[]): Json | null {
  const validos = itens.filter((i) => i.q?.trim() && i.a?.trim());
  if (!validos.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: validos.map((i) => ({
      "@type": "Question",
      name: textoLimpo(i.q, 300),
      acceptedAnswer: { "@type": "Answer", text: textoLimpo(i.a, 1500) },
    })),
  };
}

/** Serializa para dentro de <script type="application/ld+json"> sem permitir fechar a tag. */
export function jsonLdSeguro(obj: Json): string {
  return JSON.stringify(obj).replace(/</g, "\\u003c");
}
