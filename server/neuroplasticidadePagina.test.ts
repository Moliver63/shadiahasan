/**
 * Página /neuroplasticidade: o que o Google precisa para mostrar o vídeo (VideoObject válido,
 * arquivos que existem, transcrição igual à da página) e o caminho para o curso.
 * Só lê o HTML; não sobe o servidor.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const html = fs.readFileSync(path.join(raiz, "server/assets/paginas/neuroplasticidade.html"), "utf8");

function dados() {
  const m = html.match(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/);
  assert.ok(m, "falta o bloco ld+json");
  return JSON.parse(m![1]);
}
const video = () => dados()["@graph"].find((x: any) => x["@type"] === "VideoObject");
const semEspacos = (s: string) => s.replace(/\s+/g, " ").trim();

test("VideoObject tem os campos que o Google pede", () => {
  const v = video();
  for (const campo of ["name", "description", "thumbnailUrl", "uploadDate", "contentUrl", "duration", "transcript"]) {
    assert.ok(v[campo], `falta ${campo}`);
  }
  assert.match(v.uploadDate, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[-+]\d{2}:\d{2}$/);
  assert.match(v.duration, /^PT\d+M\d+S$/);
});

test("vídeo, capa e imagem de compartilhamento existem em client/public", () => {
  const v = video();
  const urls = [v.contentUrl, ...v.thumbnailUrl];
  for (const u of urls) {
    assert.ok(u.startsWith("https://shadiahasan.com/midia/"), u);
    const arquivo = path.join(raiz, "client/public", new URL(u).pathname);
    assert.ok(fs.existsSync(arquivo), `não existe: ${arquivo}`);
  }
  for (const m of html.matchAll(/(?:src|poster|href)="(\/midia\/[^"?]+)/g)) {
    assert.ok(fs.existsSync(path.join(raiz, "client/public", m[1])), `não existe: ${m[1]}`);
  }
});

test("capítulos ficam dentro do vídeo e batem com os botões da página", () => {
  const v = video();
  const segundosVideo = 129;
  const inicios = v.hasPart.map((c: any) => c.startOffset);
  for (const c of v.hasPart) {
    assert.ok(c.startOffset < c.endOffset && c.endOffset <= segundosVideo, c.name);
    assert.ok(c.url.endsWith(`?t=${c.startOffset}`), c.url);
  }
  const botoes = [...html.matchAll(/<li><button type="button" data-t="(\d+)">/g)].map((m) => Number(m[1]));
  assert.deepEqual(botoes, inicios);
});

test("transcrição dos dados é a mesma que aparece na página", () => {
  const fala = html.split('<div class="fala" id="fala">')[1].split("</div>")[0];
  const visivel = fala.replace(/<button[^>]*>[^<]*<\/button>/g, "").replace(/<[^>]+>/g, " ");
  assert.equal(semEspacos(visivel), semEspacos(video().transcript));
});

test("canonical, indexável, e leva ao curso Pensamentos Automáticos", () => {
  assert.match(html, /<link rel="canonical" href="https:\/\/shadiahasan\.com\/neuroplasticidade">/);
  assert.doesNotMatch(html, /noindex/);
  assert.match(html, /href="\/cursos\?curso=pensamentos-automaticos"/);
  assert.match(html, /preload="none"/);
});

test("botão de compra da aula: no topo e no bloco do curso, abrindo o pagamento em /cursos", () => {
  const compra = html.match(/href="\/cursos\?curso=pensamentos-automaticos&amp;comprar=pensamentos-automaticos"/g) || [];
  assert.ok(compra.length >= 2, `esperava 2 botões de compra, achei ${compra.length}`);
  assert.ok(html.indexOf("compra-topo") < html.indexOf('id="t-duas"'), "o primeiro botão precisa vir antes do resto da página");
});
