/**
 * afiliados/campanha.ts — campanha nacional de 12 meses: metas, escolha do prêmio, ranking e visão da equipe.
 *
 * Reaproveita cadastro, links e comissões. Venda válida = comissão `disponivel` ou `paga`
 * (paga, recebida, sem estorno no prazo de liberação) criada dentro da janela da campanha.
 * Cada pedido tem uma comissão só (asaasPaymentId único), então conta uma vez.
 * O sistema não paga nem entrega nada: guarda a escolha e o andamento para a equipe.
 */
import { sql } from "drizzle-orm";
import {
  candidatosAEquipe, CRITERIOS_EQUIPE, estadoDaCampanha, fimDaCampanha, lerConfigCampanhaGravada, metaMantida, nomeNoRanking, orcamento,
  ordenarRanking, PROXIMOS_STATUS, regrasDoResgate, situacaoDasMetas, validarConfigCampanha, validarEscolha, VERSAO_REGULAMENTO_CAMPANHA,
  type ConfigCampanha, type StatusEscolha, type TipoPremio,
} from "../../shared/campanhaAfiliados";
import { AfiliadoError, auditar, exigirSchema, linhas, transacao, type Executor } from "./base";

const CHAVE = "campanhaAfiliadosConfig";
const VALIDA = sql`m."status" IN ('disponivel', 'paga')`;

// ─── Configuração (siteSettings, com histórico) ──────────────────────────────

export async function lerConfigCampanha(): Promise<ConfigCampanha> {
  try {
    await exigirSchema();
    const [r] = await linhas<{ value: string }>(sql`SELECT "value" FROM "siteSettings" WHERE "key" = ${CHAVE}`);
    return lerConfigCampanhaGravada(r?.value);
  } catch {
    return lerConfigCampanhaGravada(null);
  }
}

export type EntradaConfigCampanha = {
  ativa: boolean;
  metaIphone: number; metaDubai: number; vagasEquipe: number;
  modeloIphone: string; custoPassagemCents: number; custoIphoneCents: number; prazoEntregaDias: number;
  /** Zera o período e conta 12 meses de agora. Só enquanto ninguém tiver escolhido prêmio. */
  reiniciarPeriodo?: boolean;
};

/**
 * Liga, desliga e ajusta. Ao ligar pela primeira vez, o período nasce de agora (12 meses).
 * Pix em lugar da passagem não existe aqui: só entra depois de parecer jurídico e valor definido.
 */
export async function gravarConfigCampanha(e: EntradaConfigCampanha, adminId: number): Promise<ConfigCampanha> {
  await exigirSchema();
  const atual = await lerConfigCampanha();
  const agora = new Date();
  let { inicio, fim } = atual;

  if (e.reiniciarPeriodo) {
    const [x] = await linhas<{ n: number }>(sql`SELECT count(*)::int AS "n" FROM "afiliadoCampanhaEscolhas"`);
    if (x.n > 0) throw new AfiliadoError("Já existem prêmios escolhidos. Não dá para reiniciar o período.", "CONFLICT");
    inicio = null; fim = null;
  }
  if (e.ativa && !inicio) {
    inicio = agora.toISOString();
    fim = fimDaCampanha(agora).toISOString();
  }
  const nova: ConfigCampanha = {
    ativa: e.ativa, inicio, fim,
    metaIphone: e.metaIphone, metaDubai: e.metaDubai, vagasEquipe: e.vagasEquipe,
    modeloIphone: e.modeloIphone.trim(), custoPassagemCents: e.custoPassagemCents, custoIphoneCents: e.custoIphoneCents,
    prazoEntregaDias: e.prazoEntregaDias,
  };
  const erro = validarConfigCampanha(nova);
  if (erro) throw new AfiliadoError(erro);

  // Meta não muda no meio da campanha se já houver escolha registrada
  if (atual.inicio && (nova.metaIphone !== atual.metaIphone || nova.metaDubai !== atual.metaDubai)) {
    const [x] = await linhas<{ n: number }>(sql`SELECT count(*)::int AS "n" FROM "afiliadoCampanhaEscolhas"`);
    if (x.n > 0) throw new AfiliadoError("Há prêmios escolhidos. Não dá para mudar as metas.", "CONFLICT");
  }
  const valor = JSON.stringify(nova);
  await transacao(async (tx) => {
    const [gravado] = await linhas<{ value: string }>(sql`SELECT "value" FROM "siteSettings" WHERE "key" = ${CHAVE} FOR UPDATE`, tx);
    if (gravado?.value === valor) return;
    await tx.execute(sql`
      INSERT INTO "siteSettings" ("key", "value", "updatedBy", "updatedAt") VALUES (${CHAVE}, ${valor}, ${adminId}, now())
      ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value", "updatedBy" = EXCLUDED."updatedBy", "updatedAt" = now()`);
    await tx.execute(sql`INSERT INTO "siteSettingsHistory" ("key", "oldValue", "newValue", "changedBy") VALUES (${CHAVE}, ${gravado?.value ?? null}, ${valor}, ${adminId})`);
    await auditar({ quem: adminId, acao: "campanha_alterada", alvoTipo: "campanha", antes: gravado?.value, depois: valor }, tx);
  });
  return nova;
}

// ─── Contagem ────────────────────────────────────────────────────────────────

function janela(c: ConfigCampanha) {
  return sql`m."criadoEm" >= (${c.inicio}::timestamptz AT TIME ZONE 'UTC') AND m."criadoEm" < (${c.fim}::timestamptz AT TIME ZONE 'UTC')`;
}

export async function vendasValidasDe(afiliadoId: number, c: ConfigCampanha, ex?: Executor): Promise<{ vendas: number; comissaoCents: number }> {
  if (!c.inicio || !c.fim) return { vendas: 0, comissaoCents: 0 };
  const [r] = await linhas<{ vendas: number; comissaoCents: number }>(sql`
    SELECT count(*)::int AS "vendas", COALESCE(SUM(m."valorCents"), 0)::int AS "comissaoCents"
      FROM "afiliadoComissoes" m WHERE m."afiliadoId" = ${afiliadoId} AND ${VALIDA} AND ${janela(c)}`, ex);
  return r ?? { vendas: 0, comissaoCents: 0 };
}

type LinhaBruta = { afiliadoId: number; nome: string; codigo: string; status: string; vendas: number; chegouEmMs: number; docsAceitos: boolean };

/** Todas as vendas válidas agrupadas por afiliado. Quem está suspenso ou bloqueado não entra no ranking. */
async function contagemPorAfiliado(c: ConfigCampanha): Promise<LinhaBruta[]> {
  if (!c.inicio || !c.fim) return [];
  return linhas<LinhaBruta>(sql`
    SELECT a."id" AS "afiliadoId", a."nome", a."codigo", a."status", count(*)::int AS "vendas",
           (extract(epoch FROM max(COALESCE(m."validaEm", m."atualizadoEm"))) * 1000)::float8 AS "chegouEmMs",
           EXISTS (SELECT 1 FROM "afiliadoVerificacoes" v WHERE v."afiliadoId" = a."id" AND v."decisao" = 'aceito') AS "docsAceitos"
      FROM "afiliadoComissoes" m JOIN "afiliados" a ON a."id" = m."afiliadoId"
     WHERE ${VALIDA} AND ${janela(c)} AND a."status" = 'ativo'
     GROUP BY a."id", a."nome", a."codigo", a."status"`);
}

async function rankingCompleto(c: ConfigCampanha) {
  const brutas = await contagemPorAfiliado(c);
  const porId = new Map(brutas.map((b) => [b.afiliadoId, b]));
  return ordenarRanking(brutas.map((b) => ({ afiliadoId: b.afiliadoId, vendas: b.vendas, chegouEmMs: Number(b.chegouEmMs) || 0 })))
    .map((r) => ({ ...r, linha: porId.get(r.afiliadoId)! }));
}

// ─── Painel do afiliado ──────────────────────────────────────────────────────

export async function painelCampanha(afiliadoId: number) {
  await exigirSchema();
  const c = await lerConfigCampanha();
  const estado = estadoDaCampanha(c);
  if (estado === "desligada") return { estado, ligada: false as const };

  const { vendas, comissaoCents } = await vendasValidasDe(afiliadoId, c);
  const [esc] = await linhas<{ tipo: TipoPremio; status: StatusEscolha; escolhidoEm: string; nota: string | null }>(sql`
    SELECT "tipo", "status", "escolhidoEm"::text AS "escolhidoEm", "nota" FROM "afiliadoCampanhaEscolhas" WHERE "afiliadoId" = ${afiliadoId}`);
  const situacao = situacaoDasMetas(vendas, esc?.tipo ?? null, c);
  const rk = await rankingCompleto(c);
  const eu = rk.find((r) => r.afiliadoId === afiliadoId);
  return {
    estado, ligada: true as const,
    periodo: { inicio: c.inicio, fim: c.fim },
    metas: { iphone: c.metaIphone, dubai: c.metaDubai },
    modeloIphone: c.modeloIphone, prazoEntregaDias: c.prazoEntregaDias, vagasEquipe: c.vagasEquipe,
    regrasVersao: VERSAO_REGULAMENTO_CAMPANHA,
    vendas, comissaoCents, situacao,
    escolha: esc ? { tipo: esc.tipo, status: esc.status, escolhidoEm: esc.escolhidoEm, nota: esc.nota, metaMantida: metaMantida(esc.tipo, vendas, c) } : null,
    regrasDoResgate: { iphone: regrasDoResgate("iphone", c), dubai: regrasDoResgate("dubai", c) },
    posicao: eu?.posicao ?? null,
    totalNoRanking: rk.length,
    top10: rk.slice(0, 10).map((r) => ({ posicao: r.posicao, nome: nomeNoRanking(r.linha.nome), vendas: r.vendas, voce: r.afiliadoId === afiliadoId })),
    criteriosEquipe: CRITERIOS_EQUIPE,
  };
}

/** Dados da página pública /afiliados. Sem ranking e sem nome de ninguém. */
export async function publicoCampanha() {
  const c = await lerConfigCampanha();
  const estado = estadoDaCampanha(c);
  if (estado === "desligada") return { ligada: false as const, estado };
  return {
    ligada: true as const, estado,
    metas: { iphone: c.metaIphone, dubai: c.metaDubai },
    vagasEquipe: c.vagasEquipe, modeloIphone: c.modeloIphone, prazoEntregaDias: c.prazoEntregaDias,
    fim: c.fim, criteriosEquipe: CRITERIOS_EQUIPE,
  };
}

// ─── Escolha do prêmio ───────────────────────────────────────────────────────

export async function escolherPremio(afiliadoId: number, tipo: TipoPremio, confirmou: boolean, regrasVersao: string) {
  await exigirSchema();
  if (!confirmou) throw new AfiliadoError("Confirme que leu as regras do resgate.");
  if (regrasVersao !== VERSAO_REGULAMENTO_CAMPANHA) throw new AfiliadoError("As regras foram atualizadas. Recarregue a página e confirme de novo.", "CONFLICT");
  const c = await lerConfigCampanha();
  const estado = estadoDaCampanha(c);

  return transacao(async (tx) => {
    // Trava o afiliado: dois cliques ao mesmo tempo viram um só
    const [a] = await linhas<{ status: string }>(sql`SELECT "status" FROM "afiliados" WHERE "id" = ${afiliadoId} FOR UPDATE`, tx);
    if (!a) throw new AfiliadoError("Afiliado não encontrado.", "NOT_FOUND");
    if (a.status !== "ativo") throw new AfiliadoError("Só afiliados ativos resgatam prêmios.", "FORBIDDEN");
    const { vendas } = await vendasValidasDe(afiliadoId, c, tx);
    const [ja] = await linhas(sql`SELECT 1 AS "x" FROM "afiliadoCampanhaEscolhas" WHERE "afiliadoId" = ${afiliadoId}`, tx);
    const v = validarEscolha(tipo, vendas, !!ja, c, estado);
    if (!v.ok) throw new AfiliadoError(v.motivo, ja ? "CONFLICT" : "PRECONDITION_FAILED");
    const meta = tipo === "iphone" ? c.metaIphone : c.metaDubai;
    await linhas(sql`
      INSERT INTO "afiliadoCampanhaEscolhas" ("afiliadoId", "tipo", "metaNaEscolha", "vendasNaEscolha", "regrasVersao")
      VALUES (${afiliadoId}, ${tipo}, ${meta}, ${vendas}, ${regrasVersao})`, tx);
    await auditar({ quem: null, acao: "premio_escolhido", alvoTipo: "afiliado", alvoId: afiliadoId, depois: { tipo, vendas, meta, regrasVersao } }, tx);
    return { tipo, vendas };
  });
}

// ─── Visão da equipe ─────────────────────────────────────────────────────────

export async function visaoAdminCampanha() {
  await exigirSchema();
  const c = await lerConfigCampanha();
  const estado = estadoDaCampanha(c);
  const rk = await rankingCompleto(c);
  const escolhas = await linhas<{ id: number; afiliadoId: number; tipo: TipoPremio; status: StatusEscolha; vendasNaEscolha: number; escolhidoEm: string; nota: string | null; nome: string; codigo: string; whatsapp: string }>(sql`
    SELECT e."id", e."afiliadoId", e."tipo", e."status", e."vendasNaEscolha", e."escolhidoEm"::text AS "escolhidoEm", e."nota", a."nome", a."codigo", a."whatsapp"
      FROM "afiliadoCampanhaEscolhas" e JOIN "afiliados" a ON a."id" = e."afiliadoId" ORDER BY e."id" DESC`);
  const vendasPor = new Map(rk.map((r) => [r.afiliadoId, r.vendas]));
  const escolheu = new Set(escolhas.filter((e) => e.status !== "cancelado").map((e) => e.afiliadoId));
  const semEscolha = rk.filter((r) => !escolheu.has(r.afiliadoId));
  const naMetaDubai = semEscolha.filter((r) => r.vendas >= c.metaDubai).length;
  const naMetaIphone = semEscolha.filter((r) => r.vendas >= c.metaIphone && r.vendas < c.metaDubai).length;
  const validas = escolhas.filter((e) => e.status !== "cancelado");
  const resumo = orcamento(c, { iphone: validas.filter((e) => e.tipo === "iphone").length, dubai: validas.filter((e) => e.tipo === "dubai").length }, naMetaDubai, naMetaIphone);
  const equipe = candidatosAEquipe(rk.map((r) => ({ ...r, elegivel: r.linha.docsAceitos && r.vendas >= 1 })), c.vagasEquipe);
  const sinaisSuspensos = await linhas<{ n: number }>(sql`
    SELECT count(DISTINCT m."afiliadoId")::int AS "n" FROM "afiliadoComissoes" m JOIN "afiliados" a ON a."id" = m."afiliadoId"
     WHERE ${VALIDA} AND ${c.inicio ? janela(c) : sql`false`} AND a."status" <> 'ativo'`).catch(() => [{ n: 0 }]);
  return {
    estado, config: c, regrasVersao: VERSAO_REGULAMENTO_CAMPANHA,
    totais: {
      afiliadosComVenda: rk.length, vendasValidas: rk.reduce((s, r) => s + r.vendas, 0),
      naMetaDeIphone: rk.filter((r) => r.vendas >= c.metaIphone).length, naMetaDeDubai: rk.filter((r) => r.vendas >= c.metaDubai).length,
      semAtivoComVenda: sinaisSuspensos[0]?.n ?? 0,
    },
    orcamento: resumo,
    escolhas: escolhas.map((e) => ({ ...e, vendasAgora: vendasPor.get(e.afiliadoId) ?? 0, metaMantida: metaMantida(e.tipo, vendasPor.get(e.afiliadoId) ?? 0, c), proximos: PROXIMOS_STATUS[e.status] })),
    ranking: rk.slice(0, 20).map((r) => ({ posicao: r.posicao, afiliadoId: r.afiliadoId, nome: r.linha.nome, codigo: r.linha.codigo, vendas: r.vendas, docsAceitos: r.linha.docsAceitos, chegouEm: new Date(r.chegouEmMs).toISOString() })),
    equipe: equipe.map((r) => ({ posicao: r.posicao, afiliadoId: r.afiliadoId, nome: r.linha.nome, vendas: r.vendas })),
  };
}

export async function mudarStatusEscolha(id: number, para: StatusEscolha, nota: string | null, adminId: number): Promise<void> {
  await exigirSchema();
  await transacao(async (tx) => {
    const [e] = await linhas<{ afiliadoId: number; status: StatusEscolha }>(sql`SELECT "afiliadoId", "status" FROM "afiliadoCampanhaEscolhas" WHERE "id" = ${id} FOR UPDATE`, tx);
    if (!e) throw new AfiliadoError("Escolha não encontrada.", "NOT_FOUND");
    if (!PROXIMOS_STATUS[e.status].includes(para)) throw new AfiliadoError("Esse passo não é permitido a partir da situação atual.", "CONFLICT");
    if (para === "confirmado") {
      const c = await lerConfigCampanha();
      const [x] = await linhas<{ tipo: TipoPremio }>(sql`SELECT "tipo" FROM "afiliadoCampanhaEscolhas" WHERE "id" = ${id}`, tx);
      const { vendas } = await vendasValidasDe(e.afiliadoId, c, tx);
      if (!metaMantida(x.tipo, vendas, c)) throw new AfiliadoError(`A contagem caiu para ${vendas} vendas e a meta deixou de valer. Cancele ou aguarde.`, "PRECONDITION_FAILED");
    }
    await linhas(sql`
      UPDATE "afiliadoCampanhaEscolhas" SET "status" = ${para}, "nota" = ${nota}, "atualizadoEm" = now(),
        "entregueEm" = CASE WHEN ${para} = 'entregue' THEN now() ELSE "entregueEm" END WHERE "id" = ${id}`, tx);
    await auditar({ quem: adminId, acao: "premio_status", alvoTipo: "afiliado", alvoId: e.afiliadoId, antes: e.status, depois: { para, nota } }, tx);
  });
}
