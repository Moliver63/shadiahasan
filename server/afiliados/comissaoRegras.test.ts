import { describe, expect, it } from "vitest";
import { appRouter } from "../routers";
import type { TrpcContext } from "../_core/context";
import { CONFIG_PADRAO, dataDaVersao, diferencasDeRegras, VERSAO_TERMOS_AFILIADOS } from "../../shared/afiliados";

describe("mudança nas regras da comissão (regras puras)", () => {
  it("mostra só o que mudou, com o antes e o depois escritos", () => {
    const depois = { ...CONFIG_PADRAO, percentual: 25, saqueMinimoCents: 10000, programas: [1, 2] };
    const d = diferencasDeRegras(CONFIG_PADRAO, depois);
    expect(d.map((x) => x.regra)).toEqual(["percentual", "saqueMinimoCents"]);
    expect(d[0]).toMatchObject({ antes: "20%", depois: "25%" });
    expect(d[1].antes).toContain("50,00");
    expect(d[1].depois).toContain("100,00");
  });

  it("nada mudou: lista vazia (mexer em programas ou aprovação não gera aviso)", () => {
    expect(diferencasDeRegras(CONFIG_PADRAO, { ...CONFIG_PADRAO, aprovacao: "automatica", programas: [9] })).toEqual([]);
  });

  it("a data da versão dos termos ignora o sufixo de revisão", () => {
    expect(dataDaVersao("2026-12-26-b")).toBe("26/12/2026");
    expect(dataDaVersao("2026-12-26")).toBe("26/12/2026");
    expect(dataDaVersao(VERSAO_TERMOS_AFILIADOS)).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
  });
});

const contexto = (role: "user" | "admin" | null): TrpcContext => ({
  user: role ? ({ id: 7, openId: "x", email: "x@x.com", name: "X", loginMethod: "email", role, createdAt: new Date(), updatedAt: new Date(), lastSignedIn: new Date() } as NonNullable<TrpcContext["user"]>) : null,
  req: { protocol: "https", headers: {} } as TrpcContext["req"],
  res: {} as TrpcContext["res"],
});
const entrada = { percentual: 25, diasLiberacao: 15, diaPagamento: 10, saqueMinimoCents: 5000, confirmo: true as const };

describe("só o admin muda a comissão (barrado no servidor)", () => {
  it("visitante e aluno não leem nem gravam", async () => {
    for (const papel of [null, "user"] as const) {
      const c = appRouter.createCaller(contexto(papel));
      await expect(c.afiliados.admin.salvarComissao(entrada)).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|UNAUTHORIZED/) });
      await expect(c.afiliados.admin.comissao()).rejects.toMatchObject({ code: expect.stringMatching(/FORBIDDEN|UNAUTHORIZED/) });
    }
  });

  it("gravar sem a confirmação nem chega ao banco", async () => {
    const c = appRouter.createCaller(contexto("admin"));
    await expect(c.afiliados.admin.salvarComissao({ ...entrada, confirmo: false as unknown as true })).rejects.toThrow();
  });
});
