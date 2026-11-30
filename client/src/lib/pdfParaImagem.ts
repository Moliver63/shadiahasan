/**
 * Desenha a primeira página de um PDF em um canvas, no próprio aparelho.
 * Carregado sob demanda (o pdf.js é grande). Versão "legacy" por causa de
 * celulares mais antigos; o worker vem do próprio site, sem CDN.
 */
import { getDocument, GlobalWorkerOptions } from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";

export async function pdfParaImagem(arquivo: File, ladoMaximo: number): Promise<{ tela: HTMLCanvasElement; paginas: number }> {
  GlobalWorkerOptions.workerSrc = workerUrl;
  const tarefa = getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()), wasmUrl: "/pdfjs/wasm/", stopAtErrors: true });
  try {
    const pdf = await tarefa.promise;
    const pagina = await pdf.getPage(1);
    const base = pagina.getViewport({ scale: 1 });
    const viewport = pagina.getViewport({ scale: ladoMaximo / Math.max(base.width, base.height) });
    const tela = document.createElement("canvas");
    tela.width = Math.round(viewport.width);
    tela.height = Math.round(viewport.height);
    await pagina.render({ canvas: tela, viewport, background: "#fff" }).promise;
    return { tela, paginas: pdf.numPages };
  } finally {
    await tarefa.destroy();
  }
}
