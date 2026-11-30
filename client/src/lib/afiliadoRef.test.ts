import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";

const loja = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => loja.get(k) ?? null,
  setItem: (k: string, v: string) => void loja.set(k, v),
  removeItem: (k: string) => void loja.delete(k),
});
const ouvintes: Array<() => void> = [];
const janela: any = { localStorage: (globalThis as any).localStorage, addEventListener: (_: string, f: () => void) => ouvintes.push(f) };
vi.stubGlobal("window", janela);

const R = await import("./afiliadoRef");
const consentir = (sim: boolean) => {
  loja.set("cookie-consent", JSON.stringify({ analytics: sim }));
  ouvintes.forEach((f) => f());
};

describe("referência de afiliado no navegador", () => {
  beforeEach(() => { loja.clear(); ouvintes.length = 0; R._reiniciarReferencia(); janela.__afiliado = undefined; });

  it("sem consentimento vale só na memória", () => {
    janela.__afiliado = { af: "abc.def" };
    R.iniciarReferencia();
    expect(R.referenciaAtual()).toBe("abc.def");
    expect(loja.has("shadia:afiliado")).toBe(false);
  });

  it("guarda ao aceitar, apaga ao recusar", () => {
    janela.__afiliado = { af: "abc.def" };
    R.iniciarReferencia();
    consentir(true);
    R._reiniciarReferencia();
    expect(R.referenciaAtual()).toBe("abc.def");
    consentir(false);
    expect(R.referenciaAtual()).toBeUndefined();
  });

  it("o último clique substitui; referência velha expira", () => {
    consentir(true);
    R.guardarReferencia("um.a");
    R.guardarReferencia("dois.b");
    R._reiniciarReferencia();
    expect(R.referenciaAtual()).toBe("dois.b");
    loja.set("shadia:afiliado", JSON.stringify({ token: "velha.c", em: Date.now() - 31 * 86_400_000 }));
    expect(R.referenciaAtual()).toBeUndefined();
  });

  it("código de ?ref= é entregue uma vez", () => {
    janela.__afiliado = { ref: "AF12345" };
    R.iniciarReferencia();
    expect(R.retirarCodigoPendente()).toBe("AF12345");
    expect(R.retirarCodigoPendente()).toBeNull();
  });

  it("o script do index.html tira af e ref do endereço antes das ferramentas de medição", () => {
    const html = readFileSync("client/index.html", "utf8");
    const codigo = /<script data-afiliado>([\s\S]*?)<\/script>/.exec(html)![1];
    expect(html.indexOf("data-afiliado")).toBeLessThan(html.indexOf("fbevents.js"));
    const rodar = (url: string) => {
      let nova = url;
      const w: any = {};
      new Function("window", "location", "history", "URL", codigo)(w, { href: url }, { state: null, replaceState: (_s: unknown, _t: string, u: string) => (nova = u) }, URL);
      return { w, nova };
    };
    const a = rodar("https://shadiahasan.com/collections/9?utm_source=ig&af=x.y");
    expect(a.nova).toBe("/collections/9?utm_source=ig");
    expect(a.w.__afiliado).toEqual({ af: "x.y", ref: null });
    expect(rodar("https://shadiahasan.com/?ref=af12345#cursos").nova).toBe("/#cursos");
    // ref de outra natureza (indicação antiga) não é mexido
    const b = rodar("https://shadiahasan.com/signup?ref=XYZ123");
    expect(b.nova).toBe("https://shadiahasan.com/signup?ref=XYZ123");
    expect(b.w.__afiliado).toBeUndefined();
  });
});
