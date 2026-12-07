import { describe, expect, it } from "vitest";
import {
  CONFIG_CAMPANHA_PADRAO, candidatosAEquipe, dentroDaJanela, estadoDaCampanha, fimDaCampanha, lerConfigCampanhaGravada,
  metaMantida, nomeNoRanking, orcamento, ordenarRanking, regrasDoResgate, situacaoDasMetas, validarConfigCampanha, validarEscolha,
  type ConfigCampanha,
} from "../../shared/campanhaAfiliados";

const metas = { metaIphone: 200, metaDubai: 300 };

describe("situacaoDasMetas nos limites", () => {
  it("199 vendas: falta 1 para o iPhone, sem ação", () => {
    const s = situacaoDasMetas(199, null, metas);
    expect(s.fase).toBe("abaixo_iphone");
    expect(s.texto).toBe("Falta 1 venda para garantir o iPhone.");
    expect(s.acoes).toEqual([]);
  });
  it("200 vendas: iPhone garantido, escolhe o iPhone ou continua para Dubai", () => {
    const s = situacaoDasMetas(200, null, metas);
    expect(s.fase).toBe("iphone_garantido");
    expect(s.acoes).toEqual(["escolher_iphone", "continuar_dubai"]);
    expect(s.faltaDubai).toBe(100);
  });
  it("290 vendas mostra exatamente a mensagem pedida", () => {
    const s = situacaoDasMetas(290, null, metas);
    expect(s.texto).toBe("iPhone garantido. Faltam 10 vendas para você poder escolher Dubai.");
  });
  it("299 vendas: falta 1 e Dubai ainda não libera", () => {
    const s = situacaoDasMetas(299, null, metas);
    expect(s.texto).toBe("iPhone garantido. Falta 1 venda para você poder escolher Dubai.");
    expect(s.acoes).not.toContain("escolher_dubai");
  });
  it("300 vendas: escolhe entre o iPhone e Dubai", () => {
    const s = situacaoDasMetas(300, null, metas);
    expect(s.fase).toBe("dubai_liberado");
    expect(s.acoes).toEqual(["escolher_iphone", "escolher_dubai"]);
  });
  it("acima de 300 continua liberado e o progresso trava em 100", () => {
    const s = situacaoDasMetas(420, null, metas);
    expect(s.fase).toBe("dubai_liberado");
    expect(s.progressoPercentual).toBe(100);
  });
  it("depois de escolher, nenhuma ação sobra", () => {
    expect(situacaoDasMetas(310, "dubai", metas).acoes).toEqual([]);
    expect(situacaoDasMetas(310, "dubai", metas).fase).toBe("escolhido");
  });
  it("vendas negativas ou quebradas viram zero", () => {
    expect(situacaoDasMetas(-5, null, metas).vendas).toBe(0);
    expect(situacaoDasMetas(12.9, null, metas).vendas).toBe(12);
  });
});

describe("validarEscolha", () => {
  const ligada = "em_andamento" as const;
  it("recusa iPhone com 199 e aceita com 200", () => {
    expect(validarEscolha("iphone", 199, false, metas, ligada).ok).toBe(false);
    expect(validarEscolha("iphone", 200, false, metas, ligada).ok).toBe(true);
  });
  it("recusa Dubai com 299 e aceita com 300", () => {
    expect(validarEscolha("dubai", 299, false, metas, ligada).ok).toBe(false);
    expect(validarEscolha("dubai", 300, false, metas, ligada).ok).toBe(true);
  });
  it("resgate duplicado é recusado mesmo com vendas de sobra", () => {
    const r = validarEscolha("iphone", 500, true, metas, ligada);
    expect(r).toEqual({ ok: false, motivo: expect.stringContaining("um prêmio só") });
  });
  it("campanha desligada recusa tudo", () => {
    expect(validarEscolha("iphone", 500, false, metas, "desligada").ok).toBe(false);
  });
  it("campanha encerrada ainda deixa escolher (a conferência é depois)", () => {
    expect(validarEscolha("iphone", 250, false, metas, "encerrada").ok).toBe(true);
  });
  it("prêmio desconhecido é recusado", () => {
    expect(validarEscolha("carro" as any, 999, false, metas, ligada).ok).toBe(false);
  });
});

describe("metaMantida depois de estorno", () => {
  it("iPhone escolhido com 200 e um estorno depois: meta caiu", () => {
    expect(metaMantida("iphone", 199, metas)).toBe(false);
    expect(metaMantida("iphone", 200, metas)).toBe(true);
    expect(metaMantida("dubai", 299, metas)).toBe(false);
  });
});

describe("ordenarRanking", () => {
  it("mais vendas primeiro", () => {
    const r = ordenarRanking([
      { afiliadoId: 1, vendas: 10, chegouEmMs: 5 },
      { afiliadoId: 2, vendas: 12, chegouEmMs: 9 },
    ]);
    expect(r.map((x) => x.afiliadoId)).toEqual([2, 1]);
    expect(r.map((x) => x.posicao)).toEqual([1, 2]);
  });
  it("empate em vendas: quem chegou primeiro ganha", () => {
    const r = ordenarRanking([
      { afiliadoId: 7, vendas: 50, chegouEmMs: 2000 },
      { afiliadoId: 3, vendas: 50, chegouEmMs: 1000 },
    ]);
    expect(r[0].afiliadoId).toBe(3);
  });
  it("empate total: cadastro mais antigo (menor id), sempre na mesma ordem", () => {
    const dados = [
      { afiliadoId: 9, vendas: 5, chegouEmMs: 100 },
      { afiliadoId: 4, vendas: 5, chegouEmMs: 100 },
      { afiliadoId: 6, vendas: 5, chegouEmMs: 100 },
    ];
    const a = ordenarRanking(dados).map((x) => x.afiliadoId);
    const b = ordenarRanking([...dados].reverse()).map((x) => x.afiliadoId);
    expect(a).toEqual([4, 6, 9]);
    expect(b).toEqual(a);
  });
  it("quem não tem venda não entra", () => {
    expect(ordenarRanking([{ afiliadoId: 1, vendas: 0, chegouEmMs: 1 }])).toEqual([]);
  });
  it("vários afiliados na meta ao mesmo tempo ficam todos no ranking, sem posição repetida", () => {
    const r = ordenarRanking(Array.from({ length: 30 }, (_, i) => ({ afiliadoId: i + 1, vendas: 300, chegouEmMs: 1000 })));
    expect(new Set(r.map((x) => x.posicao)).size).toBe(30);
    expect(r.every((x) => situacaoDasMetas(x.vendas, null, metas).fase === "dubai_liberado")).toBe(true);
  });
});

describe("equipe", () => {
  it("pega os 3 primeiros elegíveis e pula quem não é", () => {
    const rk = ordenarRanking([
      { afiliadoId: 1, vendas: 90, chegouEmMs: 1 },
      { afiliadoId: 2, vendas: 80, chegouEmMs: 1 },
      { afiliadoId: 3, vendas: 70, chegouEmMs: 1 },
      { afiliadoId: 4, vendas: 60, chegouEmMs: 1 },
      { afiliadoId: 5, vendas: 50, chegouEmMs: 1 },
    ]).map((r) => ({ ...r, elegivel: r.afiliadoId !== 2 }));
    expect(candidatosAEquipe(rk, 3).map((r) => r.afiliadoId)).toEqual([1, 3, 4]);
  });
  it("com poucos elegíveis, devolve só os que existem", () => {
    const rk = ordenarRanking([{ afiliadoId: 1, vendas: 1, chegouEmMs: 1 }]).map((r) => ({ ...r, elegivel: true }));
    expect(candidatosAEquipe(rk, 3)).toHaveLength(1);
  });
});

describe("nome no ranking", () => {
  it("abrevia o sobrenome", () => {
    expect(nomeNoRanking("Maria da Silva Souza")).toBe("Maria S.");
    expect(nomeNoRanking("  joão  ")).toBe("joão");
    expect(nomeNoRanking("")).toBe("Afiliado");
  });
});

describe("janela de 12 meses", () => {
  it("fim é um ano depois, e 29/02 cai em 28/02", () => {
    expect(fimDaCampanha(new Date("2026-12-07T15:00:00Z")).toISOString()).toBe("2027-12-07T15:00:00.000Z");
    expect(fimDaCampanha(new Date("2028-02-29T10:00:00Z")).toISOString()).toBe("2029-02-28T10:00:00.000Z");
  });
  const cfg: ConfigCampanha = { ...CONFIG_CAMPANHA_PADRAO, ativa: true, modeloIphone: "iPhone X", inicio: "2026-12-07T00:00:00.000Z", fim: "2027-12-07T00:00:00.000Z" };
  it("estado conforme a data", () => {
    expect(estadoDaCampanha(CONFIG_CAMPANHA_PADRAO)).toBe("desligada");
    expect(estadoDaCampanha(cfg, new Date("2026-12-06T23:59:59Z"))).toBe("desligada");
    expect(estadoDaCampanha(cfg, new Date("2027-06-01T00:00:00Z"))).toBe("em_andamento");
    expect(estadoDaCampanha(cfg, new Date("2027-12-07T00:00:00Z"))).toBe("encerrada");
  });
  it("só vale venda dentro da janela (fim é exclusivo)", () => {
    expect(dentroDaJanela(cfg, new Date("2026-12-07T00:00:00Z"))).toBe(true);
    expect(dentroDaJanela(cfg, new Date("2026-12-06T23:59:59Z"))).toBe(false);
    expect(dentroDaJanela(cfg, new Date("2027-12-07T00:00:00Z"))).toBe(false);
  });
});

describe("configuração", () => {
  it("nasce desligada e sem datas", () => {
    expect(lerConfigCampanhaGravada(null).ativa).toBe(false);
    expect(lerConfigCampanhaGravada("lixo").ativa).toBe(false);
  });
  it("não liga sem o modelo do iPhone", () => {
    expect(validarConfigCampanha({ ...CONFIG_CAMPANHA_PADRAO, modeloIphone: "", ativa: true, inicio: "2026-12-07T00:00:00Z", fim: "2027-12-07T00:00:00Z" })).toMatch(/modelo/i);
  });
  it("Dubai precisa de meta maior que o iPhone", () => {
    expect(validarConfigCampanha({ ...CONFIG_CAMPANHA_PADRAO, metaDubai: 200 })).toMatch(/maior/);
  });
  it("configuração gravada inválida volta ao padrão desligado", () => {
    expect(lerConfigCampanhaGravada(JSON.stringify({ ativa: true, metaDubai: 10 })).ativa).toBe(false);
  });
});

describe("orçamento", () => {
  it("usa R$ 13 mil por passagem e soma o pior caso", () => {
    const o = orcamento({ custoPassagemCents: 1_300_000, custoIphoneCents: 0 }, { iphone: 2, dubai: 3 }, 4, 5);
    expect(o.comprometidoCents).toBe(3 * 1_300_000);
    expect(o.piorCasoCents).toBe(3 * 1_300_000 + 4 * 1_300_000);
    expect(o.custoIphoneInformado).toBe(false);
  });
  it("com o custo do iPhone informado, entra na conta", () => {
    const o = orcamento({ custoPassagemCents: 1_300_000, custoIphoneCents: 900_000 }, { iphone: 1, dubai: 0 }, 0, 2);
    expect(o.comprometidoCents).toBe(900_000);
    expect(o.piorCasoCents).toBe(900_000 + 2 * 900_000);
  });
});

describe("regras mostradas antes de confirmar", () => {
  it("Dubai fala em classe econômica, ida e volta, conexões e um resgate", () => {
    const t = regrasDoResgate("dubai", { modeloIphone: "", prazoEntregaDias: 60 }).join(" ");
    expect(t).toMatch(/classe econômica/);
    expect(t).toMatch(/ida, volta e conexões/);
    expect(t).toMatch(/aeroporto comercial mais próximo/);
    expect(t).toMatch(/um prêmio só/);
  });
  it("iPhone traz o modelo e o prazo de 60 dias", () => {
    const t = regrasDoResgate("iphone", { modeloIphone: "iPhone 18 Pro 256 GB", prazoEntregaDias: 60 }).join(" ");
    expect(t).toMatch(/iPhone 18 Pro 256 GB/);
    expect(t).toMatch(/60 dias/);
    expect(t).toMatch(/novo e lacrado/);
  });
});
