/**
 * Barra fixa de compra do celular.
 *
 * Ela publica a própria altura em `--barra-compra` (no <html>), e tudo que
 * flutua no rodapé (chat e aviso de cookies) se posiciona acima dela. Antes de
 * 28/11/2026 o avatar do chat e o aviso de cookies ficavam por cima do botão
 * "Quero começar" e engoliam o toque.
 */
import { useEffect, useRef, type ReactNode } from "react";

export function BarraDeCompra({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const barra = ref.current;
    if (!barra) return;
    const raiz = document.documentElement;
    const medir = () => {
      // No computador a barra está oculta (altura 0) e nada precisa subir.
      const altura = barra.offsetHeight;
      raiz.style.setProperty("--barra-compra", `${altura}px`);
      raiz.toggleAttribute("data-barra-compra", altura > 0);
    };
    medir();
    // Navegadores internos antigos podem não ter ResizeObserver.
    const observador = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    observador?.observe(barra);
    window.addEventListener("resize", medir);
    return () => {
      observador?.disconnect();
      window.removeEventListener("resize", medir);
      raiz.style.removeProperty("--barra-compra");
      raiz.removeAttribute("data-barra-compra");
    };
  }, []);

  return (
    <div
      ref={ref}
      data-testid="barra-compra"
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 backdrop-blur px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
    >
      {children}
    </div>
  );
}
