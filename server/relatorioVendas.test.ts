import { describe, expect, it } from "vitest";
import { diaAnterior, diaEmSaoPaulo, horaEmSaoPaulo, janelaDoDia, montarResumo, nomeDaForma } from "./relatorioVendas";

describe("relatorioVendas", () => {
  it("traduz a forma de pagamento", () => {
    expect(nomeDaForma("asaas:pix")).toBe("Pix");
    expect(nomeDaForma("")).toBe("Não informada");
    expect(nomeDaForma(null)).toBe("Não informada");
  });

  it("usa o dia e a hora de São Paulo", () => {
    const agora = new Date("2026-12-15T02:30:00Z"); // 23h30 do dia 14 em SP
    expect(diaEmSaoPaulo(agora)).toBe("2026-12-14");
    expect(horaEmSaoPaulo(agora)).toBe(23);
  });

  it("monta a janela do dia em UTC", () => {
    expect(janelaDoDia("2026-12-14")).toEqual({ de: "2026-12-14T03:00:00.000Z", ate: "2026-12-15T03:00:00.000Z" });
    expect(diaAnterior("2026-12-01")).toBe("2026-11-30");
    expect(diaAnterior("2027-01-01")).toBe("2026-12-31");
  });

  it("escreve o resumo do dia", () => {
    const linha = { curso: "Introdução", criados: 2, pagos: 1, aguardando: 1, cancelados: 0, receitaCents: 1990, pagosPorForma: { Pix: 1 } };
    const r = montarResumo("2026-12-14", {
      periodo: janelaDoDia("2026-12-14"),
      desistencias: { mostradas: 3, respostas: 2, porMotivo: [{ motivo: "caro", rotulo: "Achei caro", total: 2 }], porCurso: [], recentes: [] },
      aula: [linha],
      cursoCompleto: [],
    });
    expect(r.assunto).toBe("Resumo de vendas de 14/12/2026: 1 venda(s) paga(s)");
    expect(r.linhas.join("\n")).toContain("Introdução");
  });
});
