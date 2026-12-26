import { describe, expect, it } from "vitest";
import { fimDoAcesso, frasePrazoDoAcesso, MESES_DE_ACESSO, situacaoDoAcesso, somarMeses } from "../shared/acessoCurso";

describe("prazo de acesso de 12 meses", () => {
  it("são 12 meses, contados da data da compra", () => {
    expect(MESES_DE_ACESSO).toBe(12);
    expect(fimDoAcesso(new Date("2026-12-26T15:00:00Z")).toISOString()).toBe("2027-12-26T15:00:00.000Z");
  });

  it("fim de mês não pula para o mês seguinte", () => {
    expect(somarMeses(new Date("2026-08-31T12:00:00Z"), 6).toISOString().slice(0, 10)).toBe("2027-02-28");
    expect(fimDoAcesso(new Date("2028-02-29T12:00:00Z")).toISOString().slice(0, 10)).toBe("2029-02-28");
  });

  it("compra com data de fim vale até a data e expira depois dela", () => {
    const fim = new Date("2027-12-26T15:00:00Z");
    expect(situacaoDoAcesso(fim, new Date("2027-12-26T14:59:59Z")).tipo).toBe("ativo");
    expect(situacaoDoAcesso(fim, new Date("2027-12-26T15:00:00Z")).tipo).toBe("expirado");
    expect(situacaoDoAcesso(fim.toISOString(), new Date("2028-01-01T00:00:00Z")).tipo).toBe("expirado");
  });

  it("compra antiga (data de fim vazia) nunca expira, por mais tempo que passe", () => {
    expect(situacaoDoAcesso(null, new Date("2040-01-01T00:00:00Z")).tipo).toBe("sem_prazo");
    expect(situacaoDoAcesso(undefined).tipo).toBe("sem_prazo");
    expect(situacaoDoAcesso("").tipo).toBe("sem_prazo");
  });

  it("frases do painel do aluno", () => {
    expect(frasePrazoDoAcesso({ tipo: "sem_prazo" })).toBe("Acesso sem prazo");
    expect(frasePrazoDoAcesso({ tipo: "ativo", ate: new Date("2027-12-26T15:00:00Z") })).toBe("Acesso até 26/12/2027");
    expect(frasePrazoDoAcesso({ tipo: "expirado", em: new Date("2027-12-26T15:00:00Z") })).toBe("Acesso encerrado em 26/12/2027");
  });
});
