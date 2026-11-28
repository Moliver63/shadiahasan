/**
 * Origem da campanha para quem aceita os cookies depois de já ter navegado.
 *
 * O GA4 lê as UTMs da URL no momento em que carrega. Neste site de página única
 * a primeira troca de tela apaga essas UTMs, e quem aceitava depois entrava como
 * "direto". Aqui elas ficam só na memória da aba (nada é gravado sem aceite) e
 * entram na configuração do GA4 quando ele carrega.
 */
const CAMPOS: Array<[string, string]> = [
  ["utm_source", "campaign_source"],
  ["utm_medium", "campaign_medium"],
  ["utm_campaign", "campaign_name"],
  ["utm_id", "campaign_id"],
  ["utm_term", "campaign_term"],
  ["utm_content", "campaign_content"],
];

export function campanhaDaEntrada(buscaDaEntrada: string, buscaAtual: string): Record<string, string> {
  // A URL atual ainda tem origem: o próprio GA4 lê.
  if (new URLSearchParams(buscaAtual).has("utm_source")) return {};
  const entrada = new URLSearchParams(buscaDaEntrada);
  if (!entrada.get("utm_source")) return {};
  const saida: Record<string, string> = {};
  for (const [utm, ga4] of CAMPOS) {
    const v = entrada.get(utm)?.slice(0, 100);
    if (v) saida[ga4] = v;
  }
  return saida;
}
