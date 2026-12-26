/**
 * Documentos de afiliado contra um Postgres descartável, com a API do Groq e o
 * e-mail simulados:
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:5433/shadia_teste pnpm vitest run documentos.integracao
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const URL_TESTE = process.env.TEST_DATABASE_URL;
const descrever = URL_TESTE ? describe : describe.skip;
if (URL_TESTE) {
  process.env.DATABASE_URL = URL_TESTE;
  process.env.AFILIADOS_SEGREDO = "segredo-de-teste-com-mais-de-32-caracteres";
  delete process.env.RESEND_API_KEY;
  delete process.env.NTFY_TOPIC;
  delete process.env.EMAIL_AVISOS_ADMIN;
  delete process.env.GROQ_API_KEY_SH;
}

vi.mock("../_core/email", async (original) => {
  const real = await original<typeof import("../_core/email")>();
  return { ...real, enviarEmail: vi.fn(async () => ({ success: true })), enviarAvisoInterno: vi.fn(async () => ({ success: true })) };
});

type Mods = {
  db: typeof import("../db"); drizzle: typeof import("drizzle-orm"); base: typeof import("./base"); contas: typeof import("./contas");
  admin: typeof import("./admin"); docs: typeof import("./documentos");
};
let m: Mods;
const ids = { ana: 0, bia: 0, admin: 0 };
let ana = 0;
const CPF = "11144477735";
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("IMAGEM-SECRETA-DA-CNH")]).toString("base64");
const PDF = Buffer.from("%PDF-1.4 conta de luz").toString("base64");
const CONTA = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.from("conta de luz")]).toString("base64");

async function exec(q: any) {
  const d = await m.db.getDb();
  return ((await d!.execute(q)) as any).rows as any[];
}
const S = () => m.drizzle.sql;

const envio = (over: Record<string, unknown> = {}) => ({
  tipoIdentidade: "cnh" as const, nascimento: "1990-05-20", aceitouConsentimento: true,
  arquivos: [{ slot: "identidade_frente" as const, base64: JPG }, { slot: "endereco" as const, base64: CONTA }], ...over,
});
const hoje = () => new Date().toISOString().slice(0, 10);
const leituraBoa = () => ({ documentos: [
  { arquivo: 1, tipo: "cnh", legivel: true, cortado: false, nome: "Ana Afiliada", cpf: CPF, nascimento: "1990-05-20", validade: "2035-01-01", emissao: null, observacoes: [] },
  { arquivo: 2, tipo: "comprovante_endereco", legivel: true, cortado: false, nome: "Ana Afiliada", cpf: null, nascimento: null, validade: null, emissao: hoje(), observacoes: [] },
] });
let respostaIA: (corpo: string) => Response;
const pedidos: Array<{ url: string; init: any }> = [];
const json = (o: unknown) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(o) } }] }), { status: 200 });
/** Um pedido por arquivo: a resposta é escolhida pelo campo citado no pedido. */
const responder = (o: any) => (corpo: string) => {
  if (!o.documentos) return json(o);
  const endereco = corpo.includes('campo \\"Comprovante de endereço');
  const { arquivo: _, ...lido } = o.documentos[endereco ? 1 : 0];
  return json(lido);
};

const ultima = async () => (await exec(S()`SELECT * FROM "afiliadoVerificacoes" ORDER BY id DESC LIMIT 1`))[0];
async function esperar(situacao: string) {
  await vi.waitFor(async () => expect((await ultima()).situacao).toBe(situacao), { timeout: 4000, interval: 25 });
}

descrever("documentos de afiliado (Postgres real)", () => {
  beforeAll(async () => {
    m = {
      db: await import("../db"), drizzle: await import("drizzle-orm"), base: await import("./base"), contas: await import("./contas"),
      admin: await import("./admin"), pag: await import("./pagamento"), docs: await import("./documentos"),
    };
    await exec(S()`DROP TABLE IF EXISTS "afiliados", "afiliadoDadosPagamento", "afiliadoCliques", "afiliadoAtribuicoes", "afiliadoComissoes", "afiliadoExtrato", "afiliadoSaques", "afiliadoMateriais", "afiliadoAuditoria", "afiliadoVerificacoes", "afiliadoDocumentos"`);
    expect(await m.base.garantirSchemaAfiliados()).toBe(true);
  });

  beforeEach(async () => {
    delete process.env.GROQ_API_KEY_SH;
    pedidos.length = 0;
    respostaIA = responder(leituraBoa());
    vi.stubGlobal("fetch", vi.fn(async (url: any, init: any) => { pedidos.push({ url: String(url), init }); return respostaIA(String(init.body)); }));
    await exec(S()`TRUNCATE "afiliados", "afiliadoAuditoria", "afiliadoVerificacoes", "afiliadoDocumentos", "siteSettings", "siteSettingsHistory", users RESTART IDENTITY CASCADE`);
    const u = await exec(S()`INSERT INTO users (email, name, "emailVerified") VALUES ('ana@teste.com', 'Ana Afiliada', 1), ('bia@teste.com', 'Bia', 1), ('admin@teste.com', 'Admin', 1) RETURNING id`);
    [ids.ana, ids.bia, ids.admin] = u.map((r) => r.id);
    await m.base.gravarConfig({ ...(await m.base.lerConfig()), ativo: true, aprovacao: "manual" }, ids.admin);
    const r = await m.contas.cadastrar({ id: ids.ana, email: "ana@teste.com", emailVerified: 1 }, { nome: "Ana Afiliada", whatsapp: "47999990000", documento: CPF, aceitouTermos: true }, null);
    expect(r.status).toBe("pendente"); // a aprovação é manual e não depende de documentos
    ana = Number((await m.contas.afiliadoDoUsuario(ids.ana))!.id);
  });
  afterAll(() => vi.unstubAllGlobals());

  it("guarda tudo cifrado e, sem chave da IA, deixa para a equipe", async () => {
    const { verificacaoId } = await m.docs.enviarDocumentos(ids.ana, envio());
    await esperar("manual");
    expect(pedidos).toHaveLength(0);
    const arquivos = await exec(S()`SELECT * FROM "afiliadoDocumentos" WHERE "verificacaoId" = ${verificacaoId} ORDER BY id`);
    expect(arquivos).toHaveLength(2);
    expect(arquivos[0].conteudo.includes(Buffer.from("IMAGEM-SECRETA"))).toBe(false);
    const v = await ultima();
    expect(v.nascimentoCifrado).not.toContain("1990");
    const aberto = await m.docs.abrirArquivo(arquivos[0].id, ids.admin);
    expect(aberto.base64).toBe(JPG);
    expect((await m.admin.listarAuditoria()).map((a) => a.acao)).toContain("documento_aberto");
  });

  it("com a IA: sem inconsistências, mas só a equipe aprova", async () => {
    process.env.GROQ_API_KEY_SH = "chave-falsa";
    const { verificacaoId } = await m.docs.enviarDocumentos(ids.ana, envio());
    await esperar("sem_inconsistencias");
    expect(pedidos).toHaveLength(2);
    expect(pedidos[0].url).toBe("https://api.groq.com/openai/v1/chat/completions");
    expect(pedidos[0].init.headers.authorization).toBe("Bearer chave-falsa");
    const corpo = JSON.parse(pedidos[0].init.body);
    expect(corpo).toMatchObject({ model: "qwen/qwen3.8-27b", reasoning_effort: "none", response_format: { type: "json_object" } });
    expect(pedidos[0].init.body.match(/data:image\/jpeg;base64/g)).toHaveLength(1);
    expect((await m.contas.afiliadoDoUsuario(ids.ana))!.status).toBe("pendente");
    // A conta pode ser aprovada sem documentos aceitos; o pagamento é que fica retido
    await m.admin.mudarStatus(ana, "ativo", null, ids.admin);
    expect((await m.pag.estadoDoPagamento(ana)).documentosOk).toBe(false);
    await m.docs.decidir(verificacaoId, true, null, ids.admin);
    expect((await m.pag.estadoDoPagamento(ana)).documentosOk).toBe(true);
    expect((await m.contas.painel(ids.ana, 7))!.documentos.situacao).toBe("aceito");
    await expect(m.docs.enviarDocumentos(ids.ana, envio())).rejects.toThrow(/já foram aceitos/);
    await expect(m.docs.decidir(verificacaoId, false, "x", ids.admin)).rejects.toThrow(/já foi decidido/);
  });

  it("aponta o que não bate e o afiliado não vê os apontamentos", async () => {
    process.env.GROQ_API_KEY_SH = "chave-falsa";
    const r = leituraBoa();
    r.documentos[1].nome = "Carlos Prado";
    respostaIA = responder(r);
    await m.docs.enviarDocumentos(ids.ana, envio());
    await esperar("conferir");
    const equipe = await m.docs.verificacaoParaEquipe(ana);
    expect(equipe.envio!.pontos.join()).toMatch(/outra pessoa/);
    const painel = (await m.contas.painel(ids.ana, 7))!;
    expect(painel.documentos).toMatchObject({ situacao: "em_analise", motivo: null });
    expect(JSON.stringify(painel)).not.toContain("outra pessoa");
  });

  it("PDF não vai para a IA e vira ponto de conferência", async () => {
    process.env.GROQ_API_KEY_SH = "chave-falsa";
    await m.docs.enviarDocumentos(ids.ana, envio({ arquivos: [{ slot: "identidade_frente", base64: JPG }, { slot: "endereco", base64: PDF }] }));
    await esperar("conferir");
    expect(pedidos).toHaveLength(1);
    expect((await m.docs.verificacaoParaEquipe(ana)).envio!.pontos.join()).toMatch(/Comprovante de endereço: a IA não lê/);
  });

  it("só PDF: conferência manual, sem chamar a IA", async () => {
    process.env.GROQ_API_KEY_SH = "chave-falsa";
    await m.docs.enviarDocumentos(ids.ana, envio({ arquivos: [{ slot: "identidade_frente", base64: PDF }, { slot: "endereco", base64: PDF }] }));
    await esperar("manual");
    expect(pedidos).toHaveLength(0);
  });

  it("limite do Groq: espera o prazo pedido e repete o pedido", async () => {
    process.env.GROQ_API_KEY_SH = "chave-falsa";
    const boa = responder(leituraBoa());
    respostaIA = (c) => (pedidos.length === 1 ? new Response("", { status: 429, headers: { "retry-after": "0" } }) : boa(c));
    await m.docs.enviarDocumentos(ids.ana, envio());
    await esperar("sem_inconsistencias");
    expect(pedidos).toHaveLength(3);
  });

  it("falha da IA: tenta de novo e depois entrega à equipe, sem perder o envio", async () => {
    process.env.GROQ_API_KEY_SH = "chave-falsa";
    respostaIA = () => new Response("erro com dados", { status: 500 });
    const { verificacaoId } = await m.docs.enviarDocumentos(ids.ana, envio());
    await vi.waitFor(async () => expect(await ultima()).toMatchObject({ situacao: "aguardando", tentativas: 1 }));
    for (let i = 0; i < 2; i++) {
      await exec(S()`UPDATE "afiliadoVerificacoes" SET "tentadoEm" = now() - interval '1 hour'`);
      await m.docs.rotinaDocumentos();
    }
    expect(await ultima()).toMatchObject({ situacao: "manual", tentativas: 3 });
    respostaIA = responder(leituraBoa());
    expect(await m.docs.reanalisar(verificacaoId, ids.admin)).toBe("sem_inconsistencias");
  });

  it("resposta fora do formato não vira aprovação", async () => {
    process.env.GROQ_API_KEY_SH = "chave-falsa";
    respostaIA = responder({ aprovado: true });
    await m.docs.enviarDocumentos(ids.ana, envio());
    await vi.waitFor(async () => expect((await ultima()).tentativas).toBe(1));
    await vi.waitFor(async () => expect((await ultima()).situacao).toBe("aguardando"));
  });

  it("recusa pede motivo e libera novo envio; um envio aberto por vez", async () => {
    const { verificacaoId } = await m.docs.enviarDocumentos(ids.ana, envio());
    await expect(m.docs.enviarDocumentos(ids.ana, envio())).rejects.toThrow(/em análise/);
    await expect(m.docs.decidir(verificacaoId, false, " ", ids.admin)).rejects.toThrow(/reenviado/);
    await m.docs.decidir(verificacaoId, false, "Foto cortada", ids.admin);
    expect((await m.contas.painel(ids.ana, 7))!.documentos).toMatchObject({ situacao: "reenviar", motivo: "Foto cortada" });
    await m.docs.enviarDocumentos(ids.ana, envio());
  });

  it("dois envios simultâneos: só um entra", async () => {
    const r = await Promise.allSettled([m.docs.enviarDocumentos(ids.ana, envio()), m.docs.enviarDocumentos(ids.ana, envio())]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await exec(S()`SELECT id FROM "afiliadoDocumentos"`)).toHaveLength(2);
  });

  it("recusa envio inválido", async () => {
    await expect(m.docs.enviarDocumentos(ids.ana, envio({ aceitouConsentimento: false }))).rejects.toThrow(/autorizar/);
    await expect(m.docs.enviarDocumentos(ids.ana, envio({ nascimento: "2015-01-01" }))).rejects.toThrow(/maiores de 18/);
    await expect(m.docs.enviarDocumentos(ids.ana, envio({ tipoIdentidade: "rg" }))).rejects.toThrow(/verso/);
    const falso = Buffer.from("<script>alert(1)</script>").toString("base64");
    await expect(m.docs.enviarDocumentos(ids.ana, envio({ arquivos: [{ slot: "identidade_frente", base64: falso }, { slot: "endereco", base64: PDF }] }))).rejects.toThrow(/JPG ou PNG/);
    await expect(m.docs.enviarDocumentos(ids.bia, envio())).rejects.toThrow(/cadastro de afiliado/);
    await m.admin.mudarStatus(ana, "bloqueado", "fraude", ids.admin);
    await expect(m.docs.enviarDocumentos(ids.ana, envio())).rejects.toThrow(/bloqueado/);
    expect(await exec(S()`SELECT id FROM "afiliadoDocumentos"`)).toHaveLength(0);
  });

  it("apaga 90 dias depois da decisão, ou 180 sem decisão, e guarda o resultado", async () => {
    const { verificacaoId } = await m.docs.enviarDocumentos(ids.ana, envio());
    await esperar("manual");
    await m.docs.decidir(verificacaoId, true, null, ids.admin);
    await exec(S()`UPDATE "afiliadoVerificacoes" SET "decididoEm" = now() - interval '89 days', "enviadoEm" = now() - interval '300 days'`);
    expect((await m.docs.rotinaDocumentos()).apagados).toBe(0);
    await exec(S()`UPDATE "afiliadoVerificacoes" SET "decididoEm" = now() - interval '91 days'`);
    expect((await m.docs.rotinaDocumentos()).apagados).toBe(1);
    expect(await ultima()).toMatchObject({ decisao: "aceito", nascimentoCifrado: null, achadosCifrado: null });
    expect((await exec(S()`SELECT count(*)::int AS n FROM "afiliadoDocumentos" WHERE conteudo IS NOT NULL`))[0].n).toBe(0);
    const doc = (await exec(S()`SELECT id FROM "afiliadoDocumentos" LIMIT 1`))[0];
    await expect(m.docs.abrirArquivo(doc.id, ids.admin)).rejects.toThrow(/apagado/);
    expect((await m.contas.painel(ids.ana, 7))!.documentos.situacao).toBe("aceito");

    await exec(S()`TRUNCATE "afiliadoVerificacoes", "afiliadoDocumentos"`);
    await m.docs.enviarDocumentos(ids.ana, envio());
    await esperar("manual");
    await exec(S()`UPDATE "afiliadoVerificacoes" SET "enviadoEm" = now() - interval '181 days'`);
    expect((await m.docs.rotinaDocumentos()).apagados).toBe(1);
    expect((await m.contas.painel(ids.ana, 7))!.documentos.situacao).toBe("nao_enviado");
    await m.docs.enviarDocumentos(ids.ana, envio());
  });

  it("exclusão a pedido apaga na hora", async () => {
    await m.docs.enviarDocumentos(ids.ana, envio());
    await esperar("manual");
    expect(await m.docs.apagarDocumentos(ana, ids.admin)).toBe(1);
    expect((await m.docs.verificacaoParaEquipe(ana)).envio!.arquivos).toHaveLength(0);
  });
});
