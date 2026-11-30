/**
 * afiliados/atribuicao.ts — clique no link do afiliado e atribuição presa à cobrança.
 *
 * Regras: vale o último clique válido dentro da janela; a atribuição é congelada
 * quando a cobrança é criada; autoindicação é bloqueada e registrada.
 * Nada aqui pode lançar para dentro do checkout.
 */
import { sql } from "drizzle-orm";
import { emailComparavel, normalizarCodigo, pareceRobo, slugDoPrograma, type MotivoBloqueio } from "../../shared/afiliados";
import { precoVendavel } from "../../shared/comercial";
import { onlyDigits } from "../../shared/br-document";
import { assinarReferencia, hashSeguro, lerConfig, lerReferencia, linhas, programaLigado } from "./base";

export type ProgramaElegivel = { id: number; title: string; slug: string; priceCents: number; description: string | null; headline: string | null; coverUrl: string | null };

/** Programas ativos, com preço e marcados como comissionados. */
export async function programasElegiveis(): Promise<ProgramaElegivel[]> {
  const cfg = await lerConfig();
  const rows = await linhas<any>(sql`SELECT * FROM "contentCollections" WHERE "isActive" = 1 AND "priceCents" IS NOT NULL ORDER BY "id"`);
  return rows
    .filter((r) => cfg.programas.includes(Number(r.id)) && precoVendavel(r.priceCents))
    .map((r) => ({
      id: Number(r.id),
      title: String(r.title),
      slug: slugDoPrograma(String(r.title)),
      priceCents: Number(r.priceCents),
      description: r.description ?? null,
      headline: r.headline ?? null,
      coverUrl: r.coverUrl ?? null,
    }));
}

export type Visita = {
  codigo: string;
  collectionId?: number | null;
  ip?: string | null;
  userAgent?: string | null;
  utm?: { source?: string | null; medium?: string | null; campaign?: string | null; content?: string | null };
};

const corta = (v: string | null | undefined, n: number) => (v ? v.slice(0, n) : null);

/**
 * Registra o clique e devolve a referência assinada. Código inválido, afiliado
 * inativo, robô ou programa desligado devolvem null (e não apagam referência anterior).
 */
export async function registrarClique(v: Visita): Promise<string | null> {
  const codigo = normalizarCodigo(v.codigo);
  if (!codigo || pareceRobo(v.userAgent) || !(await programaLigado())) return null;
  const [af] = await linhas<{ id: number; ipHash: string | null }>(sql`SELECT "id", "ipHash" FROM "afiliados" WHERE "codigo" = ${codigo} AND "status" = 'ativo'`);
  if (!af) return null;

  // Sem IP puro: só um resumo que muda a cada dia.
  const dia = new Date().toISOString().slice(0, 10);
  const visitante = hashSeguro(`${dia}|${v.ip ?? ""}|${v.userAgent ?? ""}`);
  const collectionId = v.collectionId ?? null;

  const [recente] = await linhas<{ id: number }>(sql`
    SELECT "id" FROM "afiliadoCliques"
     WHERE "afiliadoId" = ${af.id} AND "visitante" = ${visitante} AND "collectionId" IS NOT DISTINCT FROM ${collectionId}
       AND "criadoEm" > now() - interval '30 minutes'
     ORDER BY "id" DESC LIMIT 1`);
  let cliqueId = recente?.id ?? null;
  if (!cliqueId) {
    const suspeito = af.ipHash && v.ip && af.ipHash === hashSeguro(`ip|${v.ip}`) ? "ip_do_afiliado" : null;
    const [novo] = await linhas<{ id: number }>(sql`
      INSERT INTO "afiliadoCliques" ("afiliadoId", "collectionId", "visitante", "utmSource", "utmMedium", "utmCampaign", "utmContent", "suspeito")
      VALUES (${af.id}, ${collectionId}, ${visitante}, ${corta(v.utm?.source, 128)}, ${corta(v.utm?.medium, 128)}, ${corta(v.utm?.campaign, 191)}, ${corta(v.utm?.content, 191)}, ${suspeito})
      RETURNING "id"`);
    cliqueId = novo.id;
  }
  return assinarReferencia({ codigo, cliqueId: Number(cliqueId), em: Date.now() });
}

export type Comprador = { userId?: number | null; email: string; documento: string };

/**
 * Prende a referência à cobrança recém-criada. Uma por cobrança; a primeira vale.
 * Nunca lança: falha aqui não pode impedir a venda.
 */
export async function atribuirCobranca(paymentId: string, collectionId: number, token: string | null | undefined, comprador: Comprador): Promise<void> {
  try {
    if (!token || !(await programaLigado())) return;
    const ref = lerReferencia(token);
    if (!ref) return;
    const cfg = await lerConfig();
    const idade = Date.now() - ref.em;
    if (idade > cfg.janelaDias * 86_400_000 || idade < -60_000) return;
    if (!cfg.programas.includes(collectionId)) return;
    const [af] = await linhas<{ id: number; userId: number; email: string; documentoHash: string; percentualProprio: number | null; emailConta: string | null }>(sql`
      SELECT a."id", a."userId", a."email", a."documentoHash", a."percentualProprio", u."email" AS "emailConta"
        FROM "afiliados" a LEFT JOIN "users" u ON u."id" = a."userId"
       WHERE a."codigo" = ${ref.codigo} AND a."status" = 'ativo'`);
    if (!af) return;

    const emailComprador = emailComparavel(comprador.email);
    let bloqueio: MotivoBloqueio | null = null;
    if (comprador.userId && comprador.userId === af.userId) bloqueio = "mesma_conta";
    else if (emailComprador && [af.email, af.emailConta].some((e) => e && emailComparavel(e) === emailComprador)) bloqueio = "mesmo_email";
    else if (hashSeguro(`doc|${onlyDigits(comprador.documento)}`) === af.documentoHash) bloqueio = "mesmo_documento";

    await linhas(sql`
      INSERT INTO "afiliadoAtribuicoes" ("asaasPaymentId", "afiliadoId", "cliqueId", "collectionId", "percentual", "diasLiberacao", "clicadoEm", "bloqueio")
      VALUES (${paymentId}, ${af.id}, ${ref.cliqueId}, ${collectionId}, ${af.percentualProprio ?? cfg.percentual}, ${cfg.diasLiberacao}, ${new Date(ref.em).toISOString()}::timestamptz AT TIME ZONE 'UTC', ${bloqueio})
      ON CONFLICT ("asaasPaymentId") DO NOTHING`);
    if (bloqueio) console.warn(`[Afiliados] autoindicação bloqueada (${bloqueio}) na cobrança ${paymentId}`);
  } catch (e) {
    console.warn("[Afiliados] atribuição não gravada:", e instanceof Error ? e.message : e);
  }
}
