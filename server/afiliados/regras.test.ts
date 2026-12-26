import { describe, expect, it } from "vitest";
import {
  baseDaComissao, celulaCsv, CONFIG_PADRAO, emailComparavel, lerConfigGravada, normalizarCodigo, pareceRobo,
  proximoPagamento, situacaoDaComissao, slugDoPrograma, validarConfig, valorDaComissao, valorNoExtrato, type FatosDaComissao,
} from "../../shared/afiliados";

describe("regras de afiliados", () => {
  it("nasce desligado e com as regras aprovadas", () => {
    expect(CONFIG_PADRAO).toMatchObject({ ativo: false, percentual: 20, janelaDias: 30, diasLiberacao: 15, saqueMinimoCents: 5000, diaPagamento: 10, aprovacao: "manual", programas: [1, 2, 8, 9] });
  });

  it("configuração estragada volta ao padrão desligado", () => {
    expect(lerConfigGravada("{").ativo).toBe(false);
    expect(lerConfigGravada(JSON.stringify({ ativo: true, percentual: 900 })).ativo).toBe(false);
    expect(lerConfigGravada(JSON.stringify({ ativo: "sim" })).ativo).toBe(false);
    expect(lerConfigGravada(JSON.stringify({ ativo: true })).ativo).toBe(true);
  });

  it("liberação nunca antes de 7 dias", () => {
    expect(validarConfig({ ...CONFIG_PADRAO, diasLiberacao: 3 })).toMatch(/liberação/);
  });

  it("20% sobre o valor pago, arredondado para baixo", () => {
    expect(valorDaComissao(19700, 20)).toBe(3940);
    expect(valorDaComissao(5700, 20)).toBe(1140);
    expect(valorDaComissao(15760, 20)).toBe(3152);
    expect(valorDaComissao(999, 20)).toBe(199);
    expect(valorDaComissao(19700, 20, 10000)).toBe(1940);
    expect(valorDaComissao(19700, 20, 99999)).toBe(0);
  });

  it("juros e multa não entram; desconto entra", () => {
    expect(baseDaComissao(20500, 19700)).toBe(19700);
    expect(baseDaComissao(15760, 19700)).toBe(15760);
  });

  const f: FatosDaComissao = { desfeita: false, retida: false, recebida: true, paga: false, prazoVencido: true, jaCreditada: false, valorCents: 3940 };
  it("ciclo da comissão", () => {
    expect(situacaoDaComissao({ ...f, prazoVencido: false })).toBe("pendente");
    expect(situacaoDaComissao({ ...f, recebida: false })).toBe("aprovada");
    expect(situacaoDaComissao(f)).toBe("disponivel");
    expect(situacaoDaComissao({ ...f, paga: true })).toBe("paga");
    expect(situacaoDaComissao({ ...f, desfeita: true })).toBe("cancelada");
    expect(situacaoDaComissao({ ...f, desfeita: true, paga: true })).toBe("estornada");
    expect(situacaoDaComissao({ ...f, retida: true })).toBe("pendente");
    expect(situacaoDaComissao({ ...f, retida: true, jaCreditada: true })).toBe("aprovada");
    expect(valorNoExtrato("aprovada", 10)).toBe(0);
    expect(valorNoExtrato("disponivel", 10)).toBe(10);
  });

  it("código, slug, e-mail, robô e CSV", () => {
    expect(normalizarCodigo(" af12345 ")).toBe("AF12345");
    expect(normalizarCodigo("AF1; drop")).toBeNull();
    expect(slugDoPrograma("Pensamentos Automáticos")).toBe("pensamentos-automaticos");
    expect(emailComparavel("Ana.Silva+x@GoogleMail.com")).toBe("anasilva@gmail.com");
    expect(emailComparavel("ana.silva+x@empresa.com")).toBe("ana.silva@empresa.com");
    expect(pareceRobo("WhatsApp/2.23.20 A")).toBe(true);
    expect(pareceRobo("facebookexternalhit/1.1")).toBe(true);
    expect(pareceRobo(undefined)).toBe(true);
    expect(pareceRobo("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 [FBAN/FBIOS] Instagram")).toBe(false);
    expect(celulaCsv('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect(celulaCsv("-12,50")).toBe('"-12,50"');
  });

  it("próximo dia de pagamento em Brasília", () => {
    expect(proximoPagamento(10, new Date("2026-11-30T20:00:00Z"))).toBe("10/12/2026");
    expect(proximoPagamento(10, new Date("2026-12-11T01:00:00Z"))).toBe("10/12/2026");
    expect(proximoPagamento(10, new Date("2026-12-11T15:00:00Z"))).toBe("10/01/2027");
  });
});

describe("exemplo de ponta a ponta: venda → comissão → extrato", () => {
  it("curso de R$ 197,00 vendido com 20% de desconto, comissão padrão de 20%", () => {
    const pago = 15760, cobrado = 19700;
    const base = baseDaComissao(pago, cobrado);
    expect(base).toBe(15760);
    const valor = valorDaComissao(base, 20);
    expect(valor).toBe(3152); // R$ 31,52
    // Antes do prazo de liberação: pendente, nada no extrato
    const f = { desfeita: false, retida: false, recebida: true, paga: false, prazoVencido: false, jaCreditada: false, valorCents: valor } as FatosDaComissao;
    expect(valorNoExtrato(situacaoDaComissao(f), valor)).toBe(0);
    // Prazo vencido e dinheiro recebido: disponível, entra no extrato
    expect(situacaoDaComissao({ ...f, prazoVencido: true })).toBe("disponivel");
    expect(valorNoExtrato("disponivel", valor)).toBe(3152);
    // Estorno parcial de R$ 57,60 depois: a base líquida cai e a comissão acompanha
    expect(valorDaComissao(base, 20, 5760)).toBe(2000);
  });
});
