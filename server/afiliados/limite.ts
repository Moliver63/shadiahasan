/** Limite simples em memória, por chave, para as rotas do programa. */
const janelas = new Map<string, number[]>();

export function excedeuLimite(chave: string, maximo: number, janelaMs: number, agora = Date.now()): boolean {
  const recentes = (janelas.get(chave) ?? []).filter((t) => agora - t < janelaMs);
  if (recentes.length >= maximo) return true;
  recentes.push(agora);
  janelas.set(chave, recentes);
  // Memória limitada: sai o mais antigo, sem zerar os limites de todo mundo
  while (janelas.size > 5000) janelas.delete(janelas.keys().next().value as string);
  return false;
}

export function ipDoPedido(req: { headers: Record<string, unknown>; ip?: string }): string | null {
  // Mesma regra do resto do projeto (ver routers/trial.ts): atrás dos proxies do
  // Render, `req.ip` pode ser o endereço do proxy; o primeiro de x-forwarded-for é
  // o visitante. O cabeçalho pode ser forjado, por isso o IP só serve para limite de
  // chamadas e alerta ao painel, nunca para decidir pagamento.
  const encaminhado = req.headers["x-forwarded-for"];
  const primeiro = String(Array.isArray(encaminhado) ? encaminhado[0] : encaminhado ?? "").split(",")[0].trim();
  return primeiro || req.ip || null;
}
