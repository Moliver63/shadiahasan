/**
 * GET /neuroplasticidade: página própria do vídeo da Shadia sobre neuroplasticidade, para o vídeo
 * aparecer no Google (VideoObject com transcrição e capítulos). Página estática
 * (server/assets/paginas/neuroplasticidade.html), pública, com os mesmos rastreadores da /cursos.
 * O vídeo e a capa ficam em client/public/midia/ (os mesmos da /cursos).
 */
import { Router } from "express";
import fs from "node:fs";
import path from "node:path";
import { comRastreio } from "./cursosPagina";

const router = Router();

let modelo: string | null = null;
function lerModelo(): string | null {
  if (modelo) return modelo;
  const bases = [process.cwd(), path.resolve(path.dirname(new URL(import.meta.url).pathname), "..")];
  for (const base of bases) {
    for (const rel of ["server/assets/paginas/neuroplasticidade.html", "assets/paginas/neuroplasticidade.html"]) {
      const p = path.join(base, rel);
      if (fs.existsSync(p)) return (modelo = fs.readFileSync(p, "utf8"));
    }
  }
  return null;
}

router.get("/neuroplasticidade", (_req, res) => {
  const html = lerModelo();
  if (!html) return res.status(404).type("text/plain").send("Página não encontrada.");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.type("html").send(comRastreio(html));
});

export default router;
