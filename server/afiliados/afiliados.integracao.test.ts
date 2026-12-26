/**
 * Programa de afiliados de ponta a ponta contra um Postgres descartável, com o
 * Asaas e o e-mail simulados. Mesmo preparo de programaVenda.integracao:
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:5433/shadia_teste pnpm vitest run afiliados.integracao
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const URL_TESTE = process.env.TEST_DATABASE_URL;
const descrever = URL_TESTE ? describe : describe.skip;
if (URL_TESTE) {
  process.env.DATABASE_URL = URL_TESTE;
  process.env.ASAAS_API_KEY = "chave-falsa-de-teste";
  process.env.ASAAS_WEBHOOK_TOKEN = "token-de-teste";
  process.env.AFILIADOS_SEGREDO = "segredo-de-teste-com-mais-de-32-caracteres";
  delete process.env.RESEND_API_KEY;
  delete process.env.NTFY_TOPIC;
  delete process.env.EMAIL_AVISOS_ADMIN;
}

const cobrancas = new Map<string, any>();
let seq = 0;
let asaasForaDoAr = false;
vi.mock("../asaas", async (original) => {
  const real = await original<typeof import("../asaas")>();
  return {
    ...real,
    asaasRequest: vi.fn(async (method: string, path: string, body?: any) => {
      if (method === "POST" && path === "/customers") return { id: `cus_${++seq}` };
      if (method === "POST" && path === "/payments") {
        const id = `pay_af_${++seq}`;
        const p = { id, invoiceUrl: `https://sandbox.asaas.com/i/${id}`, ...body, status: "PENDING" };
        cobrancas.set(id, p);
        return p;
      }
      if (asaasForaDoAr) throw new Error("fora do ar");
      if (method === "GET" && path.endsWith("/pixQrCode")) return { encodedImage: "x", payload: "y" };
      if (method === "GET" && path.startsWith("/payments/")) return cobrancas.get(decodeURIComponent(path.split("/")[2]));
      if (method === "DELETE") return { deleted: true };
      throw new Error(`chamada inesperada ${method} ${path}`);
    }),
  };
});
vi.mock("../_core/email", async (original) => {
  const real = await original<typeof import("../_core/email")>();
  return { ...real, enviarEmail: vi.fn(async () => ({ success: true })), enviarAvisoInterno: vi.fn(async () => ({ success: true })) };
});

type Mods = {
  db: typeof import("../db"); pv: typeof import("../programaVenda"); asaas: typeof import("../asaas"); drizzle: typeof import("drizzle-orm");
  base: typeof import("./base"); atr: typeof import("./atribuicao"); com: typeof import("./comissoes"); contas: typeof import("./contas");
  saques: typeof import("./saques"); admin: typeof import("./admin"); link: typeof import("../routes/afiliadosLink");
};
let m: Mods;
const ids = { afiliada: 0, compradora: 0, admin: 0, outra: 0, p1: 0, p2: 0 };
let codigo = "";
const UA = "Mozilla/5.0 (iPhone) Safari/605";
const CPF_AFILIADA = "11144477735";
const CPF_COMPRADORA = "52998224725";

async function exec(q: any) {
  const d = await m.db.getDb();
  return ((await d!.execute(q)) as any).rows as any[];
}
const S = () => m.drizzle.sql;

async function webhook(eventId: string, event: string, paymentId: string, extra: Record<string, unknown> = {}) {
  const c = cobrancas.get(paymentId);
  const body = { id: eventId, event, payment: { ...c, id: paymentId, billingType: c.billingType, ...extra } };
  const novo = await m.asaas.recordAsaasEvent(body as any);
  if (novo) await m.asaas.processAsaasEvent(body as any);
}
/** Muda a situação no Asaas simulado e avisa por webhook. */
async function evento(paymentId: string, event: string, status: string, extra: Record<string, unknown> = {}) {
  Object.assign(cobrancas.get(paymentId), { status, ...extra });
  await webhook(`ev_${++seq}`, event, paymentId);
}
const comissao = async (pid: string) => (await exec(S()`SELECT * FROM "afiliadoComissoes" WHERE "asaasPaymentId" = ${pid}`))[0];
const vencerPrazo = async () => {
  await exec(S()`UPDATE "afiliadoComissoes" SET "liberaEm" = now() - interval '1 minute'`);
  await exec(S()`UPDATE "afiliadoAtribuicoes" SET "conferidoEm" = NULL, "tentadoEm" = NULL`);
};
const afiliadoId = async () => Number((await exec(S()`SELECT id FROM afiliados WHERE codigo = ${codigo}`))[0].id);
const saldo = async () => m.saques.saldo(await afiliadoId());

descrever("programa de afiliados (Postgres real)", () => {
  beforeAll(async () => {
    m = {
      db: await import("../db"), pv: await import("../programaVenda"), asaas: await import("../asaas"), drizzle: await import("drizzle-orm"),
      base: await import("./base"), atr: await import("./atribuicao"), com: await import("./comissoes"), contas: await import("./contas"),
      saques: await import("./saques"), pag: await import("./pagamento"), admin: await import("./admin"), link: await import("../routes/afiliadosLink"),
    };
    await exec(S()`DROP TABLE IF EXISTS "afiliados", "afiliadoDadosPagamento", "afiliadoCliques", "afiliadoAtribuicoes", "afiliadoComissoes", "afiliadoExtrato", "afiliadoSaques", "afiliadoMateriais", "afiliadoAuditoria"`);
    expect(await m.base.garantirSchemaAfiliados()).toBe(true);
    expect(await m.asaas.ensureAsaasSchema()).toBe(true);
  });

  beforeEach(async () => {
    cobrancas.clear();
    asaasForaDoAr = false;
    await exec(S()`TRUNCATE "afiliados", "afiliadoDadosPagamento", "afiliadoCliques", "afiliadoAtribuicoes", "afiliadoComissoes", "afiliadoExtrato", "afiliadoSaques", "afiliadoMateriais", "afiliadoAuditoria",
      "programaCompras", "programaConvidados", "siteSettings", "siteSettingsHistory", "asaasWebhookEvents", "payment_history",
      "contentCollectionItems", "contentCollections", subscriptions, enrollments, lessons, courses, users RESTART IDENTITY CASCADE`);
    const u = await exec(S()`INSERT INTO users (email, name, "emailVerified") VALUES ('ana.afiliada@gmail.com', 'Ana Afiliada', 1), ('bia@teste.com', 'Bia', 1), ('admin@teste.com', 'Admin', 1), ('caio@teste.com', 'Caio', 0) RETURNING id`);
    [ids.afiliada, ids.compradora, ids.admin, ids.outra] = u.map((r) => r.id);
    const p = await exec(S()`INSERT INTO "contentCollections" (title, "isActive") VALUES ('Jornada Permita-se SER LIVRE', 1), ('Pensamentos Automáticos', 1) RETURNING id`);
    [ids.p1, ids.p2] = p.map((r) => r.id);
    await m.pv.salvarPrecosPrograma(ids.p1, 19700, 59700);
    await m.pv.salvarPrecosPrograma(ids.p2, 5700, 19700);
    await m.pv.definirModeloComercial("avulso", ids.admin);
    await ligar();
    codigo = (await m.contas.cadastrar({ id: ids.afiliada, email: "ana.afiliada@gmail.com", emailVerified: 1 }, cadastro(), "10.0.0.1")).codigo;
    await m.admin.mudarStatus(await afiliadoId(), "ativo", null, ids.admin);
    await aceitarDocumentos();
  });

  /** Documentos aceitos pela equipe: com a chave no CPF, o pagamento fica liberado. */
  const aceitarDocumentos = async () =>
    exec(S()`INSERT INTO "afiliadoVerificacoes" ("afiliadoId", "tipoIdentidade", "consentimentoVersao", "decisao", "decididoEm") VALUES (${await afiliadoId()}, 'cnh', 'teste', 'aceito', now())`);

  const ligar = async (extra: Record<string, unknown> = {}) =>
    m.base.gravarConfig({ ...(await m.base.lerConfig()), ativo: true, programas: [ids.p1, ids.p2], ...extra } as any, ids.admin);
  const cadastro = (over: Record<string, unknown> = {}) => ({ nome: "Ana Afiliada", whatsapp: "(47) 99999-0000", documento: CPF_AFILIADA, aceitouTermos: true, ...over });
  const clicar = async (ip = "20.0.0.2", c = codigo) =>
    (await m.atr.registrarClique({ codigo: c, collectionId: ids.p1, ip, userAgent: UA }))!;
  const comprar = (afiliado: string | null, over: Record<string, unknown> = {}) => m.pv.criarCheckoutPrograma({
    userId: ids.compradora, userEmail: "bia@teste.com", userName: "Bia Compradora", collectionId: ids.p1, cpfCnpj: CPF_COMPRADORA,
    metodo: "pix", origin: "https://shadiahasan.com", atribuicao: afiliado ? { afiliado } : null, ...over,
  } as any);
  /** Venda Pix paga com indicação. */
  async function venda() {
    const { paymentId } = await comprar(await clicar());
    await evento(paymentId, "PAYMENT_RECEIVED", "RECEIVED");
    return paymentId;
  }
  /** Venda liberada (saldo disponível), sem Pix e sem pedido. */
  async function saldoDisponivel() {
    await ligar({ saqueMinimoCents: 1000 });
    await venda();
    await vencerPrazo();
    await m.com.rotinaAfiliados();
  }
  /** Venda liberada, com Pix cadastrado e saque pedido. */
  async function ateOSaque() {
    await ligar({ saqueMinimoCents: 1000 });
    const pid = await venda();
    await vencerPrazo();
    await m.com.rotinaAfiliados();
    await m.contas.salvarPix(ids.afiliada, "cpf", CPF_AFILIADA, "Ana Afiliada");
    const s = await m.contas.pedirSaque(ids.afiliada);
    return { pid, saqueId: s.id, valor: s.valorCents };
  }

  it("cadastro: aprovação manual, documento cifrado, sem duplicar", async () => {
    const [a] = await exec(S()`SELECT * FROM afiliados WHERE codigo = ${codigo}`);
    expect(a.documentoCifrado).not.toContain(CPF_AFILIADA);
    expect(a.documentoFinal).toBe("7735");
    await expect(m.contas.cadastrar({ id: ids.afiliada, email: "ana.afiliada@gmail.com" }, cadastro(), null)).rejects.toThrow(/já tem cadastro/);
    await expect(m.contas.cadastrar({ id: ids.outra, email: "caio@teste.com" }, cadastro(), null)).rejects.toThrow(/já está cadastrado/);
    await expect(m.contas.cadastrar({ id: ids.outra, email: "caio@teste.com" }, cadastro({ documento: "123" }), null)).rejects.toThrow(/inválido/);
    await expect(m.contas.cadastrar({ id: ids.outra, email: "caio@teste.com" }, cadastro({ documento: "39053344705", aceitouTermos: false }), null)).rejects.toThrow(/termos/);
    const novo = await m.contas.cadastrar({ id: ids.outra, email: "caio@teste.com", emailVerified: 0 }, cadastro({ documento: "39053344705" }), null);
    expect(novo.status).toBe("pendente");
    expect(await m.atr.registrarClique({ codigo: novo.codigo, ip: "1.1.1.1", userAgent: UA })).toBeNull();
  });

  it("programa desligado: não cadastra, não conta clique, não atribui, e a venda segue", async () => {
    const ref = await clicar();
    await ligar({ ativo: false });
    expect(await m.atr.registrarClique({ codigo, ip: "9.9.9.9", userAgent: UA })).toBeNull();
    const { paymentId } = await comprar(ref);
    await evento(paymentId, "PAYMENT_RECEIVED", "RECEIVED");
    expect(await exec(S()`SELECT 1 FROM "afiliadoAtribuicoes"`)).toHaveLength(0);
    expect((await m.pv.programasComprados(ids.compradora))).toContain(ids.p1);
  });

  it("link /cursos/<curso>?ref= registra o clique, mantém UTMs e ignora robôs e códigos inválidos", async () => {
    const pedido = { ip: "30.0.0.1", userAgent: UA };
    const d = await m.link.destinoDoLink("pensamentos-automaticos", { ref: codigo, utm_source: "instagram" }, pedido);
    expect(d).toMatch(new RegExp(`^/collections/${ids.p2}\\?utm_source=instagram&af=`));
    expect(d).not.toContain(codigo);
    await m.link.destinoDoLink("pensamentos-automaticos", { ref: codigo }, pedido);
    expect(await exec(S()`SELECT 1 FROM "afiliadoCliques"`)).toHaveLength(1);
    expect(await m.link.destinoDoLink("pensamentos-automaticos", { ref: "AF00000" }, pedido)).toBe(`/collections/${ids.p2}`);
    expect(await m.link.destinoDoLink("pensamentos-automaticos", { ref: codigo }, { ip: "3.3.3.3", userAgent: "WhatsApp/2.23" })).toBe(`/collections/${ids.p2}`);
    expect(await m.link.destinoDoLink("nao-existe", {}, pedido)).toBe("/cursos");
  });

  it("referência adulterada, vencida ou de outro segredo não vale", async () => {
    const ref = await clicar();
    const falsa = Buffer.from(JSON.stringify(["AF99999", 1, Date.now()])).toString("base64url") + "~" + ref.split("~")[1];
    expect(m.base.lerReferencia(falsa)).toBeNull();
    const velha = m.base.assinarReferencia({ codigo, cliqueId: 1, em: Date.now() - 31 * 86_400_000 });
    const { paymentId } = await comprar(velha);
    await evento(paymentId, "PAYMENT_RECEIVED", "RECEIVED");
    expect(await comissao(paymentId)).toBeUndefined();
  });

  it("navegar para outro curso mantém a indicação; o último clique vence", async () => {
    const c2 = (await m.contas.cadastrar({ id: ids.outra, email: "caio@teste.com" }, cadastro({ documento: "39053344705" }), null)).codigo;
    await m.admin.mudarStatus(Number((await exec(S()`SELECT id FROM afiliados WHERE codigo = ${c2}`))[0].id), "ativo", null, ids.admin);
    await clicar("20.0.0.2");
    const segunda = await clicar("20.0.0.2", c2);
    const { paymentId } = await comprar(segunda, { collectionId: ids.p2 });
    await evento(paymentId, "PAYMENT_RECEIVED", "RECEIVED");
    const c = await comissao(paymentId);
    expect(c.valorCents).toBe(1140);
    expect((await exec(S()`SELECT codigo FROM afiliados WHERE id = ${c.afiliadoId}`))[0].codigo).toBe(c2);
  });

  it("cobrança criada ou pendente não gera comissão; confirmada gera uma só, mesmo com repetição", async () => {
    const { paymentId } = await comprar(await clicar());
    expect(await comissao(paymentId)).toBeUndefined();
    await evento(paymentId, "PAYMENT_CONFIRMED", "CONFIRMED");
    await evento(paymentId, "PAYMENT_CONFIRMED", "CONFIRMED");
    await webhook("repetido", "PAYMENT_CONFIRMED", paymentId);
    await webhook("repetido", "PAYMENT_CONFIRMED", paymentId);
    await m.pv.conferirCobranca(paymentId);
    await m.com.rotinaAfiliados();
    const todas = await exec(S()`SELECT * FROM "afiliadoComissoes"`);
    expect(todas).toHaveLength(1);
    expect(todas[0]).toMatchObject({ baseCents: 19700, percentual: 20, valorCents: 3940, status: "pendente" });
    expect(await saldo()).toBe(0);
  });

  it("desconto: 20% do que foi pago", async () => {
    await m.pv.salvarPrecosPrograma(ids.p1, 15760, 19700);
    const pid = await venda();
    expect((await comissao(pid)).valorCents).toBe(3152);
  });

  it("percentual fica congelado na compra", async () => {
    const { paymentId } = await comprar(await clicar());
    await ligar({ percentual: 40 });
    await evento(paymentId, "PAYMENT_RECEIVED", "RECEIVED");
    expect((await comissao(paymentId)).percentual).toBe(20);
  });

  it("cartão: depois do prazo fica aprovada até o dinheiro cair", async () => {
    const { paymentId } = await comprar(await clicar(), { metodo: "cartao" });
    await evento(paymentId, "PAYMENT_CONFIRMED", "CONFIRMED");
    await vencerPrazo();
    await m.com.rotinaAfiliados();
    expect((await comissao(paymentId)).status).toBe("aprovada");
    expect(await saldo()).toBe(0);
    await evento(paymentId, "PAYMENT_RECEIVED", "RECEIVED");
    expect((await comissao(paymentId)).status).toBe("disponivel");
    expect(await saldo()).toBe(3940);
  });

  it("sem resposta do Asaas, a rotina não libera", async () => {
    const pid = await venda();
    await vencerPrazo();
    asaasForaDoAr = true;
    await m.com.rotinaAfiliados();
    expect((await comissao(pid)).status).toBe("pendente");
    asaasForaDoAr = false;
    // A tentativa que falhou só se repete depois de uma hora
    await exec(S()`UPDATE "afiliadoAtribuicoes" SET "tentadoEm" = now() - interval '61 minutes'`);
    await m.com.rotinaAfiliados();
    expect((await comissao(pid)).status).toBe("disponivel");
  });

  it("webhook de estorno perdido: a conciliação cancela em vez de liberar", async () => {
    const pid = await venda();
    cobrancas.get(pid).status = "REFUNDED";
    await vencerPrazo();
    await m.com.rotinaAfiliados();
    expect((await comissao(pid)).status).toBe("cancelada");
    expect(await saldo()).toBe(0);
  });

  it("webhook de pagamento perdido: a conferência da compra gera a comissão", async () => {
    const { paymentId } = await comprar(await clicar());
    cobrancas.get(paymentId).status = "RECEIVED";
    await m.pv.conferirCobranca(paymentId);
    expect((await comissao(paymentId)).valorCents).toBe(3940);
  });

  it("estorno antes e depois da liberação; evento atrasado não ressuscita", async () => {
    const pid = await venda();
    await evento(pid, "PAYMENT_REFUNDED", "REFUNDED");
    expect((await comissao(pid)).status).toBe("cancelada");
    await webhook("atrasado", "PAYMENT_RECEIVED", pid, { status: "RECEIVED" });
    await vencerPrazo();
    await m.com.rotinaAfiliados();
    expect((await comissao(pid)).status).toBe("cancelada");
    expect(await saldo()).toBe(0);
  });

  it("estorno parcial reduz; sem valor informado, retém", async () => {
    const pid = await venda();
    asaasForaDoAr = true;
    await evento(pid, "PAYMENT_PARTIALLY_REFUNDED", "RECEIVED");
    await vencerPrazo();
    await m.com.sincronizar(pid);
    expect((await comissao(pid)).status).toBe("pendente");
    asaasForaDoAr = false;
    cobrancas.get(pid).refunds = [{ value: 100, status: "DONE" }, { value: 50, status: "PENDING" }];
    await m.com.informarEstorno(pid, 10000, ids.admin);
    expect(await comissao(pid)).toMatchObject({ status: "disponivel", valorCents: 1940 });
    expect(await saldo()).toBe(1940);
  });

  it("chargeback: cancela; disputa ganha só restaura depois que o Asaas confirma", async () => {
    const pid = await venda();
    await vencerPrazo();
    await m.com.rotinaAfiliados();
    await evento(pid, "PAYMENT_CHARGEBACK_REQUESTED", "CHARGEBACK_REQUESTED");
    expect((await comissao(pid)).status).toBe("cancelada");
    expect(await saldo()).toBe(0);
    await evento(pid, "PAYMENT_AWAITING_CHARGEBACK_REVERSAL", "AWAITING_CHARGEBACK_REVERSAL");
    expect((await comissao(pid)).status).toBe("cancelada");
    cobrancas.get(pid).status = "RECEIVED";
    await m.com.rotinaAfiliados();
    expect((await comissao(pid)).status).toBe("disponivel");
    expect(await saldo()).toBe(3940);
  });

  it("revogação pela equipe cancela a comissão", async () => {
    const pid = await venda();
    const [c] = await exec(S()`SELECT id FROM "programaCompras" WHERE "asaasPaymentId" = ${pid}`);
    await m.pv.revogarCompra(c.id, "pedido da aluna", ids.admin);
    expect((await comissao(pid)).status).toBe("cancelada");
  });

  it.each([
    ["mesma_conta", () => ({ userId: ids.afiliada, userEmail: "outro@teste.com" })],
    ["mesmo_email", () => ({ userEmail: "anaafiliada+compra@gmail.com" })],
    ["mesmo_documento", () => ({ cpfCnpj: CPF_AFILIADA })],
  ])("autoindicação (%s) não gera comissão e aparece nos alertas", async (motivo, over) => {
    const { paymentId } = await comprar(await clicar(), over());
    await evento(paymentId, "PAYMENT_RECEIVED", "RECEIVED");
    expect(await comissao(paymentId)).toBeUndefined();
    expect((await exec(S()`SELECT bloqueio FROM "afiliadoAtribuicoes"`))[0].bloqueio).toBe(motivo);
    expect((await m.admin.alertas()).some((a) => a.tipo === "autoindicacao")).toBe(true);
  });

  it("afiliado suspenso não recebe novas indicações", async () => {
    const ref = await clicar();
    await m.admin.mudarStatus(await afiliadoId(), "suspenso", "análise", ids.admin);
    expect(await m.atr.registrarClique({ codigo, ip: "8.8.8.8", userAgent: UA })).toBeNull();
    const { paymentId } = await comprar(ref);
    await evento(paymentId, "PAYMENT_RECEIVED", "RECEIVED");
    expect(await comissao(paymentId)).toBeUndefined();
  });

  it("compra sem conta: indicação chega até a comissão", async () => {
    const r = await m.pv.criarCompraConvidado({ nome: "Duda Visitante", email: "duda@teste.com", cpfCnpj: CPF_COMPRADORA, collectionId: ids.p1, metodo: "pix", origin: "https://shadiahasan.com", atribuicao: { afiliado: await clicar() } });
    expect(r.token).toBeTruthy();
    const pid = [...cobrancas.keys()].at(-1)!;
    await evento(pid, "PAYMENT_RECEIVED", "RECEIVED");
    expect((await comissao(pid)).valorCents).toBe(3940);
  });

  it("saque completo: mínimo, um pedido por vez, aprovação, pagamento registrado e estorno posterior", async () => {
    const pid0 = await venda();
    await vencerPrazo();
    await m.com.rotinaAfiliados();
    await expect(m.contas.pedirSaque(ids.afiliada)).rejects.toThrow(/chave Pix/);
    await expect(m.contas.salvarPix(ids.afiliada, "cpf", CPF_COMPRADORA, "Outra Pessoa")).rejects.toThrow(/mesmo CPF/);
    await m.contas.salvarPix(ids.afiliada, "cpf", CPF_AFILIADA, "Ana Afiliada");
    await expect(m.contas.pedirSaque(ids.afiliada)).rejects.toThrow(/saque mínimo/);
    await ligar({ saqueMinimoCents: 1000 });
    const resultados = await Promise.allSettled([m.contas.pedirSaque(ids.afiliada), m.contas.pedirSaque(ids.afiliada)]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const [s] = await exec(S()`SELECT * FROM "afiliadoSaques"`);
    await expect(m.saques.registrarPagamento(s.id, ids.admin, "E2E-123456")).rejects.toThrow(/aprovado/);
    await expect(m.admin.revelarPagamento(s.id, ids.admin)).rejects.toThrow();
    await m.saques.aprovarSaque(s.id, ids.admin);
    expect(await m.admin.revelarPagamento(s.id, ids.admin)).toMatchObject({ chave: CPF_AFILIADA });
    await expect(m.contas.salvarPix(ids.afiliada, "email", "x@y.com", "Ana Afiliada")).rejects.toThrow(/andamento/);
    const pagos = await Promise.allSettled([m.saques.registrarPagamento(s.id, ids.admin, "E2E-123456"), m.saques.registrarPagamento(s.id, ids.admin, "E2E-999999")]);
    expect(pagos.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect((await comissao(pid0)).status).toBe("paga");
    expect(await saldo()).toBe(0);
    await evento(pid0, "PAYMENT_REFUNDED", "REFUNDED");
    expect((await comissao(pid0)).status).toBe("estornada");
    expect(await saldo()).toBe(-3940);
    const painel = await m.contas.painel(ids.afiliada, 30);
    expect(painel!.metricas).toMatchObject({ saldoCents: -3940, recebidoCents: 3940 });
    expect(JSON.stringify(painel)).not.toMatch(/bia@teste|Bia Compradora|pay_af_/);
  });

  it("estorno com saque aguardando aprovação recusa o pedido", async () => {
    const { pid, saqueId } = await ateOSaque();
    await evento(pid, "PAYMENT_REFUNDED", "REFUNDED");
    expect((await exec(S()`SELECT status FROM "afiliadoSaques" WHERE id = ${saqueId}`))[0].status).toBe("recusado");
    await expect(m.saques.aprovarSaque(saqueId, ids.admin)).rejects.toThrow();
  });

  it("estorno descoberto na aprovação impede o pagamento", async () => {
    const { pid, saqueId } = await ateOSaque();
    cobrancas.get(pid).status = "REFUNDED";
    await expect(m.saques.aprovarSaque(saqueId, ids.admin)).rejects.toThrow(/recusado/);
  });

  it("estorno depois de aprovado exige confirmação para registrar", async () => {
    const { pid, saqueId, valor } = await ateOSaque();
    await m.saques.aprovarSaque(saqueId, ids.admin);
    await evento(pid, "PAYMENT_REFUNDED", "REFUNDED");
    await expect(m.saques.registrarPagamento(saqueId, ids.admin, "E2E-777777")).rejects.toThrow(/DIVERGENCIA/);
    await m.saques.registrarPagamento(saqueId, ids.admin, "E2E-777777", true);
    expect(await saldo()).toBe(-valor);
  });

  it("link genérico ou de curso desconhecido não perde a indicação", async () => {
    for (const curso of ["", "curso-renomeado"]) {
      const d = await m.link.destinoDoLink(curso, { ref: codigo }, { ip: "31.0.0.1", userAgent: UA });
      expect(d).toMatch(/^\/courses\?af=/);
    }
  });

  it("cobrança que sempre falha não trava a fila da conciliação", async () => {
    const quebrada = await venda();
    const { paymentId: boa } = await comprar(await clicar(), { collectionId: ids.p2 });
    await evento(boa, "PAYMENT_RECEIVED", "RECEIVED");
    await vencerPrazo();
    cobrancas.delete(quebrada);
    await m.com.rotinaAfiliados(1);
    await m.com.rotinaAfiliados(1);
    expect((await comissao(boa)).status).toBe("disponivel");
  });

  it("resposta antiga da API não apaga um webhook que chegou no meio", async () => {
    const pid = await venda();
    const velho = { ...cobrancas.get(pid) };
    vi.mocked(m.asaas.asaasRequest).mockImplementationOnce(async () => {
      await evento(pid, "PAYMENT_CHARGEBACK_DISPUTE", "CHARGEBACK_DISPUTE");
      return velho as any;
    });
    await expect(m.com.conferirComAsaas(pid)).rejects.toThrow(/mudou/);
    expect((await exec(S()`SELECT "emDisputa" FROM "afiliadoAtribuicoes" WHERE "asaasPaymentId" = ${pid}`))[0].emDisputa).toBe(1);
  });

  it("segundo estorno parcial sem o valor novo retém a comissão", async () => {
    const pid = await venda();
    await evento(pid, "PAYMENT_PARTIALLY_REFUNDED", "RECEIVED", { refunds: [{ value: 50, status: "DONE" }] });
    asaasForaDoAr = true;
    await evento(pid, "PAYMENT_PARTIALLY_REFUNDED", "RECEIVED");
    expect((await exec(S()`SELECT "estornoIncerto" FROM "afiliadoAtribuicoes" WHERE "asaasPaymentId" = ${pid}`))[0].estornoIncerto).toBe(1);
  });

  it("estorno perdido de comissão já paga barra o próximo saque", async () => {
    const { pid, saqueId } = await ateOSaque();
    await m.saques.aprovarSaque(saqueId, ids.admin);
    await m.saques.registrarPagamento(saqueId, ids.admin, "E2E-111111");
    const { paymentId } = await comprar(await clicar(), { collectionId: ids.p2 });
    await evento(paymentId, "PAYMENT_RECEIVED", "RECEIVED");
    await ligar({ saqueMinimoCents: 1000 });
    await exec(S()`UPDATE "afiliadoComissoes" SET "liberaEm" = now() - interval '1 minute'`);
    await exec(S()`UPDATE "afiliadoAtribuicoes" SET "conferidoEm" = NULL, "tentadoEm" = NULL WHERE "asaasPaymentId" = ${paymentId}`);
    await m.com.rotinaAfiliados();
    const novo = await m.contas.pedirSaque(ids.afiliada);
    cobrancas.get(pid).status = "REFUNDED"; // webhook nunca chega
    await expect(m.saques.aprovarSaque(novo.id, ids.admin)).rejects.toThrow(/recusado/);
    expect(await saldo()).toBeLessThan(0);
  });

  it("saque aprovado só é recusado com a confirmação de que não houve Pix", async () => {
    const { saqueId } = await ateOSaque();
    await m.saques.aprovarSaque(saqueId, ids.admin);
    await expect(m.saques.recusarSaque(saqueId, ids.admin, "chave errada")).rejects.toThrow(/nenhum Pix/);
    await m.saques.recusarSaque(saqueId, ids.admin, "chave errada", true);
  });

  it("cobrança pendente reaproveitada recebe a indicação feita depois", async () => {
    const primeira = await comprar(null);
    const segunda = await comprar(await clicar());
    expect(segunda.paymentId).toBe(primeira.paymentId);
    await evento(segunda.paymentId, "PAYMENT_RECEIVED", "RECEIVED");
    expect(await comissao(segunda.paymentId)).toBeDefined();
  });

  it("relatório CSV e auditoria", async () => {
    await venda();
    const csv = await m.admin.relatorio("vendas", "2020-01-01", "2099-01-01", ids.admin);
    expect(csv).toContain('"39,40"');
    expect((await m.admin.listarAuditoria()).map((a) => a.acao)).toEqual(expect.arrayContaining(["cadastro", "afiliado_ativo", "relatorio_exportado"]));
    expect((await m.admin.visaoGeral()).receitaCents).toBe(19700);
  });

  it("a conta é aprovada sem documentos e o link funciona; a comissão acumula", async () => {
    await exec(S()`DELETE FROM "afiliadoVerificacoes"`);
    await exec(S()`UPDATE afiliados SET status = 'pendente', "aprovadoEm" = NULL`);
    await m.admin.mudarStatus(await afiliadoId(), "ativo", null, ids.admin);
    const [a] = await exec(S()`SELECT status FROM afiliados WHERE codigo = ${codigo}`);
    expect(a.status).toBe("ativo");
    const aud = await exec(S()`SELECT depois FROM "afiliadoAuditoria" WHERE acao = 'afiliado_ativo' ORDER BY id DESC LIMIT 1`);
    expect(String(aud[0].depois)).toMatch(/documentos pendentes/);
    await saldoDisponivel();
    expect(await saldo()).toBeGreaterThan(0); // acumulou
  });

  it("sem documento aceito o saque fica retido e o saldo continua guardado", async () => {
    await saldoDisponivel();
    await m.contas.salvarPix(ids.afiliada, "cpf", CPF_AFILIADA, "Ana Afiliada");
    await exec(S()`DELETE FROM "afiliadoVerificacoes"`);
    const antes = await saldo();
    await expect(m.contas.pedirSaque(ids.afiliada)).rejects.toThrow(/Pagamento retido.*documentos/i);
    expect(await saldo()).toBe(antes);
    await aceitarDocumentos();
    await expect(m.contas.pedirSaque(ids.afiliada)).resolves.toBeTruthy();
  });

  it("chave que não é o CPF só libera depois que a equipe confirma o titular; trocar a chave zera a confirmação", async () => {
    await saldoDisponivel();
    await m.contas.salvarPix(ids.afiliada, "email", "ana@pix.com", "Ana Afiliada");
    await expect(m.contas.pedirSaque(ids.afiliada)).rejects.toThrow(/confirmar que a chave Pix é sua/);
    await m.pag.confirmarTitular(await afiliadoId(), ids.admin);
    const aud = await exec(S()`SELECT depois FROM "afiliadoAuditoria" WHERE acao = 'titular_pix_confirmado'`);
    expect(aud).toHaveLength(1);
    await m.contas.salvarPix(ids.afiliada, "telefone", "47999990000", "Ana Afiliada");
    await expect(m.contas.pedirSaque(ids.afiliada)).rejects.toThrow(/confirmar que a chave Pix é sua/);
    await m.pag.confirmarTitular(await afiliadoId(), ids.admin);
    await expect(m.contas.pedirSaque(ids.afiliada)).resolves.toBeTruthy();
  });

  it("documentos revogados depois do pedido barram a aprovação e o registro do pagamento", async () => {
    const { saqueId } = await ateOSaque();
    await exec(S()`DELETE FROM "afiliadoVerificacoes"`);
    await expect(m.saques.aprovarSaque(saqueId, ids.admin)).rejects.toThrow(/Pagamento retido/);
  });

  it("aceitar termos novos grava a versão e a auditoria", async () => {
    await exec(S()`UPDATE afiliados SET "termosVersao" = '2026-11-30'`);
    const p = await m.contas.painel(ids.afiliada, 30);
    expect(p!.termos.precisaAceitar).toBe(true);
    await m.contas.aceitarTermosNovos(ids.afiliada);
    expect((await m.contas.painel(ids.afiliada, 30))!.termos.precisaAceitar).toBe(false);
  });

  describe("aba Comissão: mudança de regras", () => {
    it("a mudança vale só para vendas novas, para todos os afiliados; a venda anterior não muda", async () => {
      const antiga = (await comprar(await clicar())).paymentId; // cobrança criada ANTES da mudança
      await m.admin.salvarComissao({ percentual: 30, diasLiberacao: 20, diaPagamento: 5, saqueMinimoCents: 8000 }, true, ids.admin);
      await evento(antiga, "PAYMENT_RECEIVED", "RECEIVED");
      expect(await comissao(antiga)).toMatchObject({ percentual: 20, valorCents: 3940 });

      const nova = (await comprar(await clicar(), { collectionId: ids.p2 })).paymentId; // depois da mudança
      await evento(nova, "PAYMENT_RECEIVED", "RECEIVED");
      expect(await comissao(nova)).toMatchObject({ percentual: 30, valorCents: 1710 });
      const [at] = await exec(S()`SELECT "diasLiberacao" FROM "afiliadoAtribuicoes" WHERE "asaasPaymentId" = ${nova}`);
      expect(at.diasLiberacao).toBe(20);

      // afiliado que entra depois também usa o valor novo
      await exec(S()`INSERT INTO users (email, name, "emailVerified") VALUES ('dani@teste.com', 'Dani', 1)`);
      const [dani] = await exec(S()`SELECT id FROM users WHERE email = 'dani@teste.com'`);
      const novo = await m.contas.cadastrar({ id: dani.id, email: "dani@teste.com", emailVerified: 1 }, cadastro({ nome: "Dani Nova", documento: "39053344705" }), "10.0.0.9");
      await m.admin.mudarStatus(Number((await exec(S()`SELECT id FROM afiliados WHERE codigo = ${novo.codigo}`))[0].id), "ativo", null, ids.admin);
      const { paymentId } = await comprar(await clicar("20.0.0.7", novo.codigo), { userId: ids.outra, userEmail: "caio@teste.com", userName: "Caio", cpfCnpj: "12345678909" });
      await evento(paymentId, "PAYMENT_RECEIVED", "RECEIVED");
      expect((await comissao(paymentId)).percentual).toBe(30);
    });

    it("exige confirmação, não mexe no resto da configuração e recusa valores fora do limite", async () => {
      await ligar({ aprovacao: "automatica", janelaDias: 45 });
      await expect(m.admin.salvarComissao({ percentual: 25, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 5000 }, false, ids.admin)).rejects.toThrow(/Confirme/);
      await expect(m.admin.salvarComissao({ percentual: 0, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 5000 }, true, ids.admin)).rejects.toThrow(/Comissão/);
      await expect(m.admin.salvarComissao({ percentual: 51, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 5000 }, true, ids.admin)).rejects.toThrow(/Comissão/);
      await expect(m.admin.salvarComissao({ percentual: 25, diasLiberacao: 3, diaPagamento: 10, saqueMinimoCents: 5000 }, true, ids.admin)).rejects.toThrow(/Prazo de liberação/);
      await expect(m.admin.salvarComissao({ percentual: 25, diasLiberacao: 15, diaPagamento: 31, saqueMinimoCents: 5000 }, true, ids.admin)).rejects.toThrow(/Dia de pagamento/);
      await expect(m.admin.salvarComissao({ percentual: 20, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 5000 }, true, ids.admin)).rejects.toThrow(/Nada mudou/);

      await m.admin.salvarComissao({ percentual: 25, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 5000 }, true, ids.admin);
      const cfg = await m.base.lerConfig();
      expect(cfg).toMatchObject({ percentual: 25, aprovacao: "automatica", janelaDias: 45, ativo: true, programas: [ids.p1, ids.p2] });
    });

    it("histórico mostra quem mudou, quando, o antes e o depois, e a data em vigor", async () => {
      expect((await m.admin.comissaoAdmin()).historico.find((h) => h.diferencas.some((x) => x.regra === "percentual" && x.depois === "35%"))).toBeUndefined();
      await m.admin.salvarComissao({ percentual: 35, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 5000 }, true, ids.admin);
      const c = await m.admin.comissaoAdmin();
      expect(c.config.percentual).toBe(35);
      expect(c.vigenteDesde).not.toBeNull();
      expect(c.historico[0]).toMatchObject({ quem: "Admin" });
      expect(c.historico[0].diferencas).toEqual([expect.objectContaining({ regra: "percentual", antes: "20%", depois: "35%" })]);
    });

    it("afiliado é avisado no painel, só de mudanças depois da entrada dele, e o aviso some ao confirmar", async () => {
      expect((await m.contas.painel(ids.afiliada, 30))!.avisoRegras).toBeNull(); // primeira leitura marca o ponto de partida
      await m.admin.salvarComissao({ percentual: 25, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 5000 }, true, ids.admin);
      const aviso = (await m.contas.painel(ids.afiliada, 30))!.avisoRegras;
      expect(aviso?.diferencas).toEqual([expect.objectContaining({ regra: "percentual", antes: "20%", depois: "25%" })]);
      expect(aviso?.desde).toBeTruthy();
      await m.contas.marcarRegrasVistas(ids.afiliada);
      expect((await m.contas.painel(ids.afiliada, 30))!.avisoRegras).toBeNull();

      // duas mudanças seguidas: o aviso junta e compara com o que ele viu por último
      await m.admin.salvarComissao({ percentual: 30, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 5000 }, true, ids.admin);
      await m.admin.salvarComissao({ percentual: 30, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 9000 }, true, ids.admin);
      const junto = (await m.contas.painel(ids.afiliada, 30))!.avisoRegras;
      expect(junto?.diferencas.map((x) => [x.regra, x.antes.slice(0, 3), x.depois.slice(0, 3)])).toEqual([["percentual", "25%", "30%"], ["saqueMinimoCents", "R$ ", "R$ "]]);
    });

    it("o saque mínimo novo vale já para os pedidos seguintes", async () => {
      await saldoDisponivel();
      await m.admin.salvarComissao({ percentual: 20, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 100000 }, true, ids.admin);
      await m.contas.salvarPix(ids.afiliada, "cpf", CPF_AFILIADA, "Ana Afiliada");
      await expect(m.contas.pedirSaque(ids.afiliada)).rejects.toThrow();
    });
  });
});
