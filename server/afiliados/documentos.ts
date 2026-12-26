/**
 * afiliados/documentos.ts — envio, leitura, decisão e descarte dos documentos.
 *
 * Os arquivos ficam cifrados no banco. Só a equipe abre, e cada abertura vai
 * para a auditoria. A leitura automática apenas aponta o que conferir: quem
 * aprova ou pede novo envio é a equipe.
 */
import { sql } from "drizzle-orm";
import { onlyDigits } from "../../shared/br-document";
import {
  conferirDocumentos, dataValida, DIAS_GUARDA_APOS_DECISAO, DIAS_GUARDA_SEM_DECISAO, idadeEm, LIMITE_ARQUIVO_BYTES, LIMITE_TOTAL_BYTES,
  ROTULO_SLOT, SLOTS, slotsObrigatorios, VERSAO_CONSENTIMENTO_DOCUMENTOS, type SituacaoAnalise, type Slot, type TipoIdentidade,
} from "../../shared/afiliadosDocumentos";
import { AfiliadoError, auditar, cifrar, cifrarArquivo, decifrar, decifrarArquivo, exigirSchema, garantirSchemaAfiliados, linhas, segredoConfigurado, transacao } from "./base";
import { iaConfigurada, lerDocumentos, modeloIA, podeLer } from "./documentosIA";
import { liberarBrindeAfiliado } from "../cortesias";

const MAX_TENTATIVAS = 3;

export type ArquivoEnviado = { slot: Slot; base64: string };
export type EnvioDocumentos = { tipoIdentidade: TipoIdentidade; nascimento: string; aceitouConsentimento: boolean; arquivos: ArquivoEnviado[] };

/** O tipo vale pelo conteúdo, nunca pelo nome ou pelo que o navegador declara. */
export function tipoDoArquivo(b: Buffer): "image/jpeg" | "image/png" | "application/pdf" | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 5 && b.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  return null;
}

const hojeBrasilia = () => new Date(Date.now() - 3 * 3_600_000).toISOString().slice(0, 10);

function prepararArquivos(e: EnvioDocumentos) {
  const vistos = new Set<Slot>();
  let total = 0;
  const arquivos = e.arquivos.map(({ slot, base64 }) => {
    if (!SLOTS.includes(slot) || vistos.has(slot)) throw new AfiliadoError("Envie um arquivo por campo.");
    vistos.add(slot);
    const dados = Buffer.from(base64, "base64");
    if (dados.length > LIMITE_ARQUIVO_BYTES) throw new AfiliadoError(`${ROTULO_SLOT[slot]}: arquivo maior que 5 MB.`);
    const mime = tipoDoArquivo(dados);
    if (!mime) throw new AfiliadoError(`${ROTULO_SLOT[slot]}: envie foto (JPG ou PNG) ou PDF.`);
    total += dados.length;
    return { slot, mime, dados };
  });
  if (total > LIMITE_TOTAL_BYTES) throw new AfiliadoError("Os arquivos somam mais de 12 MB. Envie fotos menores.");
  const falta = slotsObrigatorios(e.tipoIdentidade).filter((s) => !vistos.has(s));
  if (falta.length) throw new AfiliadoError(`Falta enviar: ${falta.map((s) => ROTULO_SLOT[s].toLowerCase()).join(", ")}.`);
  return arquivos.sort((a, b) => SLOTS.indexOf(a.slot) - SLOTS.indexOf(b.slot));
}

export async function enviarDocumentos(userId: number, e: EnvioDocumentos): Promise<{ verificacaoId: number }> {
  await exigirSchema();
  if (!segredoConfigurado()) throw new AfiliadoError("O envio de documentos está indisponível no momento.", "PRECONDITION_FAILED");
  if (!e.aceitouConsentimento) throw new AfiliadoError("É preciso autorizar o envio e a análise dos documentos.");
  if (e.tipoIdentidade !== "cnh" && e.tipoIdentidade !== "rg") throw new AfiliadoError("Escolha CNH ou RG.");
  const hoje = hojeBrasilia();
  if (!dataValida(e.nascimento) || e.nascimento < "1900-01-01" || e.nascimento > hoje) throw new AfiliadoError("Data de nascimento inválida.");
  if (idadeEm(e.nascimento, hoje) < 18) throw new AfiliadoError("O programa é só para maiores de 18 anos.");
  const arquivos = prepararArquivos(e);

  const { id, nome } = await transacao(async (tx) => {
    const [a] = await linhas<{ id: number; nome: string; status: string }>(sql`SELECT "id", "nome", "status" FROM "afiliados" WHERE "userId" = ${userId} FOR UPDATE`, tx);
    if (!a) throw new AfiliadoError("Faça o cadastro de afiliado antes de enviar documentos.", "NOT_FOUND");
    if (a.status === "bloqueado") throw new AfiliadoError("Seu cadastro está bloqueado.", "FORBIDDEN");
    const [ultima] = await linhas<{ decisao: string | null; apagadoEm: string | null }>(
      sql`SELECT "decisao", "apagadoEm"::text AS "apagadoEm" FROM "afiliadoVerificacoes" WHERE "afiliadoId" = ${a.id} ORDER BY "id" DESC LIMIT 1`, tx);
    if (ultima && !ultima.decisao && !ultima.apagadoEm) throw new AfiliadoError("Seus documentos já estão em análise.", "CONFLICT");
    if (ultima?.decisao === "aceito") throw new AfiliadoError("Seus documentos já foram aceitos.", "CONFLICT");
    const [v] = await linhas<{ id: number }>(sql`
      INSERT INTO "afiliadoVerificacoes" ("afiliadoId", "tipoIdentidade", "nascimentoCifrado", "consentimentoVersao")
      VALUES (${a.id}, ${e.tipoIdentidade}, ${cifrar(e.nascimento)}, ${VERSAO_CONSENTIMENTO_DOCUMENTOS}) RETURNING "id"`, tx);
    for (const f of arquivos) {
      await linhas(sql`INSERT INTO "afiliadoDocumentos" ("verificacaoId", "slot", "mime", "tamanho", "conteudo")
        VALUES (${v.id}, ${f.slot}, ${f.mime}, ${f.dados.length}, ${cifrarArquivo(f.dados)})`, tx);
    }
    await auditar({ quem: userId, acao: "documentos_enviados", alvoTipo: "verificacao", alvoId: Number(v.id), depois: arquivos.map((f) => f.slot).join(", ") }, tx);
    return { id: Number(v.id), nome: a.nome };
  });

  void analisar(id);
  void avisarEquipe(nome);
  // Presente de cadastro (shared/brindeAfiliado.ts): sai no envio, sem esperar a aprovação.
  void liberarBrindeAfiliado(userId);
  return { verificacaoId: id };
}

/** Roda a leitura de um envio ainda sem decisão. Nunca lança. */
export async function analisar(verificacaoId: number): Promise<SituacaoAnalise | null> {
  try {
    if (!(await garantirSchemaAfiliados())) return null;
    // Reserva: duas execuções ao mesmo tempo não leem o mesmo envio
    const [v] = await linhas<{ tentativas: number; tipoIdentidade: TipoIdentidade; nascimentoCifrado: string; nome: string; documentoCifrado: string }>(sql`
      UPDATE "afiliadoVerificacoes" v SET "situacao" = 'analisando', "tentativas" = v."tentativas" + 1, "tentadoEm" = now()
        FROM "afiliados" a
       WHERE v."id" = ${verificacaoId} AND a."id" = v."afiliadoId" AND v."decisao" IS NULL AND v."apagadoEm" IS NULL
         AND (v."situacao" <> 'analisando' OR v."tentadoEm" < now() - interval '5 minutes')
      RETURNING v."tentativas", v."tipoIdentidade", v."nascimentoCifrado", a."nome", a."documentoCifrado"`);
    if (!v) return null;

    const gravar = async (situacao: SituacaoAnalise, pontos: string[], modelo: string | null) => {
      await linhas(sql`UPDATE "afiliadoVerificacoes" SET "situacao" = ${situacao}, "achadosCifrado" = ${cifrar(JSON.stringify(pontos))},
        "modelo" = ${modelo}, "analisadoEm" = now() WHERE "id" = ${verificacaoId} AND "decisao" IS NULL AND "apagadoEm" IS NULL`);
      return situacao;
    };
    if (!iaConfigurada()) return await gravar("manual", ["Análise automática desligada (falta a chave da IA). Confira os arquivos."], null);

    try {
      const arquivos = await linhas<{ slot: Slot; mime: string; conteudo: Buffer }>(
        sql`SELECT "slot", "mime", "conteudo" FROM "afiliadoDocumentos" WHERE "verificacaoId" = ${verificacaoId} AND "conteudo" IS NOT NULL ORDER BY "id"`);
      const abertos = arquivos.map((a) => ({ slot: a.slot, mime: a.mime, dados: decifrarArquivo(a.conteudo) }));
      const legiveis = abertos.filter(podeLer);
      if (!legiveis.length) return await gravar("manual", ["Os arquivos estão em um formato que a IA não lê (PDF ou imagem muito grande). Confira à mão."], null);
      const leituras = await lerDocumentos(legiveis, v.tipoIdentidade);
      const documento = onlyDigits(decifrar(v.documentoCifrado));
      const naoLidos = abertos.filter((a) => !podeLer(a)).map((a) => `${ROTULO_SLOT[a.slot]}: a IA não lê este arquivo (PDF ou imagem muito grande). Abra e confira.`);
      const pontos = [...naoLidos, ...conferirDocumentos(leituras, legiveis.map((a) => a.slot), {
        nome: v.nome, cpf: documento.length === 11 ? documento : null, nascimento: decifrar(v.nascimentoCifrado), tipoIdentidade: v.tipoIdentidade,
      }, hojeBrasilia())];
      return await gravar(pontos.length ? "conferir" : "sem_inconsistencias", pontos, modeloIA());
    } catch (e) {
      console.warn(`[Afiliados] análise do envio ${verificacaoId} falhou:`, e instanceof Error ? e.message : "erro");
      if (v.tentativas >= MAX_TENTATIVAS) return await gravar("manual", ["A análise automática falhou. Confira os arquivos."], modeloIA());
      await linhas(sql`UPDATE "afiliadoVerificacoes" SET "situacao" = 'aguardando' WHERE "id" = ${verificacaoId} AND "decisao" IS NULL`);
      return "aguardando";
    }
  } catch (e) {
    console.warn("[Afiliados] análise não iniciada:", e instanceof Error ? e.message : "erro");
    return null;
  }
}

async function apagar(onde: ReturnType<typeof sql>, quem: number | null): Promise<number> {
  return transacao(async (tx) => {
    const r = await linhas<{ id: number }>(sql`
      UPDATE "afiliadoVerificacoes" v SET "apagadoEm" = now(), "nascimentoCifrado" = NULL, "achadosCifrado" = NULL
       WHERE v."apagadoEm" IS NULL AND (${onde}) RETURNING v."id"`, tx);
    for (const v of r) {
      await linhas(sql`UPDATE "afiliadoDocumentos" SET "conteudo" = NULL WHERE "verificacaoId" = ${v.id}`, tx);
      await auditar({ quem, acao: "documentos_apagados", alvoTipo: "verificacao", alvoId: Number(v.id) }, tx);
    }
    return r.length;
  });
}

/** Retoma leituras paradas e apaga o que passou do prazo de guarda. Nunca lança. */
export async function rotinaDocumentos(): Promise<{ analisados: number; apagados: number }> {
  try {
    if (!segredoConfigurado() || !(await garantirSchemaAfiliados())) return { analisados: 0, apagados: 0 };
    const apagados = await apagar(sql`
      (v."decididoEm" < now() - make_interval(days => ${DIAS_GUARDA_APOS_DECISAO}::int))
      OR (v."decisao" IS NULL AND v."enviadoEm" < now() - make_interval(days => ${DIAS_GUARDA_SEM_DECISAO}::int))`, null);
    const parados = await linhas<{ id: number }>(sql`
      SELECT "id" FROM "afiliadoVerificacoes" WHERE "decisao" IS NULL AND "apagadoEm" IS NULL AND (
        ("situacao" = 'aguardando' AND ("tentadoEm" IS NULL OR "tentadoEm" < now() - interval '9 minutes'))
        OR ("situacao" = 'analisando' AND "tentadoEm" < now() - interval '10 minutes'))
      ORDER BY "id" LIMIT 5`);
    for (const v of parados) await analisar(Number(v.id));
    return { analisados: parados.length, apagados };
  } catch (e) {
    console.warn("[Afiliados] rotina de documentos falhou:", e instanceof Error ? e.message : "erro");
    return { analisados: 0, apagados: 0 };
  }
}

export type SituacaoDoAfiliado = { situacao: "nao_enviado" | "em_analise" | "aceito" | "reenviar"; motivo: string | null; enviadoEm: string | null };

/** O que o próprio afiliado vê. Os apontamentos da IA ficam só com a equipe. */
export async function situacaoDoAfiliado(afiliadoId: number): Promise<SituacaoDoAfiliado> {
  const [v] = await linhas<{ decisao: string | null; motivoDecisao: string | null; enviadoEm: string; apagadoEm: string | null }>(sql`
    SELECT "decisao", "motivoDecisao", "enviadoEm"::text AS "enviadoEm", "apagadoEm"::text AS "apagadoEm"
      FROM "afiliadoVerificacoes" WHERE "afiliadoId" = ${afiliadoId} ORDER BY "id" DESC LIMIT 1`);
  if (!v || (!v.decisao && v.apagadoEm)) return { situacao: "nao_enviado", motivo: null, enviadoEm: null };
  const situacao = v.decisao === "aceito" ? "aceito" : v.decisao === "recusado" ? "reenviar" : "em_analise";
  return { situacao, motivo: situacao === "reenviar" ? v.motivoDecisao : null, enviadoEm: v.enviadoEm };
}

export async function verificacaoParaEquipe(afiliadoId: number) {
  await exigirSchema();
  const [v] = await linhas<{
    id: number; tipoIdentidade: TipoIdentidade; situacao: SituacaoAnalise; nascimentoCifrado: string | null; achadosCifrado: string | null; modelo: string | null;
    enviadoEm: string; analisadoEm: string | null; decisao: "aceito" | "recusado" | null; motivoDecisao: string | null; decididoEm: string | null; apagadoEm: string | null;
  }>(sql`
    SELECT "id", "tipoIdentidade", "situacao", "nascimentoCifrado", "achadosCifrado", "modelo", "enviadoEm"::text AS "enviadoEm",
           "analisadoEm"::text AS "analisadoEm", "decisao", "motivoDecisao", "decididoEm"::text AS "decididoEm", "apagadoEm"::text AS "apagadoEm"
      FROM "afiliadoVerificacoes" WHERE "afiliadoId" = ${afiliadoId} ORDER BY "id" DESC LIMIT 1`);
  if (!v) return { iaLigada: iaConfigurada(), envio: null };
  const arquivos = await linhas<{ id: number; slot: Slot; mime: string; tamanho: number }>(
    sql`SELECT "id", "slot", "mime", "tamanho" FROM "afiliadoDocumentos" WHERE "verificacaoId" = ${v.id} AND "conteudo" IS NOT NULL ORDER BY "id"`);
  const { nascimentoCifrado, achadosCifrado, ...resto } = v;
  return {
    iaLigada: iaConfigurada(),
    envio: {
      ...resto,
      nascimento: nascimentoCifrado ? decifrar(nascimentoCifrado) : null,
      pontos: achadosCifrado ? (JSON.parse(decifrar(achadosCifrado)) as string[]) : [],
      arquivos,
    },
  };
}

export async function abrirArquivo(documentoId: number, adminId: number): Promise<{ mime: string; base64: string; slot: Slot }> {
  await exigirSchema();
  const [d] = await linhas<{ slot: Slot; mime: string; conteudo: Buffer | null }>(
    sql`SELECT "slot", "mime", "conteudo" FROM "afiliadoDocumentos" WHERE "id" = ${documentoId}`);
  if (!d?.conteudo) throw new AfiliadoError("Arquivo não encontrado ou já apagado.", "NOT_FOUND");
  // Sem registro não há acesso: a auditoria vem antes de abrir
  await auditar({ quem: adminId, acao: "documento_aberto", alvoTipo: "documento", alvoId: documentoId, depois: d.slot });
  return { slot: d.slot, mime: d.mime, base64: decifrarArquivo(d.conteudo).toString("base64") };
}

export async function reanalisar(verificacaoId: number, adminId: number): Promise<SituacaoAnalise> {
  await exigirSchema();
  await linhas(sql`UPDATE "afiliadoVerificacoes" SET "tentativas" = 0 WHERE "id" = ${verificacaoId} AND "decisao" IS NULL`);
  await auditar({ quem: adminId, acao: "documentos_reanalisados", alvoTipo: "verificacao", alvoId: verificacaoId });
  const r = await analisar(verificacaoId);
  if (!r) throw new AfiliadoError("Este envio não pode ser analisado agora (já decidido, apagado ou em análise).", "CONFLICT");
  return r;
}

export async function decidir(verificacaoId: number, aceitar: boolean, motivo: string | null, adminId: number): Promise<void> {
  await exigirSchema();
  const textoMotivo = motivo?.trim().slice(0, 300) || null;
  if (!aceitar && !textoMotivo) throw new AfiliadoError("Escreva o que precisa ser reenviado.");
  const afiliado = await transacao(async (tx) => {
    const [r] = await linhas<{ afiliadoId: number }>(sql`
      UPDATE "afiliadoVerificacoes" SET "decisao" = ${aceitar ? "aceito" : "recusado"}, "motivoDecisao" = ${aceitar ? null : textoMotivo},
             "decididoPor" = ${adminId}, "decididoEm" = now()
       WHERE "id" = ${verificacaoId} AND "decisao" IS NULL AND "apagadoEm" IS NULL RETURNING "afiliadoId"`, tx);
    if (!r) throw new AfiliadoError("Este envio já foi decidido ou apagado.", "CONFLICT");
    await auditar({ quem: adminId, acao: aceitar ? "documentos_aceitos" : "documentos_recusados", alvoTipo: "verificacao", alvoId: verificacaoId, depois: textoMotivo }, tx);
    const [a] = await linhas<{ nome: string; email: string }>(sql`SELECT "nome", "email" FROM "afiliados" WHERE "id" = ${r.afiliadoId}`, tx);
    return a;
  });
  if (!aceitar) await avisarReenvio(afiliado, textoMotivo!);
}

/** Pedido de exclusão (LGPD) ou decisão da equipe: apaga todos os arquivos do afiliado. */
export async function apagarDocumentos(afiliadoId: number, adminId: number): Promise<number> {
  await exigirSchema();
  return apagar(sql`v."afiliadoId" = ${afiliadoId}`, adminId);
}

async function avisarEquipe(nome: string): Promise<void> {
  try {
    const { enviarAvisoInterno } = await import("../_core/email");
    const { siteUrl } = await import("../_core/emailLayout");
    await enviarAvisoInterno("[Painel] Documentos de afiliado para conferir", [`Nome: ${nome}`], { texto: "Ver afiliados", url: `${siteUrl()}/admin/afiliados` });
  } catch (e) {
    console.warn("[Afiliados] aviso não enviado:", e instanceof Error ? e.message : e);
  }
}

async function avisarReenvio(a: { nome: string; email: string }, motivo: string): Promise<void> {
  try {
    const { enviarEmail } = await import("../_core/email");
    const L = await import("../_core/emailLayout");
    await enviarEmail({
      departamento: "atendimento", para: a.email, assunto: "Precisamos de um novo envio dos seus documentos",
      html: L.layoutEmail({
        departamento: "atendimento", preheader: "Envie novamente pelo painel do afiliado", titulo: "Envie os documentos de novo",
        corpo: L.p(L.saudacao(a.nome)) + L.p(`Para seguir com seu cadastro de afiliado, envie os documentos novamente. Motivo: ${L.escapar(motivo)}`) + L.botao("Enviar documentos", `${L.siteUrl()}/afiliados/painel#documentos`),
        motivo: "Você recebeu este e-mail porque se cadastrou no programa de afiliados.",
      }),
    });
  } catch (e) {
    console.warn("[Afiliados] aviso de reenvio não enviado:", e instanceof Error ? e.message : e);
  }
}
