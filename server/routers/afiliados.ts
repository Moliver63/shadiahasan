/**
 * Router: afiliados — página pública, painel do afiliado e painel da equipe.
 * Regras em server/afiliados/ e shared/afiliados.ts.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "../_core/trpc";
import { AfiliadoError, gravarConfig, lerConfig, programaLigado } from "../afiliados/base";
import { programasElegiveis, registrarClique } from "../afiliados/atribuicao";
import * as contas from "../afiliados/contas";
import * as docs from "../afiliados/documentos";
import { LIMITE_ARQUIVO_BYTES, SLOTS } from "../../shared/afiliadosDocumentos";
import * as adm from "../afiliados/admin";
import { aprovarSaque, recusarSaque, registrarPagamento } from "../afiliados/saques";
import { confirmarTitular } from "../afiliados/pagamento";
import { informarEstorno } from "../afiliados/comissoes";
import { valorDaComissao } from "../../shared/afiliados";
import { excedeuLimite, ipDoPedido } from "../afiliados/limite";
import * as campanha from "../afiliados/campanha";

async function tratar<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AfiliadoError) throw new TRPCError({ code: e.code, message: e.message });
    if (e instanceof TRPCError) throw e;
    console.error("[Afiliados]", e);
    throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Algo deu errado. Tente de novo em instantes." });
  }
}

const id = z.number().int().positive();
const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const afiliadosRouter = router({
  /** Página /afiliados: regras e cursos com preço e comissão atuais. */
  publico: publicProcedure.query(async () => tratar(async () => {
    const ligado = await programaLigado();
    const cfg = await lerConfig();
    const programas = await programasElegiveis().catch(() => []);
    return {
      ligado,
      percentual: cfg.percentual, janelaDias: cfg.janelaDias, diasLiberacao: cfg.diasLiberacao,
      saqueMinimoCents: cfg.saqueMinimoCents, diaPagamento: cfg.diaPagamento, aprovacao: cfg.aprovacao,
      cursos: programas.map((p) => ({ ...p, comissaoCents: valorDaComissao(p.priceCents, cfg.percentual) })),
      campanha: await campanha.publicoCampanha().catch(() => ({ ligada: false as const, estado: "desligada" as const })),
    };
  })),

  /** Chegada por ?ref=AF... em qualquer página. O link /cursos/<curso>?ref= registra no servidor. */
  clique: publicProcedure
    .input(z.object({
      codigo: z.string().max(12),
      collectionId: id.optional(),
      utmSource: z.string().max(128).optional(), utmMedium: z.string().max(128).optional(),
      utmCampaign: z.string().max(191).optional(), utmContent: z.string().max(191).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const ip = ipDoPedido(ctx.req);
      if (excedeuLimite(`clique|${ip}`, 30, 60_000) || excedeuLimite(`codigo|${input.codigo}`, 300, 60_000)) return { referencia: null };
      try {
        return {
          referencia: await registrarClique({
            codigo: input.codigo, collectionId: input.collectionId, ip, userAgent: ctx.req.headers["user-agent"],
            utm: { source: input.utmSource, medium: input.utmMedium, campaign: input.utmCampaign, content: input.utmContent },
          }),
        };
      } catch (e) {
        console.warn("[Afiliados] clique não registrado:", e instanceof Error ? e.message : e);
        return { referencia: null };
      }
    }),

  cadastrar: protectedProcedure
    .input(z.object({
      nome: z.string().min(3).max(120), whatsapp: z.string().min(8).max(20), documento: z.string().min(11).max(18),
      redes: z.string().max(500).optional(), aceitouTermos: z.boolean(),
      origem: z.string().max(191).optional(),
    }))
    .mutation(async ({ ctx, input }) => tratar(async () => {
      const ip = ipDoPedido(ctx.req);
      if (excedeuLimite(`cadastro|${ctx.user.id}`, 6, 3_600_000)) throw new AfiliadoError("Muitas tentativas. Aguarde um pouco.");
      return contas.cadastrar(ctx.user, input, ip);
    })),

  eu: protectedProcedure.query(async ({ ctx }) => tratar(async () => {
    const a = await contas.afiliadoDoUsuario(ctx.user.id);
    return a ? { codigo: a.codigo, status: a.status } : null;
  })),

  painel: protectedProcedure
    .input(z.object({ dias: z.union([z.literal(7), z.literal(30), z.literal(90)]) }))
    .query(async ({ ctx, input }) => tratar(() => contas.painel(ctx.user.id, input.dias))),

  /** Metas, vendas confirmadas, escolha do prêmio, Top 10 e posição do afiliado. */
  campanha: protectedProcedure.query(async ({ ctx }) => tratar(async () => {
    const a = await contas.afiliadoDoUsuario(ctx.user.id);
    if (!a) return null;
    return { ...(await campanha.painelCampanha(a.id)), afiliadoAtivo: a.status === "ativo" };
  })),

  escolherPremio: protectedProcedure
    .input(z.object({ tipo: z.enum(["iphone", "dubai"]), confirmou: z.boolean(), regrasVersao: z.string().max(40) }))
    .mutation(async ({ ctx, input }) => tratar(async () => {
      if (excedeuLimite(`premio|${ctx.user.id}`, 10, 3_600_000)) throw new AfiliadoError("Muitas tentativas. Aguarde um pouco.");
      const a = await contas.afiliadoDoUsuario(ctx.user.id);
      if (!a) throw new AfiliadoError("Você ainda não é afiliado.", "FORBIDDEN");
      return campanha.escolherPremio(a.id, input.tipo, input.confirmou, input.regrasVersao);
    })),

  atualizarContato: protectedProcedure
    .input(z.object({ whatsapp: z.string().min(8).max(20), redes: z.string().max(500).nullable() }))
    .mutation(async ({ ctx, input }) => tratar(() => contas.atualizarContato(ctx.user.id, input.whatsapp, input.redes))),

  salvarPix: protectedProcedure
    .input(z.object({ tipo: z.enum(["cpf", "cnpj", "email", "telefone", "aleatoria"]), chave: z.string().min(5).max(140), titular: z.string().min(3).max(120) }))
    .mutation(async ({ ctx, input }) => tratar(() => contas.salvarPix(ctx.user.id, input.tipo, input.chave, input.titular))),

  enviarDocumentos: protectedProcedure
    .input(z.object({
      tipoIdentidade: z.enum(["cnh", "rg"]), nascimento: dataIso, aceitouConsentimento: z.boolean(),
      arquivos: z.array(z.object({ slot: z.enum(SLOTS), base64: z.string().min(8).max(Math.ceil(LIMITE_ARQUIVO_BYTES / 3) * 4 + 4) })).min(1).max(SLOTS.length),
    }))
    .mutation(async ({ ctx, input }) => tratar(async () => {
      if (excedeuLimite(`documentos|${ctx.user.id}`, 6, 3_600_000)) throw new AfiliadoError("Muitos envios. Aguarde um pouco.");
      return docs.enviarDocumentos(ctx.user.id, input);
    })),

  /** O afiliado leu o aviso de que as regras da comissão mudaram. */
  regrasVistas: protectedProcedure.mutation(async ({ ctx }) => tratar(() => contas.marcarRegrasVistas(ctx.user.id))),

  /** Quem aceitou uma versão antiga dos termos aceita a nova. */
  aceitarTermos: protectedProcedure.mutation(async ({ ctx }) => tratar(() => contas.aceitarTermosNovos(ctx.user.id))),

  pedirSaque: protectedProcedure.mutation(async ({ ctx }) => tratar(() => contas.pedirSaque(ctx.user.id))),

  admin: router({
    visaoGeral: adminProcedure.query(() => tratar(adm.visaoGeral)),
    afiliados: adminProcedure.query(() => tratar(adm.listarAfiliados)),
    vendas: adminProcedure.input(z.object({ afiliadoId: id })).query(({ input }) => tratar(() => adm.vendasDoAfiliado(input.afiliadoId))),
    mudarStatus: adminProcedure
      .input(z.object({ afiliadoId: id, status: z.enum(["ativo", "suspenso", "bloqueado"]), motivo: z.string().max(300).nullable() }))
      .mutation(({ ctx, input }) => tratar(() => adm.mudarStatus(input.afiliadoId, input.status, input.motivo, ctx.user.id))),
    percentual: adminProcedure
      .input(z.object({ afiliadoId: id, percentual: z.number().int().min(1).max(50).nullable() }))
      .mutation(({ ctx, input }) => tratar(() => adm.definirPercentual(input.afiliadoId, input.percentual, ctx.user.id))),
    documentos: adminProcedure.input(z.object({ afiliadoId: id })).query(({ input }) => tratar(() => docs.verificacaoParaEquipe(input.afiliadoId))),
    // Mutation de propósito: cada abertura é um ato registrado, sem cache
    abrirDocumento: adminProcedure.input(z.object({ documentoId: id })).mutation(({ ctx, input }) => tratar(() => docs.abrirArquivo(input.documentoId, ctx.user.id))),
    reanalisarDocumentos: adminProcedure.input(z.object({ verificacaoId: id })).mutation(({ ctx, input }) => tratar(() => docs.reanalisar(input.verificacaoId, ctx.user.id))),
    decidirDocumentos: adminProcedure
      .input(z.object({ verificacaoId: id, aceitar: z.boolean(), motivo: z.string().max(300).nullable() }))
      .mutation(({ ctx, input }) => tratar(() => docs.decidir(input.verificacaoId, input.aceitar, input.motivo, ctx.user.id))),
    apagarDocumentos: adminProcedure.input(z.object({ afiliadoId: id })).mutation(({ ctx, input }) => tratar(() => docs.apagarDocumentos(input.afiliadoId, ctx.user.id))),
    /** Chave que não é o CPF do cadastro: a equipe confirma o titular antes de pagar. */
    confirmarTitular: adminProcedure.input(z.object({ afiliadoId: id })).mutation(({ ctx, input }) => tratar(() => confirmarTitular(input.afiliadoId, ctx.user.id))),
    saques: adminProcedure.query(() => tratar(adm.listarSaques)),
    aprovarSaque: adminProcedure.input(z.object({ saqueId: id })).mutation(({ ctx, input }) => tratar(() => aprovarSaque(input.saqueId, ctx.user.id))),
    recusarSaque: adminProcedure
      .input(z.object({ saqueId: id, motivo: z.string().max(300), pixNaoEnviado: z.boolean().optional() }))
      .mutation(({ ctx, input }) => tratar(() => recusarSaque(input.saqueId, ctx.user.id, input.motivo, input.pixNaoEnviado === true))),
    revelarPagamento: adminProcedure.input(z.object({ saqueId: id })).mutation(({ ctx, input }) => tratar(() => adm.revelarPagamento(input.saqueId, ctx.user.id))),
    registrarPagamento: adminProcedure
      .input(z.object({ saqueId: id, comprovante: z.string().max(140), confirmarDivergencia: z.boolean().optional() }))
      .mutation(({ ctx, input }) => tratar(() => registrarPagamento(input.saqueId, ctx.user.id, input.comprovante, input.confirmarDivergencia === true))),
    informarEstorno: adminProcedure
      .input(z.object({ paymentId: z.string().max(64), estornadoCents: z.number().int().min(0).max(10_000_000) }))
      .mutation(({ ctx, input }) => tratar(() => informarEstorno(input.paymentId, input.estornadoCents, ctx.user.id))),
    config: adminProcedure.query(() => tratar(adm.configAdmin)),
    comissao: adminProcedure.query(() => tratar(adm.comissaoAdmin)),
    /** Só as quatro regras da comissão; exige a confirmação de quem viu o antes e o depois. */
    salvarComissao: adminProcedure
      .input(z.object({
        percentual: z.number().int(), diasLiberacao: z.number().int(), diaPagamento: z.number().int(), saqueMinimoCents: z.number().int(),
        confirmo: z.literal(true),
      }))
      .mutation(({ ctx, input }) => tratar(() => {
        const { confirmo, ...regras } = input;
        return adm.salvarComissao(regras, confirmo, ctx.user.id);
      })),
    salvarConfig: adminProcedure
      .input(z.object({
        ativo: z.boolean(), percentual: z.number().int(), janelaDias: z.number().int(), diasLiberacao: z.number().int(),
        saqueMinimoCents: z.number().int(), diaPagamento: z.number().int(), aprovacao: z.enum(["manual", "automatica"]),
        programas: z.array(id).max(50),
        /** Obrigatório para ligar: parecer ético e orientação contábil recebidos. */
        confirmoPareceres: z.boolean().optional(),
      }))
      .mutation(({ ctx, input }) => tratar(async () => {
        const { confirmoPareceres, ...nova } = input;
        if (nova.ativo && !(await lerConfig()).ativo && !confirmoPareceres) {
          throw new AfiliadoError("Para ligar o programa, confirme que recebeu o parecer ético e a orientação contábil.", "PRECONDITION_FAILED");
        }
        return gravarConfig(nova, ctx.user.id);
      })),
    campanha: adminProcedure.query(() => tratar(campanha.visaoAdminCampanha)),
    salvarCampanha: adminProcedure
      .input(z.object({
        ativa: z.boolean(), metaIphone: z.number().int(), metaDubai: z.number().int(), vagasEquipe: z.number().int(),
        modeloIphone: z.string().max(120), custoPassagemCents: z.number().int(), custoIphoneCents: z.number().int(), prazoEntregaDias: z.number().int(),
        reiniciarPeriodo: z.boolean().optional(),
        /** Obrigatório para ligar: regulamento revisado por advogado e orçamento aprovado. */
        confirmoRegulamento: z.boolean().optional(),
      }))
      .mutation(({ ctx, input }) => tratar(async () => {
        const { confirmoRegulamento, ...nova } = input;
        if (nova.ativa && !(await campanha.lerConfigCampanha()).ativa && !confirmoRegulamento) {
          throw new AfiliadoError("Para ligar a campanha, confirme que o regulamento foi revisado por advogado e que o orçamento foi aprovado.", "PRECONDITION_FAILED");
        }
        return campanha.gravarConfigCampanha(nova, ctx.user.id);
      })),
    statusPremio: adminProcedure
      .input(z.object({ id, para: z.enum(["escolhido", "confirmado", "em_entrega", "entregue", "cancelado"]), nota: z.string().max(300).nullable() }))
      .mutation(({ ctx, input }) => tratar(() => campanha.mudarStatusEscolha(input.id, input.para, input.nota, ctx.user.id))),
    materiais: adminProcedure.query(() => tratar(adm.listarMateriais)),
    salvarMaterial: adminProcedure
      .input(z.object({
        id: id.optional(), collectionId: id.nullable(), tipo: z.enum(["imagem", "story", "video", "banner", "whatsapp", "descricao", "ideia"]),
        titulo: z.string().max(160), texto: z.string().max(5000).nullable(), url: z.string().max(2000).nullable(), ativo: z.boolean(),
      }))
      .mutation(({ ctx, input }) => tratar(() => adm.salvarMaterial(input, ctx.user.id))),
    excluirMaterial: adminProcedure.input(z.object({ id })).mutation(({ ctx, input }) => tratar(() => adm.excluirMaterial(input.id, ctx.user.id))),
    auditoria: adminProcedure.query(() => tratar(adm.listarAuditoria)),
    relatorio: adminProcedure
      .input(z.object({ tipo: z.enum(["vendas", "pagamentos"]), de: dataIso, ate: dataIso }))
      .mutation(({ ctx, input }) => tratar(async () => ({ csv: await adm.relatorio(input.tipo, input.de, input.ate, ctx.user.id) }))),
  }),
});
