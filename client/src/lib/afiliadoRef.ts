/**
 * afiliadoRef.ts — referência de afiliado no navegador.
 *
 * O script no topo do index.html tira `af` e `ref` do endereço antes de
 * qualquer ferramenta de medição ler a URL e os deixa em window.__afiliado.
 *
 * Sem aceite de cookies a referência fica só na memória (vale durante a visita).
 * Com aceite, é guardada no aparelho por até 30 dias. Quem decide se ela vale é
 * o servidor, que confere a assinatura e a janela.
 */
import { safeLocalStorageGet, safeLocalStorageRemove, safeLocalStorageSet } from "@/lib/safeStorage";

const CHAVE = "shadia:afiliado";
const VALIDADE_MS = 30 * 86_400_000;

declare global {
  interface Window {
    __afiliado?: { af?: string | null; ref?: string | null };
  }
}

let emMemoria: { token: string; em: number } | null = null;
let codigoPendente: string | null = null;

function consentiu(): boolean {
  try {
    return JSON.parse(safeLocalStorageGet("cookie-consent") || "null")?.analytics === true;
  } catch {
    return false;
  }
}

function guardada(): { token: string; em: number } | null {
  try {
    const v = JSON.parse(safeLocalStorageGet(CHAVE) || "null");
    if (v && typeof v.token === "string" && Date.now() - Number(v.em) < VALIDADE_MS) return v;
  } catch {
    /* valor estragado: ignora */
  }
  return null;
}

function aplicarConsentimento(): void {
  if (!consentiu()) safeLocalStorageRemove(CHAVE);
  else if (emMemoria) safeLocalStorageSet(CHAVE, JSON.stringify(emMemoria));
}

/** O último clique válido substitui o anterior. */
export function guardarReferencia(token: string): void {
  emMemoria = { token, em: Date.now() };
  aplicarConsentimento();
}

export function referenciaAtual(): string | undefined {
  if (emMemoria) return emMemoria.token;
  return consentiu() ? guardada()?.token : undefined;
}

/** Código de ?ref= ainda não registrado no servidor (devolvido uma vez só). */
export function retirarCodigoPendente(): string | null {
  const c = codigoPendente;
  codigoPendente = null;
  return c;
}

export function iniciarReferencia(): void {
  if (typeof window === "undefined") return;
  const entrada = window.__afiliado;
  if (entrada?.af) guardarReferencia(entrada.af);
  else if (entrada?.ref) codigoPendente = entrada.ref;
  window.addEventListener("cookie-consent-updated", aplicarConsentimento);
}

/** Só para teste. */
export function _reiniciarReferencia(): void {
  emMemoria = null;
  codigoPendente = null;
}
