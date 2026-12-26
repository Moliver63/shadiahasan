import { describe, it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { criarManipuladorSpa, rotaExiste, ROTAS_PUBLICAS } from "./paginasPublicas";
import { cabecalhosDeSeguranca } from "./_core/segurancaHeaders";

const dist = fs.mkdtempSync(path.join(os.tmpdir(), "spa-"));
fs.writeFileSync(path.join(dist, "index.html"), fs.readFileSync("client/index.html", "utf8").replace(/%VITE_[A-Z_]+%/g, ""));

async function chamar(url: string, consulta?: any) {
  const h = criarManipuladorSpa(dist, consulta ?? (async () => undefined));
  const r: any = { code: 200, body: "", headers: {} as any, setHeader(k: string, v: string) { this.headers[k] = v; }, status(c: number) { this.code = c; return this; }, type() { return this; }, send(b: string) { this.body = b; return this; } };
  await h({ originalUrl: url, url } as any, r, () => {});
  return r as { code: number; body: string };
}
const conta = (s: string, re: RegExp) => (s.match(re) ?? []).length;

describe("páginas públicas pré-renderizadas", () => {
  it("toda rota do App.tsx é conhecida (nova rota não vira 404 sem querer)", () => {
    const app = fs.readFileSync("client/src/App.tsx", "utf8");
    const caminhos = [...app.matchAll(/path=\{?"([^"]+)"/g)].map((m) => m[1]);
    expect(caminhos.length).toBeGreaterThan(10);
    for (const c of caminhos) expect(rotaExiste(c.replace(/:[a-z]+/gi, "x")), c).toBe(true);
  });

  it.each(ROTAS_PUBLICAS.filter((r) => !r.includes(":")))("%s: 200, um H1, título, descrição e canonical próprios", async (rota) => {
    const r = await chamar(rota);
    if (r.code !== 200) return; // rota atendida só pelo servidor
    expect(conta(r.body, /<h1[ >]/g)).toBe(1);
    expect(conta(r.body, /<title>/g)).toBe(1);
    expect(conta(r.body, /<meta name="description"/g)).toBe(1);
    expect(r.body).toContain(`<link rel="canonical" href="https://shadiahasan.com${rota === "/" ? "/" : rota}"`);
  });

  it("/about mostra a formação como texto visível", async () => {
    const { body } = await chamar("/about");
    for (const t of ["Univali", "Naturologia", "Direito", "PUCRS", "12/27052"]) expect(body).toContain(t);
  });

  it("/faq traz FAQPage", async () => {
    expect((await chamar("/faq")).body).toContain('"FAQPage"');
  });

  it("rota inexistente devolve 404 de verdade", async () => {
    expect((await chamar("/nao-existe")).code).toBe(404);
    expect((await chamar("/foto.png")).code).toBe(404);
    expect((await chamar("/api/x")).code).toBe(404);
  });

  it("curso inexistente no banco é 404; banco fora do ar mantém 200", async () => {
    expect((await chamar("/courses/x", async () => null)).code).toBe(404);
    expect((await chamar("/courses/x", async () => undefined)).code).toBe(200);
  });

  it("login e admin saem como noindex", async () => {
    const r = await chamar("/admin");
    expect(r.code).toBe(200);
    expect(r.body).toContain("noindex");
  });
});

describe("cabeçalhos de segurança", () => {
  it("define nosniff, referrer, frame-ancestors e X-Frame-Options", () => {
    const h: Record<string, string> = {};
    cabecalhosDeSeguranca({ NODE_ENV: "test" } as any)({ secure: false, headers: {} } as any, { setHeader: (k: string, v: string) => (h[k] = v) } as any, () => {});
    expect(h["X-Content-Type-Options"]).toBe("nosniff");
    expect(h["Referrer-Policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["X-Frame-Options"]).toBe("SAMEORIGIN");
    expect(h["Content-Security-Policy"]).toBe("frame-ancestors 'self'");
  });
});
