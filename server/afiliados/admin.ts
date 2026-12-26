/**
 * afiliados/admin.ts — visão da equipe: afiliados, saques, alertas, materiais,
 * relatórios e auditoria. Toda ação que muda algo é registrada.
 */
import { sql } from "drizzle-orm";
import { paraCsv, ROTULO_BLOQUEIO, ROTULO_COMISSAO, type MotivoBloqueio, type StatusComissao, type TipoMaterial } from "../../shared/afiliados";
import { AfiliadoError, auditar, decifrar, exigirSchema, gravarConfig, historicoDeRegras, lerConfig, linhas, segredoConfigurado, transacao } from "./base";
import { CONFIG_PADRAO, diferencasDeRegras, LIMITES, type ConfigAfiliados } from "../../shared/afiliados";
import { iaConfigurada } from "./documentosIA";
import { estadoDoPagamento } from "./pagamento";

const VALIDAS = sql`("status" NOT IN ('cancelada', 'estornada'))`;

export async function visaoGeral() {
  await exigirSchema();
  const [t] = await linhas<{ receitaCents: number; vendas: number; pendentesCents: number }>(sql`
    SELECT COALESCE(SUM("baseCents") FILTER (WHERE ${VALIDAS}), 0)::int AS "receitaCents",
           count(*) FILTER (WHERE ${VALIDAS})::int AS "vendas",
           COALESCE(SUM("valorCents") FILTER (WHERE "status" IN ('pendente', 'aprovada')), 0)::int AS "pendentesCents"
      FROM "afiliadoComissoes"`);
  const [x] = await linhas<{ saldoCents: number; pagasCents: number }>(sql`
    SELECT COALESCE(SUM("valorCents"), 0)::int AS "saldoCents",
           COALESCE(-SUM("valorCents") FILTER (WHERE "tipo" = 'pagamento'), 0)::int AS "pagasCents"
      FROM "afiliadoExtrato"`);
  const [a] = await linhas<{ ativos: number; aguardando: number }>(sql`
    SELECT count(*) FILTER (WHERE "status" = 'ativo')::int AS "ativos", count(*) FILTER (WHERE "status" = 'pendente')::int AS "aguardando" FROM "afiliados"`);
  const [s] = await linhas<{ saques: number }>(sql`SELECT count(*) FILTER (WHERE "status" IN ('solicitado', 'aprovado'))::int AS "saques" FROM "afiliadoSaques"`);
  const [docs] = await linhas<{ n: number }>(sql`SELECT count(*)::int AS "n" FROM "afiliadoVerificacoes" WHERE "decisao" IS NULL AND "apagadoEm" IS NULL`);
  const cursos = await linhas<{ titulo: string; vendas: number; receitaCents: number }>(sql`
    SELECT COALESCE(c."title", 'Programa removido') AS "titulo", count(*)::int AS "vendas", SUM(m."baseCents")::int AS "receitaCents"
      FROM "afiliadoComissoes" m LEFT JOIN "contentCollections" c ON c."id" = m."collectionId"
     WHERE m."status" NOT IN ('cancelada', 'estornada') GROUP BY c."title" ORDER BY 2 DESC, 3 DESC`);
  return {
    ...t, saldoCents: x.saldoCents, pagasCents: x.pagasCents, ativos: a.ativos, aguardando: a.aguardando, saquesAbertos: s.saques,
    cursos, segredoConfigurado: segredoConfigurado(), iaConfigurada: iaConfigurada(), documentosAbertos: docs.n, alertas: await alertas(),
  };
}

export type Alerta = { tipo: string; texto: string; afiliadoId: number; codigo: string; paymentId?: string };

/** Sinais para olhar. Nenhum bloqueia ninguém sozinho (a autoindicação já não gera comissão). */
export async function alertas(): Promise<Alerta[]> {
  await exigirSchema();
  const out: Alerta[] = [];
  const bloqueios = await linhas<any>(sql`
    SELECT t."afiliadoId", a."codigo", a."nome", t."bloqueio", t."asaasPaymentId" FROM "afiliadoAtribuicoes" t JOIN "afiliados" a ON a."id" = t."afiliadoId"
     WHERE t."bloqueio" IS NOT NULL AND t."criadoEm" > now() - interval '90 days' ORDER BY t."id" DESC LIMIT 30`);
  for (const b of bloqueios) out.push({ tipo: "autoindicacao", afiliadoId: b.afiliadoId, codigo: b.codigo, paymentId: b.asaasPaymentId, texto: `${b.nome}: ${ROTULO_BLOQUEIO[b.bloqueio as MotivoBloqueio] ?? b.bloqueio} (sem comissão)` });
  const incertos = await linhas<any>(sql`
    SELECT t."afiliadoId", a."codigo", a."nome", t."asaasPaymentId" FROM "afiliadoAtribuicoes" t JOIN "afiliados" a ON a."id" = t."afiliadoId"
     WHERE t."estornoIncerto" = 1 AND t."desfeita" IS NULL LIMIT 30`);
  for (const b of incertos) out.push({ tipo: "estorno_incerto", afiliadoId: b.afiliadoId, codigo: b.codigo, paymentId: b.asaasPaymentId, texto: `${b.nome}: estorno parcial sem valor informado. A comissão está retida.` });
  const ips = await linhas<any>(sql`
    SELECT c."afiliadoId", a."codigo", a."nome", count(*)::int AS "n" FROM "afiliadoCliques" c JOIN "afiliados" a ON a."id" = c."afiliadoId"
     WHERE c."suspeito" IS NOT NULL AND c."criadoEm" > now() - interval '30 days' GROUP BY 1, 2, 3 LIMIT 30`);
  for (const b of ips) out.push({ tipo: "ip_do_afiliado", afiliadoId: b.afiliadoId, codigo: b.codigo, texto: `${b.nome}: ${b.n} visita(s) da mesma rede usada no cadastro` });
  const volume = await linhas<any>(sql`
    SELECT c."afiliadoId", a."codigo", a."nome", count(*)::int AS "n" FROM "afiliadoCliques" c JOIN "afiliados" a ON a."id" = c."afiliadoId"
     WHERE c."criadoEm" > now() - interval '24 hours' GROUP BY c."visitante", 1, 2, 3 HAVING count(*) >= 5 LIMIT 30`);
  for (const b of volume) out.push({ tipo: "cliques_repetidos", afiliadoId: b.afiliadoId, codigo: b.codigo, texto: `${b.nome}: ${b.n} cliques do mesmo aparelho em 24 h` });
  const estornos = await linhas<any>(sql`
    SELECT m."afiliadoId", a."codigo", a."nome", count(*)::int AS "total", count(*) FILTER (WHERE m."status" IN ('cancelada', 'estornada'))::int AS "desfeitas"
      FROM "afiliadoComissoes" m JOIN "afiliados" a ON a."id" = m."afiliadoId" GROUP BY 1, 2, 3
    HAVING count(*) >= 3 AND count(*) FILTER (WHERE m."status" IN ('cancelada', 'estornada')) * 3 >= count(*)`);
  for (const b of estornos) out.push({ tipo: "muitos_estornos", afiliadoId: b.afiliadoId, codigo: b.codigo, texto: `${b.nome}: ${b.desfeitas} de ${b.total} vendas desfeitas` });
  return out;
}

/** Lista ordenada por receita: é também o ranking interno. */
export async function listarAfiliados() {
  await exigirSchema();
  return linhas<{
    id: number; codigo: string; status: "pendente" | "ativo" | "suspenso" | "bloqueado"; motivoStatus: string | null; nome: string; email: string; whatsapp: string;
    documentoFinal: string; redes: string | null; origem: string | null; percentualProprio: number | null; documentos: string | null; documentosAceitos: boolean; pixSituacao: string; pixTipo: string | null; pixFinal: string | null; criadoEm: string; vendas: number; receitaCents: number; saldoCents: number; cliques30d: number;
  }>(sql`
    SELECT a."id", a."codigo", a."status", a."motivoStatus", a."nome", a."email", a."whatsapp", a."documentoFinal", a."redes", a."origem", a."percentualProprio", a."criadoEm"::text AS "criadoEm",
      (SELECT count(*)::int FROM "afiliadoComissoes" m WHERE m."afiliadoId" = a."id" AND m."status" NOT IN ('cancelada', 'estornada')) AS "vendas",
      (SELECT COALESCE(SUM(m."baseCents"), 0)::int FROM "afiliadoComissoes" m WHERE m."afiliadoId" = a."id" AND m."status" NOT IN ('cancelada', 'estornada')) AS "receitaCents",
      (SELECT COALESCE(SUM(e."valorCents"), 0)::int FROM "afiliadoExtrato" e WHERE e."afiliadoId" = a."id") AS "saldoCents",
      (SELECT count(*)::int FROM "afiliadoCliques" c WHERE c."afiliadoId" = a."id" AND c."criadoEm" > now() - interval '30 days') AS "cliques30d",
      (SELECT COALESCE(v."decisao", CASE WHEN v."apagadoEm" IS NULL THEN v."situacao" END) FROM "afiliadoVerificacoes" v WHERE v."afiliadoId" = a."id" ORDER BY v."id" DESC LIMIT 1) AS "documentos",
      EXISTS (SELECT 1 FROM "afiliadoVerificacoes" v WHERE v."afiliadoId" = a."id" AND v."decisao" = 'aceito') AS "documentosAceitos",
      (SELECT CASE WHEN p."confereDocumento" = 1 THEN 'confere' WHEN p."titularConfirmadoEm" IS NOT NULL THEN 'confirmado' ELSE 'a_confirmar' END FROM "afiliadoDadosPagamento" p WHERE p."afiliadoId" = a."id") AS "pixSituacao",
      (SELECT p."tipoChave" FROM "afiliadoDadosPagamento" p WHERE p."afiliadoId" = a."id") AS "pixTipo",
      (SELECT p."chaveFinal" FROM "afiliadoDadosPagamento" p WHERE p."afiliadoId" = a."id") AS "pixFinal"
    FROM "afiliados" a ORDER BY "receitaCents" DESC, "vendas" DESC, a."id" ASC`);
}

export async function vendasDoAfiliado(afiliadoId: number) {
  await exigirSchema();
  return linhas<{ id: number; asaasPaymentId: string; criadoEm: string; curso: string | null; baseCents: number; percentual: number; valorCents: number; status: StatusComissao; motivo: string | null; liberaEm: string }>(sql`
    SELECT m."id", m."asaasPaymentId", m."criadoEm"::text AS "criadoEm", c."title" AS "curso", m."baseCents", m."percentual", m."valorCents", m."status", m."motivo", m."liberaEm"::text AS "liberaEm"
      FROM "afiliadoComissoes" m LEFT JOIN "contentCollections" c ON c."id" = m."collectionId"
     WHERE m."afiliadoId" = ${afiliadoId} ORDER BY m."criadoEm" DESC LIMIT 200`);
}

export type StatusAfiliado = "ativo" | "suspenso" | "bloqueado";

export async function mudarStatus(afiliadoId: number, status: StatusAfiliado, motivo: string | null, adminId: number): Promise<void> {
  await exigirSchema();
  const texto = motivo?.trim().slice(0, 300) || null;
  if (status !== "ativo" && !texto) throw new AfiliadoError("Escreva o motivo.");
  const aprovado = await transacao(async (tx) => {
    const [a] = await linhas<{ status: string; email: string; nome: string; aprovadoEm: string | null }>(
      sql`SELECT "status", "email", "nome", "aprovadoEm"::text AS "aprovadoEm" FROM "afiliados" WHERE "id" = ${afiliadoId} FOR UPDATE`, tx);
    if (!a) throw new AfiliadoError("Afiliado não encontrado.", "NOT_FOUND");
    // A conta pode ser aprovada sem documentos. Eles só são exigidos para PAGAR (afiliados/pagamento.ts).
    const docs = status === "ativo" ? await estadoDoPagamento(afiliadoId, tx) : null;
    await linhas(sql`UPDATE "afiliados" SET "status" = ${status}, "motivoStatus" = ${texto},
      "aprovadoEm" = CASE WHEN ${status} = 'ativo' THEN COALESCE("aprovadoEm", now()) ELSE "aprovadoEm" END WHERE "id" = ${afiliadoId}`, tx);
    if (status !== "ativo") {
      // Pedidos abertos deixam de valer; as comissões ficam retidas no saldo
      const r = await linhas<{ id: number }>(sql`UPDATE "afiliadoSaques" SET "status" = 'recusado', "motivo" = 'Cadastro suspenso ou bloqueado.'
        WHERE "afiliadoId" = ${afiliadoId} AND "status" = 'solicitado' RETURNING "id"`, tx);
      for (const s of r) await linhas(sql`UPDATE "afiliadoComissoes" SET "saqueId" = NULL WHERE "saqueId" = ${s.id}`, tx);
    }
    await auditar({ quem: adminId, acao: `afiliado_${status}`, alvoTipo: "afiliado", alvoId: afiliadoId, antes: a.status, depois: `${texto ?? status}${docs && !docs.documentosOk ? " | documentos pendentes (pagamento retido até a aprovação)" : ""}` }, tx);
    return status === "ativo" && !a.aprovadoEm ? { ...a, docsOk: docs?.documentosOk === true } : null;
  });
  if (aprovado) {
    try {
      const { enviarEmail } = await import("../_core/email");
      const L = await import("../_core/emailLayout");
      await enviarEmail({
        departamento: "atendimento", para: aprovado.email, assunto: "Seu cadastro de afiliado foi aprovado",
        html: L.layoutEmail({
          departamento: "atendimento", preheader: "Seus links já estão disponíveis", titulo: "Cadastro aprovado",
          corpo: L.p(L.saudacao(aprovado.nome)) + L.p("Sua conta está aprovada e seu link já funciona.") + (aprovado.docsOk ? "" : L.p("Para receber suas comissões, envie seus documentos (CNH ou RG, CPF e comprovante de endereço) no painel do afiliado e cadastre uma chave Pix no seu CPF.")) + L.botao("Abrir meu painel", `${L.siteUrl()}/afiliados/painel`),
          motivo: "Você recebeu este e-mail porque se cadastrou no programa de afiliados.",
        }),
      });
    } catch (e) {
      console.warn("[Afiliados] aviso de aprovação não enviado:", e instanceof Error ? e.message : e);
    }
  }
}

export async function definirPercentual(afiliadoId: number, percentual: number | null, adminId: number): Promise<void> {
  await exigirSchema();
  if (percentual !== null && (!Number.isInteger(percentual) || percentual < 1 || percentual > 50)) throw new AfiliadoError("A comissão precisa ficar entre 1% e 50%.");
  const [a] = await linhas<{ percentualProprio: number | null }>(sql`SELECT "percentualProprio" FROM "afiliados" WHERE "id" = ${afiliadoId}`);
  if (!a) throw new AfiliadoError("Afiliado não encontrado.", "NOT_FOUND");
  await linhas(sql`UPDATE "afiliados" SET "percentualProprio" = ${percentual} WHERE "id" = ${afiliadoId}`);
  await auditar({ quem: adminId, acao: "percentual_alterado", alvoTipo: "afiliado", alvoId: afiliadoId, antes: a.percentualProprio, depois: percentual ?? "padrão" });
}

export async function listarSaques() {
  await exigirSchema();
  return linhas<{
    id: number; afiliadoId: number; nome: string; codigo: string; statusAfiliado: string; valorCents: number; status: string; pedidoEm: string; pagoEm: string | null;
    comprovante: string | null; motivo: string | null; tipoChave: string | null; chaveFinal: string | null; titular: string | null; itens: number; saldoCents: number; documentosAceitos: boolean; pixSituacao: string | null;
  }>(sql`
    SELECT s."id", s."afiliadoId", a."nome", a."codigo", a."status" AS "statusAfiliado", s."valorCents", s."status", s."pedidoEm"::text AS "pedidoEm",
           s."pagoEm"::text AS "pagoEm", s."comprovante", s."motivo", p."tipoChave", p."chaveFinal", p."titular",
           (SELECT count(*)::int FROM "afiliadoComissoes" m WHERE m."saqueId" = s."id") AS "itens",
           (SELECT COALESCE(SUM(e."valorCents"), 0)::int FROM "afiliadoExtrato" e WHERE e."afiliadoId" = s."afiliadoId") AS "saldoCents",
           EXISTS (SELECT 1 FROM "afiliadoVerificacoes" v WHERE v."afiliadoId" = s."afiliadoId" AND v."decisao" = 'aceito') AS "documentosAceitos",
           CASE WHEN p."afiliadoId" IS NULL THEN NULL WHEN p."confereDocumento" = 1 THEN 'confere' WHEN p."titularConfirmadoEm" IS NOT NULL THEN 'confirmado' ELSE 'a_confirmar' END AS "pixSituacao"
      FROM "afiliadoSaques" s JOIN "afiliados" a ON a."id" = s."afiliadoId"
      LEFT JOIN "afiliadoDadosPagamento" p ON p."afiliadoId" = s."afiliadoId"
     ORDER BY (s."status" IN ('solicitado', 'aprovado')) DESC, s."id" DESC LIMIT 100`);
}

/** Chave e documento completos, só para um saque aprovado. Cada consulta fica na auditoria. */
export async function revelarPagamento(saqueId: number, adminId: number): Promise<{ chave: string; titular: string; documento: string }> {
  await exigirSchema();
  const [s] = await linhas<{ afiliadoId: number; chaveCifrada: string; titular: string; documentoCifrado: string }>(sql`
    SELECT s."afiliadoId", p."chaveCifrada", p."titular", a."documentoCifrado" FROM "afiliadoSaques" s
      JOIN "afiliados" a ON a."id" = s."afiliadoId" JOIN "afiliadoDadosPagamento" p ON p."afiliadoId" = s."afiliadoId"
     WHERE s."id" = ${saqueId} AND s."status" = 'aprovado'`);
  if (!s) throw new AfiliadoError("Os dados só aparecem em pedido aprovado.", "PRECONDITION_FAILED");
  await auditar({ quem: adminId, acao: "pix_consultado", alvoTipo: "saque", alvoId: saqueId });
  return { chave: decifrar(s.chaveCifrada), titular: s.titular, documento: decifrar(s.documentoCifrado) };
}

export type Material = { id?: number; collectionId: number | null; tipo: TipoMaterial; titulo: string; texto: string | null; url: string | null; ativo: boolean };

export async function listarMateriais() {
  await exigirSchema();
  return linhas<{ id: number; collectionId: number | null; tipo: TipoMaterial; titulo: string; texto: string | null; url: string | null; ativo: number }>(sql`SELECT "id", "collectionId", "tipo", "titulo", "texto", "url", "ativo" FROM "afiliadoMateriais" ORDER BY "id" DESC`);
}

export async function salvarMaterial(m: Material, adminId: number): Promise<void> {
  await exigirSchema();
  const titulo = m.titulo.trim().slice(0, 160);
  const texto = m.texto?.trim() || null;
  const url = m.url?.trim() || null;
  if (!titulo) throw new AfiliadoError("Dê um título ao material.");
  if (!texto && !url) throw new AfiliadoError("Informe o texto ou o link do arquivo.");
  if (url && !/^https:\/\/[^\s]+$/i.test(url)) throw new AfiliadoError("O link do arquivo precisa começar com https://");
  if (m.id) {
    const r = await linhas(sql`UPDATE "afiliadoMateriais" SET "collectionId" = ${m.collectionId}, "tipo" = ${m.tipo}, "titulo" = ${titulo}, "texto" = ${texto}, "url" = ${url}, "ativo" = ${m.ativo ? 1 : 0}, "atualizadoEm" = now() WHERE "id" = ${m.id} RETURNING "id"`);
    if (!r.length) throw new AfiliadoError("Material não encontrado.", "NOT_FOUND");
  } else {
    await linhas(sql`INSERT INTO "afiliadoMateriais" ("collectionId", "tipo", "titulo", "texto", "url", "ativo") VALUES (${m.collectionId}, ${m.tipo}, ${titulo}, ${texto}, ${url}, ${m.ativo ? 1 : 0})`);
  }
  await auditar({ quem: adminId, acao: m.id ? "material_editado" : "material_criado", alvoTipo: "material", alvoId: m.id ?? null, depois: titulo });
}

export async function excluirMaterial(id: number, adminId: number): Promise<void> {
  await exigirSchema();
  await linhas(sql`DELETE FROM "afiliadoMateriais" WHERE "id" = ${id}`);
  await auditar({ quem: adminId, acao: "material_excluido", alvoTipo: "material", alvoId: id });
}

export async function listarAuditoria() {
  await exigirSchema();
  return linhas<{ id: number; acao: string; alvoTipo: string; alvoId: number | null; antes: string | null; depois: string | null; em: string; quem: string | null }>(sql`
    SELECT h."id", h."acao", h."alvoTipo", h."alvoId", h."antes", h."depois", h."em"::text AS "em", u."name" AS "quem"
      FROM "afiliadoAuditoria" h LEFT JOIN "users" u ON u."id" = h."quemUserId" ORDER BY h."id" DESC LIMIT 300`);
}

export type Relatorio = "vendas" | "pagamentos";

const reais = (c: number) => (c / 100).toFixed(2).replace(".", ",");

export async function relatorio(tipo: Relatorio, de: string, ate: string, adminId: number): Promise<string> {
  await exigirSchema();
  await auditar({ quem: adminId, acao: "relatorio_exportado", alvoTipo: "relatorio", depois: `${tipo} ${de} a ${ate}` });
  if (tipo === "vendas") {
    const r = await linhas<any>(sql`
      SELECT to_char(m."criadoEm" - interval '3 hours', 'YYYY-MM-DD HH24:MI') AS "data", a."codigo", a."nome", c."title" AS "curso", m."asaasPaymentId",
             m."baseCents", m."percentual", m."valorCents", m."status"
        FROM "afiliadoComissoes" m JOIN "afiliados" a ON a."id" = m."afiliadoId" LEFT JOIN "contentCollections" c ON c."id" = m."collectionId"
       WHERE (m."criadoEm" - interval '3 hours')::date BETWEEN ${de}::date AND ${ate}::date ORDER BY m."criadoEm"`);
    return paraCsv(["Data", "Código", "Afiliado", "Curso", "Cobrança Asaas", "Base (R$)", "Comissão (%)", "Comissão (R$)", "Situação"],
      r.map((x) => [x.data, x.codigo, x.nome, x.curso, x.asaasPaymentId, reais(x.baseCents), x.percentual, reais(x.valorCents), ROTULO_COMISSAO[x.status as StatusComissao] ?? x.status]));
  }
  const r = await linhas<any>(sql`
    SELECT to_char(s."pagoEm" - interval '3 hours', 'YYYY-MM-DD HH24:MI') AS "data", a."codigo", a."nome", s."valorCents", s."comprovante"
      FROM "afiliadoSaques" s JOIN "afiliados" a ON a."id" = s."afiliadoId"
     WHERE s."status" = 'pago' AND (s."pagoEm" - interval '3 hours')::date BETWEEN ${de}::date AND ${ate}::date ORDER BY s."pagoEm"`);
  return paraCsv(["Data", "Código", "Afiliado", "Valor (R$)", "Comprovante"], r.map((x) => [x.data, x.codigo, x.nome, reais(x.valorCents), x.comprovante]));
}

export async function configAdmin() {
  const programas = await linhas<{ id: number; title: string }>(sql`SELECT "id", "title" FROM "contentCollections" ORDER BY "id"`);
  return { config: await lerConfig(), segredoConfigurado: segredoConfigurado(), programas };
}

// ─── Aba "Comissão": regras que mexem no bolso do afiliado ───────────────────

export type EntradaComissao = Pick<ConfigAfiliados, "percentual" | "diasLiberacao" | "diaPagamento" | "saqueMinimoCents">;

/**
 * Valores atuais, desde quando valem e histórico (quem mudou, quando, antes e depois).
 * "Vigente desde" é a data da última mudança dessas regras; sem histórico, é o padrão de fábrica.
 */
export async function comissaoAdmin() {
  const config = await lerConfig();
  const historico = await historicoDeRegras(100);
  const mudancas = historico
    .map((h) => ({ ...h, diferencas: diferencasDeRegras(h.antes ?? CONFIG_PADRAO, h.depois) }))
    .filter((h) => h.diferencas.length > 0);
  return {
    config: { percentual: config.percentual, diasLiberacao: config.diasLiberacao, diaPagamento: config.diaPagamento, saqueMinimoCents: config.saqueMinimoCents, janelaDias: config.janelaDias },
    vigenteDesde: mudancas[0]?.em ?? null,
    limites: { percentual: LIMITES.percentual, diasLiberacao: LIMITES.diasLiberacao, diaPagamento: LIMITES.diaPagamento, saqueMinimoCents: LIMITES.saqueMinimoCents },
    historico: mudancas.slice(0, 50).map((h) => ({
      id: h.id, em: h.em, quem: h.quemNome ?? (h.quemId ? `Usuário ${h.quemId}` : "Sistema"), diferencas: h.diferencas, inicial: !h.antes,
    })),
  };
}

/**
 * Muda só as quatro regras da comissão, mantendo o resto da configuração como está.
 * Vale para cobranças criadas daqui para frente (a comissão de cada venda guarda o % e o prazo da hora da cobrança).
 * Só roda com a confirmação explícita de quem viu o antes e o depois.
 */
export async function salvarComissao(entrada: EntradaComissao, confirmou: boolean, adminId: number) {
  if (!confirmou) throw new AfiliadoError("Confirme a mudança depois de conferir o antes e o depois.", "PRECONDITION_FAILED");
  const atual = await lerConfig();
  const nova: ConfigAfiliados = { ...atual, ...entrada };
  const diferencas = diferencasDeRegras(atual, nova);
  if (diferencas.length === 0) throw new AfiliadoError("Nada mudou: os valores são os mesmos de hoje.", "BAD_REQUEST");
  await gravarConfig(nova, adminId);
  return { diferencas };
}
