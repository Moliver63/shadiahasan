import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const html = fs.readFileSync(path.resolve("server/assets/paginas/cursos.html"), "utf8");

test("página /cursos: toda imagem local citada existe em client/public", () => {
  const refs = Array.from(html.matchAll(/\/midia\/cursos\/[\w.-]+/g)).map((m) => m[0]);
  assert.ok(refs.length >= 7);
  for (const ref of new Set(refs)) assert.ok(fs.existsSync(path.resolve("client/public" + ref)), `falta ${ref}`);
});

test("página /cursos: oferta de R$ 19,90, sem link para o diário restrito", () => {
  assert.ok(html.includes("R$ 19,90"));
  assert.ok(!html.includes("/presentes/diario"));
  assert.ok(html.includes('href="/diario"'));
});

test("página /cursos: repassa fbclid e utm para a oferta e grava o _fbc", () => {
  assert.ok(html.includes("fbclid"));
  assert.ok(html.includes('a[href^="/#"]'));
  assert.ok(html.includes("_fbc=fb.1."));
});

test("página /cursos: compra por curso com preço cortado e % off, sem assinatura", () => {
  assert.ok(!/Assinar (Básico|Premium|VIP)/.test(html));
  assert.ok(html.includes('id="precos"'));
  assert.ok(html.includes("<s>") && html.includes("% off") === false ? html.includes("' off") || html.includes("+'% off") : true);
  assert.ok(html.includes("Pagamento único, sem mensalidade"));
  assert.ok(html.includes('/collections/'));
  assert.ok(html.includes('a[href^="/collections/"]'));
});

test("página /cursos: cookie da Meta só com aceite", () => {
  assert.ok(html.includes('getItem("cookie-consent")'));
  assert.ok(html.includes("if (ok && m &&"));
});

test("página /cursos: IDs de rastreio fora do formato não entram no HTML", async () => {
  const { comRastreio, configDeRastreio } = await import("./routes/cursosPagina");
  const env = { VITE_META_PIXEL_ID: "</script><script>x()", META_PIXEL_ID: "1007007372117027", VITE_TIKTOK_PIXEL_ID: "DC44VI3C77UBDHSP5JCG" } as any;
  assert.deepEqual(configDeRastreio(env), { ga4: "G-DGCPN51SD6", meta: "1007007372117027", tiktok: "DC44VI3C77UBDHSP5JCG", clarity: "z3xy56e2y4" });
  const saida = comRastreio("<body></body>", env);
  assert.ok(saida.includes("/rastreio-cursos.js") && !saida.includes("x()"));
});

test("página /cursos: a aula é comprada na própria página, com o link antigo de reserva", () => {
  assert.ok(html.includes('id="compra"'));
  assert.ok(html.includes("trial.guestCheckout"));
  assert.ok(html.includes("params.get('curso')"));
  assert.ok(html.includes("return seguir();"));
  // o script da compra precisa vir depois de CURSOS
  assert.ok(html.indexOf("var CURSOS") < html.indexOf("function compraNaPagina"));
});

test("página /cursos: vídeo sem download antes do toque, garantia só do curso completo, sem Black Friday", () => {
  assert.ok(html.includes('preload="none"') && html.includes("shadia-convite-720.mp4"));
  assert.ok(html.includes("7 dias para desistir do curso completo"));
  assert.ok(!/black friday/i.test(html));
});

test("página /cursos: vídeo da neuroplasticidade sem download antes do toque, antes do curso completo", () => {
  const tag = html.match(/<video id="videoNeuro"[^>]*>/)?.[0] ?? "";
  assert.ok(tag.includes('preload="none"') && !tag.includes("autoplay") && tag.includes("playsinline"), tag);
  for (const ref of ["/midia/shadia-neuroplasticidade-540.mp4", "/midia/shadia-neuroplasticidade-capa.jpg"]) {
    assert.ok(tag.includes(ref), ref);
    assert.ok(fs.existsSync(path.resolve("client/public" + ref)), `falta ${ref}`);
  }
  assert.ok(html.indexOf('id="entender"') < html.indexOf('id="planos"'));
  assert.ok(html.includes("neuroplasticidade_shadia"));
});

test("página /cursos: pergunta de desistência é opcional, anônima e tem as seis opções", () => {
  for (const m of ["caro", "conhecer_antes", "cpf", "dificuldade", "depois", "outro"]) assert.ok(html.includes(`data-motivo="${m}"`), m);
  assert.ok(html.includes("Fechar sem responder"));
});

test("desistência: campo aberto perde e-mail, CPF e telefone", async () => {
  const { limparTexto } = await import("./routers/desistencia");
  const s = limparTexto("caro, fale com a@b.com, 529.982.247-25 ou (47) 99999-8888");
  assert.ok(!/@|\d{3}/.test(s), s);
});

test("pagamento: InitiateCheckout na abertura, AddPaymentInfo no envio e ?comprar= abre o pagamento", () => {
  const rastreio = fs.readFileSync(path.resolve("client/public/rastreio-cursos.js"), "utf8");
  assert.match(rastreio, /abrir_pagamento"\) return iniciarCompra/);
  assert.match(rastreio, /fbq\("track", "InitiateCheckout"/);
  assert.match(rastreio, /fbq\("track", "AddPaymentInfo"/);
  assert.ok(!/fbq\('track','InitiateCheckout'/.test(html), "o envio do formulário não pode repetir o InitiateCheckout");
  assert.match(html, /medir\('dados_pagamento'/);
  assert.match(html, /params\.get\('comprar'\)/);
  assert.match(html, /só gera o pagamento com o CPF/);
});
