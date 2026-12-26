import { describe, it, expect } from "vitest";
import { REDES_SOCIAIS } from "./redes";
import { INSTAGRAM_URL, LINKEDIN_URL } from "./site";

describe("redes do cartão Siga a Shadia", () => {
  it("usa só endereços que existem em site.ts, na ordem Instagram, LinkedIn", () => {
    expect(REDES_SOCIAIS.map((r) => r.url)).toEqual([INSTAGRAM_URL, LINKEDIN_URL]);
  });
  it("todo endereço é https e cada link tem rótulo de acessibilidade com o nome da rede", () => {
    for (const r of REDES_SOCIAIS) {
      expect(r.url).toMatch(/^https:\/\//);
      expect(r.rotulo).toBe(`${r.nome} da Shadia Hasan`);
    }
  });
  it("sem rede repetida", () => {
    expect(new Set(REDES_SOCIAIS.map((r) => r.id)).size).toBe(REDES_SOCIAIS.length);
  });
});
