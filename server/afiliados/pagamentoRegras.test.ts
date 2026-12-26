import { describe, expect, it } from "vitest";
import { avaliarPagamento, situacaoDoPix } from "../../shared/afiliadosPagamento";

describe("quando o afiliado pode receber", () => {
  it("só com documentos aceitos e Pix no CPF (ou titular confirmado)", () => {
    expect(avaliarPagamento({ documentos: "aceito", pix: "confere" }).liberado).toBe(true);
    expect(avaliarPagamento({ documentos: "aceito", pix: "confirmado" }).liberado).toBe(true);
  });
  it.each(["nao_enviado", "em_analise", "reenviar"] as const)("documentos %s retém o pagamento", (documentos) => {
    const r = avaliarPagamento({ documentos, pix: "confere" });
    expect(r.liberado).toBe(false);
    expect(r.documentosOk).toBe(false);
    expect(r.faltas).toHaveLength(1);
  });
  it("chave sem chave cadastrada ou ainda sem confirmação retém", () => {
    expect(avaliarPagamento({ documentos: "aceito", pix: "sem_chave" }).liberado).toBe(false);
    expect(avaliarPagamento({ documentos: "aceito", pix: "a_confirmar" }).liberado).toBe(false);
  });
  it("lista tudo o que falta", () => {
    expect(avaliarPagamento({ documentos: "nao_enviado", pix: "sem_chave" }).faltas).toHaveLength(2);
  });
  it("situação do Pix: CPF igual prova sozinho; outra chave depende da equipe", () => {
    expect(situacaoDoPix({ existe: false, confereDocumento: false, titularConfirmado: false })).toBe("sem_chave");
    expect(situacaoDoPix({ existe: true, confereDocumento: true, titularConfirmado: false })).toBe("confere");
    expect(situacaoDoPix({ existe: true, confereDocumento: false, titularConfirmado: false })).toBe("a_confirmar");
    expect(situacaoDoPix({ existe: true, confereDocumento: false, titularConfirmado: true })).toBe("confirmado");
  });
});
