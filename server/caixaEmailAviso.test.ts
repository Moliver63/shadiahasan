import { describe, expect, it } from "vitest";
import { chegouNaCaixaDoAviso } from "./caixaEmail";

describe("aviso de mensagem nova", () => {
  const aviso = "financas@exemplo.com";

  it("não avisa sobre o que chegou na própria caixa do aviso (evita laço)", () => {
    expect(chegouNaCaixaDoAviso("financas@exemplo.com", aviso)).toBe(true);
    expect(chegouNaCaixaDoAviso("outro@exemplo.com, Financeiro <Financas@Exemplo.com>", aviso)).toBe(true);
  });

  it("continua avisando sobre as outras caixas", () => {
    expect(chegouNaCaixaDoAviso("contato@exemplo.com", aviso)).toBe(false);
    expect(chegouNaCaixaDoAviso("xfinancas@exemplo.com", aviso)).toBe(false);
    expect(chegouNaCaixaDoAviso(null, aviso)).toBe(false);
    expect(chegouNaCaixaDoAviso("financas@exemplo.com", "")).toBe(false);
  });
});
