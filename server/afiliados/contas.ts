/**
 * afiliados/contas.ts — cadastro, dados de pagamento e o painel do afiliado.
 *
 * O afiliado é sempre identificado pela sessão (userId). Nenhuma consulta aqui
 * devolve dado de quem comprou.
 */
import { randomInt } from "node:crypto";
import { liberarBrindeAfiliado, temDireitoAoBrinde } from "../cortesias";
import { BRINDE_AFILIADO } from "../../shared/brindeAfiliado";
import { sql } from "drizzle-orm";
import { isValidCpfCnpj, onlyDigits } from "../../shared/br-document";
import { diferencasDeRegras, CONFIG_PADRAO, linkDoPrograma, proximoPagamento, VERSAO_TERMOS_AFILIADOS, type ConfigAfiliados, type StatusComissao, type TipoMaterial } from "../../shared/afiliados";
import { urlCanonica } from "../_core/seo";
import { AfiliadoError, auditar, cifrar, exigirSchema, hashSeguro, historicoDeRegras, lerConfig, linhas, programaLigado, transacao } from "./base";
import { programasElegiveis } from "./atribuicao";
import { situacaoDoAfiliado } from "./documentos";
import { estadoDoPagamento } from "./pagamento";
import { saldo, solicitarSaque } from "./saques";

export type Afiliado = {
  id: number; userId: number; codigo: string; status: "pendente" | "ativo" | "suspenso" | "bloqueado"; motivoStatus: string | null;
  nome: string; email: string; whatsapp: string; documentoFinal: string; redes: string | null;
};

export async function afiliadoDoUsuario(userId: number): Promise<Afiliado | null> {
  await exigirSchema();
  const [a] = await linhas<Afiliado>(sql`
    SELECT "id", "userId", "codigo", "status", "motivoStatus", "nome", "email", "whatsapp", "documentoFinal", "redes"
      FROM "afiliados" WHERE "userId" = ${userId}`);
  return a ?? null;
}

async function exigirAfiliado(userId: number): Promise<Afiliado> {
  const a = await afiliadoDoUsuario(userId);
  if (!a) throw new AfiliadoError("Você ainda não tem cadastro de afiliado.", "NOT_FOUND");
  return a;
}

function validarContato(nome: string, whatsapp: string): { nome: string; whatsapp: string } {
  const n = nome.trim().replace(/\s+/g, " ").slice(0, 120);
  if (n.split(" ").length < 2) throw new AfiliadoError("Digite nome e sobrenome.");
  const w = onlyDigits(whatsapp);
  if (w.length < 10 || w.length > 13) throw new AfiliadoError("Informe o WhatsApp com DDD.");
  return { nome: n, whatsapp: w };
}

export type Cadastro = { nome: string; whatsapp: string; documento: string; redes?: string | null; aceitouTermos: boolean; origem?: string | null };

export async function cadastrar(
  usuario: { id: number; email: string | null; emailVerified?: number | null },
  dados: Cadastro,
  ip: string | null,
): Promise<{ codigo: string; status: string }> {
  await exigirSchema();
  if (!(await programaLigado())) throw new AfiliadoError("O programa de afiliados ainda não está aberto.", "PRECONDITION_FAILED");
  if (!usuario.email) throw new AfiliadoError("Sua conta precisa ter um e-mail.");
  if (!dados.aceitouTermos) throw new AfiliadoError("É preciso aceitar os termos do programa e a política de privacidade.");
  const { nome, whatsapp } = validarContato(dados.nome, dados.whatsapp);
  const documento = onlyDigits(dados.documento);
  if (!isValidCpfCnpj(documento)) throw new AfiliadoError("CPF/CNPJ inválido. Confira os números.");
  if (await afiliadoDoUsuario(usuario.id)) throw new AfiliadoError("Esta conta já tem cadastro de afiliado.", "CONFLICT");
  const documentoHash = hashSeguro(`doc|${documento}`);
  const [outro] = await linhas(sql`SELECT 1 AS "x" FROM "afiliados" WHERE "documentoHash" = ${documentoHash}`);
  if (outro) throw new AfiliadoError("Este CPF/CNPJ já está cadastrado no programa.", "CONFLICT");

  const cfg = await lerConfig();
  // Aprovação automática só para e-mail confirmado e quando documentos não são exigidos
  const status = cfg.aprovacao === "automatica" && usuario.emailVerified === 1 ? "ativo" : "pendente";
  for (let tentativa = 0; tentativa < 8; tentativa++) {
    const codigo = `AF${randomInt(10_000, 100_000)}`;
    const r = await linhas<{ id: number }>(sql`
      INSERT INTO "afiliados" ("userId", "codigo", "status", "nome", "email", "whatsapp", "documentoCifrado", "documentoHash", "documentoFinal", "redes", "termosVersao", "ipHash", "aprovadoEm", "origem")
      VALUES (${usuario.id}, ${codigo}, ${status}, ${nome}, ${usuario.email}, ${whatsapp}, ${cifrar(documento)}, ${documentoHash}, ${documento.slice(-4)},
              ${dados.redes?.trim().slice(0, 500) || null}, ${VERSAO_TERMOS_AFILIADOS}, ${ip ? hashSeguro(`ip|${ip}`) : null}, ${status === "ativo" ? sql`now()` : sql`NULL`}, ${dados.origem?.trim().slice(0, 191) || null})
      ON CONFLICT DO NOTHING RETURNING "id"`);
    if (r.length) {
      await auditar({ quem: usuario.id, acao: "cadastro", alvoTipo: "afiliado", alvoId: Number(r[0].id), depois: status });
      void avisarEquipe(nome, status);
      return { codigo, status };
    }
    if (await afiliadoDoUsuario(usuario.id)) throw new AfiliadoError("Esta conta já tem cadastro de afiliado.", "CONFLICT");
  }
  throw new AfiliadoError("Não foi possível concluir o cadastro. Tente de novo.", "CONFLICT");
}

async function avisarEquipe(nome: string, status: string): Promise<void> {
  try {
    const { enviarAvisoInterno } = await import("../_core/email");
    const { siteUrl } = await import("../_core/emailLayout");
    await enviarAvisoInterno("[Painel] Novo cadastro de afiliado", [`Nome: ${nome}`, `Situação: ${status}`], { texto: "Ver afiliados", url: `${siteUrl()}/admin/afiliados` });
  } catch (e) {
    console.warn("[Afiliados] aviso não enviado:", e instanceof Error ? e.message : e);
  }
}

export async function atualizarContato(userId: number, whatsapp: string, redes: string | null): Promise<void> {
  const a = await exigirAfiliado(userId);
  const w = validarContato(a.nome, whatsapp).whatsapp;
  await linhas(sql`UPDATE "afiliados" SET "whatsapp" = ${w}, "redes" = ${redes?.trim().slice(0, 500) || null} WHERE "id" = ${a.id}`);
}

export type TipoChavePix = "cpf" | "cnpj" | "email" | "telefone" | "aleatoria";

export function validarChavePix(tipo: TipoChavePix, chave: string): string {
  const c = chave.trim();
  if (tipo === "cpf" || tipo === "cnpj") {
    const d = onlyDigits(c);
    if (!isValidCpfCnpj(d) || d.length !== (tipo === "cpf" ? 11 : 14)) throw new AfiliadoError("Chave Pix inválida para o tipo escolhido.");
    return d;
  }
  if (tipo === "email") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c) || c.length > 140) throw new AfiliadoError("E-mail inválido.");
    return c.toLowerCase();
  }
  if (tipo === "telefone") {
    const d = onlyDigits(c);
    if (d.length < 10 || d.length > 13) throw new AfiliadoError("Informe o telefone com DDD.");
    return d;
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(c)) throw new AfiliadoError("Chave aleatória inválida.");
  return c.toLowerCase();
}

export async function salvarPix(userId: number, tipo: TipoChavePix, chave: string, titular: string): Promise<void> {
  const a = await exigirAfiliado(userId);
  if (a.status !== "ativo") throw new AfiliadoError("Disponível depois da aprovação do cadastro.", "FORBIDDEN");
  const valor = validarChavePix(tipo, chave);
  const nomeTitular = titular.trim().slice(0, 120);
  if (nomeTitular.split(/\s+/).length < 2) throw new AfiliadoError("Informe o nome completo do titular da chave.");
  // Chave CPF/CNPJ: o sistema compara com o documento do cadastro. Outro tipo de chave não dá para provar daqui: a equipe confirma o titular.
  let confere = 0;
  if (tipo === "cpf" || tipo === "cnpj") {
    const [d] = await linhas<{ documentoHash: string }>(sql`SELECT "documentoHash" FROM "afiliados" WHERE "id" = ${a.id}`);
    if (hashSeguro(`doc|${valor}`) !== d.documentoHash) throw new AfiliadoError("A chave precisa ser do mesmo CPF/CNPJ do cadastro.");
    confere = 1;
  }
  await transacao(async (tx) => {
    await linhas(sql`SELECT "id" FROM "afiliados" WHERE "id" = ${a.id} FOR UPDATE`, tx);
    const [aberto] = await linhas(sql`SELECT 1 AS "x" FROM "afiliadoSaques" WHERE "afiliadoId" = ${a.id} AND "status" IN ('solicitado', 'aprovado')`, tx);
    if (aberto) throw new AfiliadoError("A chave não pode mudar com um saque em andamento.", "CONFLICT");
    await linhas(sql`
      INSERT INTO "afiliadoDadosPagamento" ("afiliadoId", "tipoChave", "chaveCifrada", "chaveFinal", "titular", "confereDocumento")
      VALUES (${a.id}, ${tipo}, ${cifrar(valor)}, ${valor.slice(-4)}, ${nomeTitular}, ${confere})
      ON CONFLICT ("afiliadoId") DO UPDATE SET "tipoChave" = EXCLUDED."tipoChave", "chaveCifrada" = EXCLUDED."chaveCifrada",
        "chaveFinal" = EXCLUDED."chaveFinal", "titular" = EXCLUDED."titular", "confereDocumento" = EXCLUDED."confereDocumento",
        "titularConfirmadoEm" = NULL, "titularConfirmadoPor" = NULL, "atualizadoEm" = now()`, tx);
    await auditar({ quem: userId, acao: "pix_alterado", alvoTipo: "afiliado", alvoId: a.id, depois: `${tipo} final ${valor.slice(-4)}` }, tx);
  });
  // Troca de chave é o alvo de quem invade uma conta: o dono é avisado
  try {
    const { enviarEmail } = await import("../_core/email");
    const L = await import("../_core/emailLayout");
    await enviarEmail({
      departamento: "financeiro", para: a.email, assunto: "Sua chave Pix de afiliado foi alterada",
      html: L.layoutEmail({
        departamento: "financeiro", preheader: "Alteração de chave Pix no programa de afiliados", titulo: "Chave Pix alterada",
        corpo: L.p(L.saudacao(a.nome)) + L.p(`A chave Pix do seu cadastro de afiliado foi alterada (final ${L.escapar(valor.slice(-4))}). Se não foi você, responda este e-mail.`),
        motivo: "Você recebeu este e-mail porque participa do programa de afiliados.",
      }),
    });
  } catch (e) {
    console.warn("[Afiliados] aviso de Pix não enviado:", e instanceof Error ? e.message : e);
  }
}

export async function pedirSaque(userId: number) {
  const a = await exigirAfiliado(userId);
  return solicitarSaque(a.id, (await lerConfig()).saqueMinimoCents, userId);
}

/**
 * Aviso de mudança nas regras da comissão: o que mudou desde a última vez que o afiliado confirmou que viu.
 * Quem entrou depois da mudança não recebe aviso (a primeira consulta marca o ponto de partida).
 */
async function avisoDeMudancaDeRegras(afiliadoId: number, cfg: ConfigAfiliados) {
  const historico = await historicoDeRegras(100); // mais recente primeiro
  const maisNovo = historico[0]?.id ?? 0;
  const [r] = await linhas<{ vistas: number | null }>(sql`SELECT "regrasVistasId" AS "vistas" FROM "afiliados" WHERE "id" = ${afiliadoId}`);
  if (r?.vistas === null || r?.vistas === undefined) {
    await linhas(sql`UPDATE "afiliados" SET "regrasVistasId" = ${maisNovo} WHERE "id" = ${afiliadoId} AND "regrasVistasId" IS NULL`);
    return null;
  }
  const novas = historico.filter((h) => h.id > r.vistas!);
  if (novas.length === 0) return null;
  const primeira = novas[novas.length - 1]; // a mais antiga que ele ainda não viu
  const diferencas = diferencasDeRegras(primeira.antes ?? CONFIG_PADRAO, cfg);
  if (diferencas.length === 0) return null;
  return { desde: novas[0].em, diferencas };
}

/** O afiliado leu o aviso de mudança de regras. */
export async function marcarRegrasVistas(userId: number): Promise<void> {
  const a = await exigirAfiliado(userId);
  const maisNovo = (await historicoDeRegras(1))[0]?.id ?? 0;
  await linhas(sql`UPDATE "afiliados" SET "regrasVistasId" = ${maisNovo} WHERE "id" = ${a.id}`);
}

export async function painel(userId: number, dias: number) {
  const a = await afiliadoDoUsuario(userId);
  const cfg = await lerConfig();
  if (!a) return null;
  const desde = sql`now() - make_interval(days => ${dias}::int)`;
  const [cliques] = await linhas<{ total: number; unicos: number }>(sql`
    SELECT count(*)::int AS "total", count(DISTINCT "visitante")::int AS "unicos" FROM "afiliadoCliques" WHERE "afiliadoId" = ${a.id} AND "criadoEm" > ${desde}`);
  const [vendas] = await linhas<{ n: number }>(sql`
    SELECT count(*)::int AS "n" FROM "afiliadoComissoes" WHERE "afiliadoId" = ${a.id} AND "criadoEm" > ${desde} AND "status" NOT IN ('cancelada', 'estornada')`);
  const porStatus = await linhas<{ status: string; v: number }>(sql`
    SELECT "status", COALESCE(SUM("valorCents"), 0)::int AS "v" FROM "afiliadoComissoes" WHERE "afiliadoId" = ${a.id} GROUP BY "status"`);
  const soma = (s: string) => porStatus.find((x) => x.status === s)?.v ?? 0;
  const [recebido] = await linhas<{ v: number }>(sql`SELECT COALESCE(-SUM("valorCents"), 0)::int AS "v" FROM "afiliadoExtrato" WHERE "afiliadoId" = ${a.id} AND "tipo" = 'pagamento'`);
  // Dia no horário de Brasília
  const serie = await linhas<{ dia: string; cliques: number; vendas: number }>(sql`
    WITH d AS (
      SELECT generate_series(((now() - interval '3 hours')::date - (${dias}::int - 1)), (now() - interval '3 hours')::date, interval '1 day')::date AS dia
    )
    SELECT to_char(d.dia, 'YYYY-MM-DD') AS "dia",
      (SELECT count(*)::int FROM "afiliadoCliques" c WHERE c."afiliadoId" = ${a.id} AND (c."criadoEm" - interval '3 hours')::date = d.dia) AS "cliques",
      (SELECT count(*)::int FROM "afiliadoComissoes" m WHERE m."afiliadoId" = ${a.id} AND m."status" NOT IN ('cancelada', 'estornada') AND (m."criadoEm" - interval '3 hours')::date = d.dia) AS "vendas"
    FROM d ORDER BY d.dia`);
  const vendasLista = await linhas<{ id: number; criadoEm: string; curso: string | null; baseCents: number; percentual: number; valorCents: number; status: StatusComissao; liberaEm: string }>(sql`
    SELECT m."id", m."criadoEm"::text AS "criadoEm", c."title" AS "curso", m."baseCents", m."percentual", m."valorCents", m."status", m."liberaEm"::text AS "liberaEm"
      FROM "afiliadoComissoes" m LEFT JOIN "contentCollections" c ON c."id" = m."collectionId"
     WHERE m."afiliadoId" = ${a.id} ORDER BY m."criadoEm" DESC LIMIT 200`);
  const extrato = await linhas<{ id: number; tipo: string; valorCents: number; comissaoId: number | null; criadoEm: string }>(sql`SELECT "id", "tipo", "valorCents", "comissaoId", "criadoEm"::text AS "criadoEm" FROM "afiliadoExtrato" WHERE "afiliadoId" = ${a.id} ORDER BY "id" DESC LIMIT 200`);
  const saques = await linhas<{ id: number; valorCents: number; status: string; pedidoEm: string; pagoEm: string | null; comprovante: string | null; motivo: string | null }>(sql`SELECT "id", "valorCents", "status", "pedidoEm"::text AS "pedidoEm", "pagoEm"::text AS "pagoEm", "comprovante", "motivo" FROM "afiliadoSaques" WHERE "afiliadoId" = ${a.id} ORDER BY "id" DESC LIMIT 50`);
  const [pix] = await linhas<{ tipoChave: string; chaveFinal: string; titular: string }>(sql`SELECT "tipoChave", "chaveFinal", "titular" FROM "afiliadoDadosPagamento" WHERE "afiliadoId" = ${a.id}`);
  const ativo = a.status === "ativo" && cfg.ativo;
  const base = urlCanonica();
  const programas = await programasElegiveis();
  const cursos = programas.map((p) => ({ ...p, link: ativo ? linkDoPrograma(base, p.title, a.codigo) : null }));
  type MaterialPainel = { id: number; collectionId: number | null; curso: string | null; tipo: TipoMaterial; titulo: string; texto: string | null; url: string | null };
  const materiais = ativo ? await linhas<MaterialPainel>(sql`
    SELECT m."id", m."collectionId", c."title" AS "curso", m."tipo", m."titulo", m."texto", m."url"
      FROM "afiliadoMateriais" m LEFT JOIN "contentCollections" c ON c."id" = m."collectionId"
     WHERE m."ativo" = 1 ORDER BY m."id" DESC`) : [];
  const documentos = await situacaoDoAfiliado(a.id);
  const pagamento = await estadoDoPagamento(a.id);
  const [termos] = await linhas<{ termosVersao: string }>(sql`SELECT "termosVersao" FROM "afiliados" WHERE "id" = ${a.id}`);
  // Presente de cadastro: confere aqui também, para quem enviou antes dele existir
  // ou se a liberação no envio falhou. Idempotente.
  const brindeAula = temDireitoAoBrinde(a.status, documentos.situacao) ? await liberarBrindeAfiliado(userId) : null;
  const brinde = BRINDE_AFILIADO.ativo ? { nome: BRINDE_AFILIADO.nome, botao: BRINDE_AFILIADO.botao, aulaId: brindeAula } : null;
  return {
    afiliado: a,
    documentos,
    /** Quando o pagamento sai: documentos aceitos e Pix no CPF. Saldo e comissões acumulam de qualquer forma. */
    pagamento: { liberado: pagamento.liberado, documentos: pagamento.situacaoDocumentos, pix: pagamento.situacaoPix, faltas: pagamento.faltas },
    termos: { versaoAtual: VERSAO_TERMOS_AFILIADOS, versaoAceita: termos?.termosVersao ?? VERSAO_TERMOS_AFILIADOS, precisaAceitar: (termos?.termosVersao ?? VERSAO_TERMOS_AFILIADOS) !== VERSAO_TERMOS_AFILIADOS },
    brinde,
    avisoRegras: await avisoDeMudancaDeRegras(a.id, cfg).catch(() => null),
    programaLigado: cfg.ativo,
    regras: { percentual: cfg.percentual, saqueMinimoCents: cfg.saqueMinimoCents, diasLiberacao: cfg.diasLiberacao, janelaDias: cfg.janelaDias, proximoPagamento: proximoPagamento(cfg.diaPagamento) },
    metricas: {
      cliques: cliques.total, visitantes: cliques.unicos, vendas: vendas.n,
      conversao: cliques.unicos ? Math.min(100, (vendas.n / cliques.unicos) * 100) : null,
      pendenteCents: soma("pendente"), aprovadaCents: soma("aprovada"), saldoCents: await saldo(a.id), recebidoCents: recebido.v,
    },
    serie, vendas: vendasLista, extrato, saques, pix: pix ?? null, cursos, materiais,
  };
}

/** Quem aceitou uma versão antiga dos termos aceita a nova por aqui. Fica na auditoria. */
export async function aceitarTermosNovos(userId: number): Promise<void> {
  const a = await exigirAfiliado(userId);
  await transacao(async (tx) => {
    const [antes] = await linhas<{ termosVersao: string }>(sql`SELECT "termosVersao" FROM "afiliados" WHERE "id" = ${a.id} FOR UPDATE`, tx);
    if (antes?.termosVersao === VERSAO_TERMOS_AFILIADOS) return;
    await linhas(sql`UPDATE "afiliados" SET "termosVersao" = ${VERSAO_TERMOS_AFILIADOS}, "termosAceitosEm" = now() WHERE "id" = ${a.id}`, tx);
    await auditar({ quem: userId, acao: "termos_aceitos", alvoTipo: "afiliado", alvoId: a.id, antes: antes?.termosVersao ?? null, depois: VERSAO_TERMOS_AFILIADOS }, tx);
  });
}
