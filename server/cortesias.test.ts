import { describe, expect, it } from "vitest";
import { temDireitoAoBrinde } from "./cortesias";
import { BRINDE_AFILIADO } from "../shared/brindeAfiliado";

describe("presente de cadastro do afiliado", () => {
  it("é só o áudio do Código Interno (Programa 2, primeiro item)", () => {
    expect(BRINDE_AFILIADO).toMatchObject({ ativo: true, programaId: 2, itens: 1 });
    expect(BRINDE_AFILIADO.nome).toMatch(/áudio/);
  });
  it("sai no envio dos documentos, sem esperar aprovação", () => {
    expect(temDireitoAoBrinde("pendente", "em_analise")).toBe(true);
    expect(temDireitoAoBrinde("ativo", "aceito")).toBe(true);
    expect(temDireitoAoBrinde("pendente", "reenviar")).toBe(true);
  });
  it("não sai sem documentos nem para cadastro bloqueado", () => {
    expect(temDireitoAoBrinde("pendente", "nao_enviado")).toBe(false);
    expect(temDireitoAoBrinde("ativo", "nao_enviado")).toBe(false);
    expect(temDireitoAoBrinde("bloqueado", "em_analise")).toBe(false);
  });
});
