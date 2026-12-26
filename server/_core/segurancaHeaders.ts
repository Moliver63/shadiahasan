/**
 * Cabeçalhos básicos de segurança em todas as respostas (item 6 da correção de 26/12/2026).
 * Nada de CSP completa: ela quebraria os pixels (Meta, TikTok, GA4, Clarity), o Stripe, o Asaas e os
 * vídeos (YouTube, Cloudflare Stream). Aqui só entra o que não afeta embed de terceiros nem o admin:
 *
 * - X-Content-Type-Options: o navegador não "adivinha" o tipo do arquivo.
 * - Referrer-Policy: manda só a origem para outros sites (links de afiliado e UTM continuam no próprio site).
 * - X-Frame-Options + frame-ancestors: só o próprio site pode embutir as páginas (anti clickjacking).
 *   Os vídeos de fora embutidos AQUI (YouTube etc.) não são afetados: a regra vale para quem embute o nosso site.
 * - Strict-Transport-Security: só em HTTPS, 1 ano, sem includeSubDomains/preload (decisão reversível).
 */
import type { NextFunction, Request, Response } from "express";

export function cabecalhosDeSeguranca(env: NodeJS.ProcessEnv = process.env) {
  const producao = env.NODE_ENV === "production";
  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Content-Security-Policy", "frame-ancestors 'self'");
    const https = req.secure || String(req.headers["x-forwarded-proto"] ?? "").split(",")[0].trim() === "https";
    if (producao && https) res.setHeader("Strict-Transport-Security", "max-age=31536000");
    next();
  };
}
