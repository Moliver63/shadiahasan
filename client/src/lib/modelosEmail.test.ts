import { describe, expect, it } from "vitest";
import { aplicarVariaveis, juntarCorpo, rotuloDaVariavel, variaveisDoModelo } from "./modelosEmail";

describe("variáveis dos modelos de e-mail", () => {
  it("acha as variáveis do assunto e do corpo, sem repetir", () => {
    const v = variaveisDoModelo({
      assunto: "Parceria com {{empresa}}",
      corpo: "Olá, equipe de {{ Setor }} da {{empresa}} em {{cidade}}.",
    });
    expect(v).toEqual(["empresa", "setor", "cidade"]);
  });

  it("modelo sem variável não pede nada", () => {
    expect(variaveisDoModelo({ assunto: "", corpo: "Olá, tudo bem?" })).toEqual([]);
    expect(variaveisDoModelo({})).toEqual([]);
  });

  it("troca as variáveis pelos valores, em qualquer caixa de letra", () => {
    const texto = "{{empresa}} em {{Cidade}}: {{EMPRESA}}";
    expect(aplicarVariaveis(texto, { empresa: "Clínica Sol", cidade: "Itajaí" })).toBe("Clínica Sol em Itajaí: Clínica Sol");
  });

  it("variável sem valor continua visível no texto", () => {
    expect(aplicarVariaveis("Oi {{empresa}} ({{setor}})", { empresa: "Sol", setor: "  " })).toBe("Oi Sol ({{setor}})");
  });

  it("não mexe em chaves que não são variável", () => {
    expect(aplicarVariaveis("{ a } {{}} {{ com espaço }}", { a: "x" })).toBe("{ a } {{}} {{ com espaço }}");
  });

  it("rótulo legível", () => {
    expect(rotuloDaVariavel("empresa")).toBe("Empresa");
    expect(rotuloDaVariavel("razao_social")).toBe("Razao social");
  });

  it("corpo vazio é substituído; com texto, o modelo vai no fim", () => {
    expect(juntarCorpo("   ", "Modelo")).toBe("Modelo");
    expect(juntarCorpo("Oi!\n\n", "Modelo")).toBe("Oi!\n\nModelo");
  });
});
