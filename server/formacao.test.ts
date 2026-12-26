import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { CARREIRA_ARTISTICA, CRIACOES_OUTRAS, CRIACOES_PRINCIPAIS, GRADUACOES, POS_GRADUACOES, POS_RESUMO } from "../shared/formacao";

const catalogo = readFileSync("shared/catalogoSugerido.ts", "utf8").toLowerCase().replace(/\s+/g, " ");
const tudo = JSON.stringify([GRADUACOES, POS_GRADUACOES, CRIACOES_PRINCIPAIS, CRIACOES_OUTRAS, CARREIRA_ARTISTICA, POS_RESUMO]);

describe("formação e criações", () => {
  it("frases das criações são trechos do texto que já existe no site (nada novo inventado)", () => {
    for (const c of [...CRIACOES_PRINCIPAIS, ...CRIACOES_OUTRAS]) {
      if (!c.frase) continue;
      const f = c.frase.toLowerCase().replace(/[.]$/, "").replace(/^ajuda a /, "").replace(/\s+/g, " ");
      expect(catalogo, c.nome).toContain(f);
    }
  });
  it("são as quatro criações principais, na ordem pedida", () => {
    expect(CRIACOES_PRINCIPAIS.map((c) => c.nome)).toEqual([
      "Método Shadia Hasan",
      "Filosofia V.A.M.O.S.",
      "Mentoria Wake Me Up",
      "Jornada do Código Interno",
    ]);
  });
  it("só a Psicologia (Univali) e a pós em Neurociências (PUCRS) têm instituição; Neurociências em andamento", () => {
    expect(GRADUACOES.filter((g) => g.instituicao).map((g) => g.nome)).toEqual(["Psicologia"]);
    expect(POS_GRADUACOES.find((p) => p.nome === "Neurociências")?.emAndamento).toBe(true);
    expect(POS_GRADUACOES.find((p) => p.nome === "Psicologia Transpessoal")?.instituicao).toBeUndefined();
  });
  it("formações complementares e realidade virtual ficam de fora", () => {
    expect(tudo).not.toMatch(/PNL|ThetaHealing|Barras de Access|Reiki|floral|aromaterapia|auriculoterapia|ventosa|hol[íi]stic|Confronto|PMRR|Imers[ãa]o PMR|palestrantes|realidade virtual|Meta Quest|\bVR\b/i);
  });
  it("sem anos e sem promessa de resultado ou de cura", () => {
    expect(tudo).not.toMatch(/\b(19|20)\d\d\b/);
    expect(tudo).not.toMatch(/\bcura\b|garant|reconhecid[oa] pelo (CFP|conselho)/i);
  });
});
