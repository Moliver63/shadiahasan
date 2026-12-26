/**
 * Campanha de 12 meses contra um Postgres descartável (sem Asaas: as comissões entram direto,
 * porque o que se testa é contagem, limites, escolha única, ranking e orçamento).
 *   TEST_DATABASE_URL=postgresql://postgres@localhost:5433/shadia_teste pnpm vitest run campanha.integracao
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

const URL_TESTE = process.env.TEST_DATABASE_URL;
const descrever = URL_TESTE ? describe : describe.skip;
if (URL_TESTE) {
  process.env.DATABASE_URL = URL_TESTE;
  process.env.AFILIADOS_SEGREDO = "segredo-de-teste-com-mais-de-32-caracteres";
}

type Mods = { db: typeof import("../db"); drizzle: typeof import("drizzle-orm"); base: typeof import("./base"); camp: typeof import("./campanha") };
let m: Mods;
let seq = 0;
const S = () => m.drizzle.sql;
async function exec(q: any) {
  const d = await m.db.getDb();
  return ((await d!.execute(q)) as any).rows as any[];
}

const ADMIN = 1;
const ENTRADA = { ativa: true, metaIphone: 200, metaDubai: 300, vagasEquipe: 3, modeloIphone: "iPhone de teste 256 GB", custoPassagemCents: 1_300_000, custoIphoneCents: 900_000, prazoEntregaDias: 60 };

async function ligar() {
  return m.camp.gravarConfigCampanha(ENTRADA, ADMIN);
}

async function afiliado(nome: string, status = "ativo", docs = true): Promise<number> {
  const n = ++seq;
  const [r] = await exec(S()`
    INSERT INTO "afiliados" ("userId", "codigo", "status", "nome", "email", "whatsapp", "documentoCifrado", "documentoHash", "documentoFinal", "termosVersao")
    VALUES (${9000 + n}, ${"AF" + String(10000 + n)}, ${status}, ${nome}, ${`a${n}@teste.com`}, '11999990000', 'x', ${"h" + n + "-" + Date.now()}, '0000', 'teste')
    RETURNING "id"`);
  if (docs) {
    await exec(S()`INSERT INTO "afiliadoVerificacoes" ("afiliadoId", "tipoIdentidade", "consentimentoVersao", "decisao", "decididoEm") VALUES (${r.id}, 'cnh', 'teste', 'aceito', now())`);
  }
  return r.id;
}

/** Cria n vendas no status dado. `criadoEm` e `validaEm` em ISO; padrão: agora. */
async function vendas(afiliadoId: number, n: number, status = "disponivel", quando?: string, validaEm?: string) {
  const tag = `${afiliadoId}_${++seq}_${Date.now()}`;
  await exec(S()`
    INSERT INTO "afiliadoComissoes" ("asaasPaymentId", "afiliadoId", "collectionId", "baseCents", "percentual", "valorCents", "status", "liberaEm", "validaEm", "criadoEm", "atualizadoEm")
    SELECT ${"pay_" + tag + "_"} || g, ${afiliadoId}, 9, 5700, 20, 1140, ${status}, now(),
           ${status === "disponivel" || status === "paga" ? (validaEm ?? quando ?? new Date().toISOString()) : null}::timestamptz,
           COALESCE(${quando ?? null}::timestamptz, now()), COALESCE(${validaEm ?? quando ?? null}::timestamptz, now())
      FROM generate_series(1, ${n}) g`);
}

const contar = async (id: number) => (await m.camp.vendasValidasDe(id, await m.camp.lerConfigCampanha())).vendas;

descrever("campanha de afiliados (integração)", () => {
  beforeAll(async () => {
    m = {
      db: await import("../db"), drizzle: await import("drizzle-orm"),
      base: await import("./base"), camp: await import("./campanha"),
    };
    expect(await m.base.garantirSchemaAfiliados()).toBe(true);
  });

  beforeEach(async () => {
    await exec(S()`DELETE FROM "afiliadoCampanhaEscolhas"`);
    await exec(S()`DELETE FROM "afiliadoComissoes"`);
    await exec(S()`DELETE FROM "afiliadoVerificacoes"`);
    await exec(S()`DELETE FROM "afiliados"`);
    await exec(S()`DELETE FROM "siteSettings" WHERE "key" = 'campanhaAfiliadosConfig'`);
  });

  it("nasce desligada: painel e página pública não mostram nada", async () => {
    const id = await afiliado("Ana Teste");
    expect((await m.camp.painelCampanha(id)).ligada).toBe(false);
    expect((await m.camp.publicoCampanha()).ligada).toBe(false);
    await expect(m.camp.escolherPremio(id, "iphone", true, "x")).rejects.toThrow();
  });

  it("não liga sem o modelo do iPhone e define 12 meses ao ligar", async () => {
    await expect(m.camp.gravarConfigCampanha({ ...ENTRADA, modeloIphone: "  " }, ADMIN)).rejects.toThrow(/modelo/i);
    const c = await ligar();
    expect(Date.parse(c.fim!) - Date.parse(c.inicio!)).toBeGreaterThan(364 * 86_400_000);
    expect(Date.parse(c.fim!) - Date.parse(c.inicio!)).toBeLessThanOrEqual(366 * 86_400_000);
  });

  it("limite de 199 e 200: iPhone só libera em 200", async () => {
    await ligar();
    const id = await afiliado("Bia Souza");
    await vendas(id, 199);
    const p199 = (await m.camp.painelCampanha(id)) as any;
    expect(p199.vendas).toBe(199);
    expect(p199.situacao.texto).toBe("Falta 1 venda para garantir o iPhone.");
    await expect(m.camp.escolherPremio(id, "iphone", true, p199.regrasVersao)).rejects.toThrow(/200 vendas/);
    await vendas(id, 1);
    const p200 = (await m.camp.painelCampanha(id)) as any;
    expect(p200.situacao.acoes).toEqual(["escolher_iphone", "continuar_dubai"]);
    await expect(m.camp.escolherPremio(id, "dubai", true, p200.regrasVersao)).rejects.toThrow(/300 vendas/);
    await expect(m.camp.escolherPremio(id, "iphone", true, p200.regrasVersao)).resolves.toMatchObject({ tipo: "iphone", vendas: 200 });
  });

  it("290 mostra a mensagem pedida; 299 não libera Dubai; 300 libera", async () => {
    await ligar();
    const id = await afiliado("Caio Lima");
    await vendas(id, 290);
    let p = (await m.camp.painelCampanha(id)) as any;
    expect(p.situacao.texto).toBe("iPhone garantido. Faltam 10 vendas para você poder escolher Dubai.");
    await vendas(id, 9);
    p = (await m.camp.painelCampanha(id)) as any;
    expect(p.situacao.acoes).not.toContain("escolher_dubai");
    await expect(m.camp.escolherPremio(id, "dubai", true, p.regrasVersao)).rejects.toThrow();
    await vendas(id, 1);
    p = (await m.camp.painelCampanha(id)) as any;
    expect(p.situacao.acoes).toEqual(["escolher_iphone", "escolher_dubai"]);
    await expect(m.camp.escolherPremio(id, "dubai", true, p.regrasVersao)).resolves.toMatchObject({ tipo: "dubai" });
  });

  it("resgate duplicado é recusado, inclusive com cliques simultâneos", async () => {
    await ligar();
    const id = await afiliado("Duda Alves");
    await vendas(id, 320);
    const { regrasVersao } = (await m.camp.painelCampanha(id)) as any;
    const resultados = await Promise.allSettled(Array.from({ length: 8 }, (_, i) => m.camp.escolherPremio(id, i % 2 ? "iphone" : "dubai", true, regrasVersao)));
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const [{ n }] = await exec(S()`SELECT count(*)::int AS "n" FROM "afiliadoCampanhaEscolhas" WHERE "afiliadoId" = ${id}`);
    expect(n).toBe(1);
    await expect(m.camp.escolherPremio(id, "iphone", true, regrasVersao)).rejects.toThrow(/um prêmio só/);
  });

  it("exige confirmação das regras e a versão certa", async () => {
    await ligar();
    const id = await afiliado("Eva Rocha");
    await vendas(id, 250);
    const { regrasVersao } = (await m.camp.painelCampanha(id)) as any;
    await expect(m.camp.escolherPremio(id, "iphone", false, regrasVersao)).rejects.toThrow(/Confirme/);
    await expect(m.camp.escolherPremio(id, "iphone", true, "versao-velha")).rejects.toThrow(/atualizadas/);
  });

  it("estorno derruba a contagem: 200 vira 199 e o iPhone fecha", async () => {
    await ligar();
    const id = await afiliado("Fabi Dias");
    await vendas(id, 200);
    await exec(S()`UPDATE "afiliadoComissoes" SET "status" = 'estornada' WHERE "id" = (SELECT min("id") FROM "afiliadoComissoes" WHERE "afiliadoId" = ${id})`);
    expect(await contar(id)).toBe(199);
    const { regrasVersao } = (await m.camp.painelCampanha(id)) as any;
    await expect(m.camp.escolherPremio(id, "iphone", true, regrasVersao)).rejects.toThrow();
  });

  it("estorno depois da escolha: a equipe vê a meta perdida e não confirma", async () => {
    await ligar();
    const id = await afiliado("Gabi Melo");
    await vendas(id, 200);
    const { regrasVersao } = (await m.camp.painelCampanha(id)) as any;
    await m.camp.escolherPremio(id, "iphone", true, regrasVersao);
    await exec(S()`UPDATE "afiliadoComissoes" SET "status" = 'estornada' WHERE "id" = (SELECT min("id") FROM "afiliadoComissoes" WHERE "afiliadoId" = ${id})`);
    const v = await m.camp.visaoAdminCampanha();
    expect(v.escolhas[0].metaMantida).toBe(false);
    expect(v.escolhas[0].vendasAgora).toBe(0 + 199);
    await expect(m.camp.mudarStatusEscolha(v.escolhas[0].id, "confirmado", null, ADMIN)).rejects.toThrow(/deixou de valer/);
    // cancelar é permitido
    await m.camp.mudarStatusEscolha(v.escolhas[0].id, "cancelado", "estorno", ADMIN);
  });

  it("só contam vendas liberadas, dentro da janela, de afiliado ativo", async () => {
    await ligar();
    const id = await afiliado("Hugo Reis");
    await vendas(id, 5, "disponivel");
    await vendas(id, 3, "paga");
    await vendas(id, 4, "pendente");
    await vendas(id, 4, "aprovada");
    await vendas(id, 2, "cancelada");
    await vendas(id, 2, "estornada");
    await vendas(id, 7, "disponivel", "2020-01-01T00:00:00Z"); // antes da campanha
    await vendas(id, 6, "disponivel", "2099-01-01T00:00:00Z"); // depois do fim
    expect(await contar(id)).toBe(8);
  });

  it("cada pedido conta uma vez: o mesmo pagamento não entra duas vezes", async () => {
    await ligar();
    const id = await afiliado("Iara Costa");
    await vendas(id, 1);
    const [c] = await exec(S()`SELECT * FROM "afiliadoComissoes" WHERE "afiliadoId" = ${id}`);
    await expect(exec(S()`
      INSERT INTO "afiliadoComissoes" ("asaasPaymentId", "afiliadoId", "collectionId", "baseCents", "percentual", "valorCents", "status", "liberaEm")
      VALUES (${c.asaasPaymentId}, ${id}, 9, 5700, 20, 1140, 'disponivel', now())`)).rejects.toThrow();
    expect(await contar(id)).toBe(1);
  });

  it("afiliado suspenso não resgata e some do ranking", async () => {
    await ligar();
    const id = await afiliado("João Pires", "suspenso");
    await vendas(id, 250);
    const { regrasVersao } = (await m.camp.painelCampanha(id)) as any;
    await expect(m.camp.escolherPremio(id, "iphone", true, regrasVersao)).rejects.toThrow(/ativos/);
    expect((await m.camp.visaoAdminCampanha()).ranking).toHaveLength(0);
  });

  it("ranking: mais vendas primeiro, empate por quem chegou antes, e só o Top 10 aparece", async () => {
    await ligar();
    const ids: number[] = [];
    for (let i = 0; i < 12; i++) ids.push(await afiliado(`Pessoa${i} Sobrenome${i}`));
    for (let i = 0; i < 12; i++) await vendas(ids[i], 10 + i); // quem tem mais id tem mais vendas
    // empate: o de baixo e o de cima com 21; o de cima chegou depois
    const antes = new Date(Date.now() - 3_600_000).toISOString();
    const depois = new Date(Date.now() + 3_600_000).toISOString();
    const a = await afiliado("Empate Antes");
    const b = await afiliado("Empate Depois");
    await vendas(a, 30, "disponivel", undefined, antes);
    await vendas(b, 30, "disponivel", undefined, depois);
    const p = (await m.camp.painelCampanha(ids[0])) as any;
    expect(p.top10).toHaveLength(10);
    expect(p.top10[0]).toMatchObject({ posicao: 1, vendas: 30, nome: "Empate A." });
    expect(p.top10[1]).toMatchObject({ posicao: 2, vendas: 30, nome: "Empate D." });
    expect(p.top10[2].vendas).toBe(21);
    // o primeiro afiliado (10 vendas) está na posição 14 e vê a própria posição
    expect(p.posicao).toBe(14);
    expect(p.top10.some((x: any) => x.voce)).toBe(false);
    expect(JSON.stringify(p.top10)).not.toMatch(/Sobrenome|@teste/);
  });

  it("vários afiliados chegando à meta ao mesmo tempo escolhem sem interferir", async () => {
    await ligar();
    const ids: number[] = [];
    for (let i = 0; i < 6; i++) ids.push(await afiliado(`Meta${i} Teste`));
    for (const id of ids) await vendas(id, 300);
    const { regrasVersao } = (await m.camp.painelCampanha(ids[0])) as any;
    const r = await Promise.allSettled(ids.map((id, i) => m.camp.escolherPremio(id, i % 2 ? "iphone" : "dubai", true, regrasVersao)));
    expect(r.every((x) => x.status === "fulfilled")).toBe(true);
    const v = await m.camp.visaoAdminCampanha();
    expect(v.escolhas).toHaveLength(6);
    expect(v.totais.naMetaDeDubai).toBe(6);
    expect(v.orcamento.dubaiEscolhidos).toBe(3);
    expect(v.orcamento.iphonesEscolhidos).toBe(3);
    expect(v.orcamento.comprometidoCents).toBe(3 * 1_300_000 + 3 * 900_000);
    expect(v.orcamento.piorCasoCents).toBe(v.orcamento.comprometidoCents);
  });

  it("orçamento mostra o pior caso de quem já está na meta e ainda não escolheu", async () => {
    await ligar();
    const a = await afiliado("Meta Dubai");
    const b = await afiliado("Meta Iphone");
    await vendas(a, 300);
    await vendas(b, 200);
    const v = await m.camp.visaoAdminCampanha();
    expect(v.orcamento.comprometidoCents).toBe(0);
    expect(v.orcamento.piorCasoCents).toBe(1_300_000 + 900_000);
    expect(v.totais).toMatchObject({ naMetaDeIphone: 2, naMetaDeDubai: 1 });
  });

  it("status do prêmio segue o caminho permitido e registra auditoria", async () => {
    await ligar();
    const id = await afiliado("Lia Nunes");
    await vendas(id, 210);
    const { regrasVersao } = (await m.camp.painelCampanha(id)) as any;
    await m.camp.escolherPremio(id, "iphone", true, regrasVersao);
    const [e] = (await m.camp.visaoAdminCampanha()).escolhas;
    await expect(m.camp.mudarStatusEscolha(e.id, "entregue", null, ADMIN)).rejects.toThrow(/não é permitido/);
    await m.camp.mudarStatusEscolha(e.id, "confirmado", null, ADMIN);
    await m.camp.mudarStatusEscolha(e.id, "em_entrega", "enviado", ADMIN);
    await m.camp.mudarStatusEscolha(e.id, "entregue", "recebido", ADMIN);
    await expect(m.camp.mudarStatusEscolha(e.id, "cancelado", null, ADMIN)).rejects.toThrow(/não é permitido/);
    const aud = await exec(S()`SELECT "acao" FROM "afiliadoAuditoria" WHERE "alvoId" = ${id} ORDER BY "id"`);
    expect(aud.map((x) => x.acao)).toEqual(["premio_escolhido", "premio_status", "premio_status", "premio_status"]);
  });

  it("depois de haver prêmio escolhido, não reinicia o período nem muda as metas", async () => {
    await ligar();
    const id = await afiliado("Maya Cruz");
    await vendas(id, 205);
    const { regrasVersao } = (await m.camp.painelCampanha(id)) as any;
    await m.camp.escolherPremio(id, "iphone", true, regrasVersao);
    await expect(m.camp.gravarConfigCampanha({ ...ENTRADA, reiniciarPeriodo: true }, ADMIN)).rejects.toThrow(/reiniciar/);
    await expect(m.camp.gravarConfigCampanha({ ...ENTRADA, metaIphone: 150 }, ADMIN)).rejects.toThrow(/metas/);
  });

  it("equipe: 3 primeiros elegíveis, pulando quem não tem documento aceito", async () => {
    await ligar();
    const nomes = ["Um", "Dois", "Tres", "Quatro", "Cinco"];
    const ids: number[] = [];
    for (let i = 0; i < nomes.length; i++) ids.push(await afiliado(`${nomes[i]} Teste`, "ativo", i !== 1));
    for (let i = 0; i < ids.length; i++) await vendas(ids[i], 50 - i * 5);
    const v = await m.camp.visaoAdminCampanha();
    expect(v.equipe.map((x) => x.nome)).toEqual(["Um Teste", "Tres Teste", "Quatro Teste"]);
  });
});
