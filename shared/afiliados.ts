/**
 * Regras puras do programa de afiliados (sem banco, sem rede).
 * Usadas pelo servidor e pelas telas. Dinheiro sempre em centavos.
 */

/** Muda a cada revisão do texto dos termos. Formato AAAA-MM-DD, com sufixo -b, -c... para mais de uma revisão no mesmo dia. */
export const VERSAO_TERMOS_AFILIADOS = "2026-12-26-b";

/** "2026-12-26-b" vira "26/12/2026". */
export function dataDaVersao(versao: string): string {
  return versao.slice(0, 10).split("-").reverse().join("/");
}

export type AprovacaoAfiliado = "manual" | "automatica";

export type ConfigAfiliados = {
  /** Chave geral. Nasce desligada. */
  ativo: boolean;
  percentual: number;
  janelaDias: number;
  diasLiberacao: number;
  saqueMinimoCents: number;
  diaPagamento: number;
  aprovacao: AprovacaoAfiliado;
  /** Programas (contentCollections) que geram comissão. */
  programas: number[];
};

export const CONFIG_PADRAO: ConfigAfiliados = {
  ativo: false,
  percentual: 20,
  janelaDias: 30,
  diasLiberacao: 15,
  saqueMinimoCents: 5000,
  diaPagamento: 10,
  aprovacao: "manual",
  programas: [1, 2, 8, 9],
};

/** Limites aceitos pelo servidor. A liberação nunca fica antes dos 7 dias de arrependimento (CDC art. 49). */
export const LIMITES = {
  percentual: [1, 50],
  janelaDias: [1, 90],
  diasLiberacao: [7, 120],
  saqueMinimoCents: [100, 100_000],
  diaPagamento: [1, 28],
} as const;

export function validarConfig(c: ConfigAfiliados): string | null {
  const nomes: Record<keyof typeof LIMITES, string> = {
    percentual: "Comissão (%)",
    janelaDias: "Janela de atribuição",
    diasLiberacao: "Prazo de liberação",
    saqueMinimoCents: "Saque mínimo (centavos)",
    diaPagamento: "Dia de pagamento",
  };
  for (const k of Object.keys(LIMITES) as Array<keyof typeof LIMITES>) {
    const [min, max] = LIMITES[k];
    const v = c[k];
    if (!Number.isInteger(v) || v < min || v > max) return `${nomes[k]} precisa ser um número inteiro entre ${min} e ${max}.`;
  }
  if (c.aprovacao !== "manual" && c.aprovacao !== "automatica") return "Forma de aprovação inválida.";
  if (!Array.isArray(c.programas) || c.programas.some((p) => !Number.isInteger(p) || p <= 0)) return "Lista de programas inválida.";
  return null;
}

/** Lê a configuração gravada; campo ausente ou inválido volta ao padrão (e o programa fica desligado). */
export function lerConfigGravada(bruto: string | null | undefined): ConfigAfiliados {
  if (!bruto) return { ...CONFIG_PADRAO };
  try {
    const c = { ...CONFIG_PADRAO, ...(JSON.parse(bruto) as Partial<ConfigAfiliados>) };
    c.ativo = c.ativo === true;
    return validarConfig(c) ? { ...CONFIG_PADRAO } : c;
  } catch {
    return { ...CONFIG_PADRAO };
  }
}

// ─── Dinheiro ────────────────────────────────────────────────────────────────

/**
 * Base: o que foi pago pelo curso, depois de desconto e antes das taxas.
 * Juros e multa (pago acima do preço cobrado) não entram.
 */
export function baseDaComissao(pagoCents: number, precoCobradoCents: number): number {
  return Math.max(0, Math.min(Math.round(pagoCents), Math.round(precoCobradoCents)));
}

/** Percentual sobre a base menos o que foi estornado, arredondado para baixo. */
export function valorDaComissao(baseCents: number, percentual: number, estornadoCents = 0): number {
  const liquida = Math.max(0, Math.round(baseCents) - Math.max(0, Math.round(estornadoCents)));
  return Math.floor((liquida * percentual) / 100);
}

export type StatusComissao = "pendente" | "aprovada" | "disponivel" | "paga" | "cancelada" | "estornada";

export const ROTULO_COMISSAO: Record<StatusComissao, string> = {
  pendente: "Pendente",
  aprovada: "Aprovada",
  disponivel: "Disponível para pagamento",
  paga: "Paga",
  cancelada: "Cancelada",
  estornada: "Estornada",
};

export type FatosDaComissao = {
  /** Compra deixou de valer (estorno, chargeback, revogação, cobrança removida). */
  desfeita: boolean;
  /** Disputa em andamento ou valor de estorno parcial ainda desconhecido: nada é liberado. */
  retida: boolean;
  /** O dinheiro já caiu na conta do Asaas. */
  recebida: boolean;
  /** Já saiu num saque pago. */
  paga: boolean;
  prazoVencido: boolean;
  /** Já foi liberada alguma vez (entrou no extrato). */
  jaCreditada: boolean;
  valorCents: number;
};

/**
 * Situação da comissão a partir dos fatos. É determinística: rodar de novo com
 * os mesmos fatos dá o mesmo resultado, venha o evento em que ordem vier.
 */
export function situacaoDaComissao(f: FatosDaComissao): StatusComissao {
  if (f.desfeita || f.valorCents <= 0) return f.paga ? "estornada" : "cancelada";
  if (f.paga) return "paga";
  if (!f.prazoVencido) return "pendente";
  // Disputa em aberto: quem ainda não foi liberado espera; o que já estava liberado volta a esperar.
  if (f.retida) return f.jaCreditada ? "aprovada" : "pendente";
  return f.recebida ? "disponivel" : "aprovada";
}

/** Quanto desta comissão deve estar somado no extrato do afiliado. */
export function valorNoExtrato(status: StatusComissao, valorCents: number): number {
  return status === "disponivel" || status === "paga" ? valorCents : 0;
}

export function somarDias(data: Date, dias: number): Date {
  return new Date(data.getTime() + dias * 86_400_000);
}

/** Próximo dia de pagamento (data de Brasília), a partir de hoje. */
export function proximoPagamento(dia: number, agora = new Date()): string {
  const hoje = new Date(agora.getTime() - 3 * 3_600_000);
  let ano = hoje.getUTCFullYear();
  let mes = hoje.getUTCMonth();
  if (hoje.getUTCDate() > dia) mes++;
  if (mes > 11) { mes = 0; ano++; }
  return `${String(dia).padStart(2, "0")}/${String(mes + 1).padStart(2, "0")}/${ano}`;
}

// ─── Código, link e atribuição ───────────────────────────────────────────────

export const FORMATO_CODIGO = /^AF\d{5,8}$/;

export function normalizarCodigo(v: unknown): string | null {
  const c = String(v ?? "").trim().toUpperCase();
  return FORMATO_CODIGO.test(c) ? c : null;
}

export function slugDoPrograma(titulo: string): string {
  return titulo
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function linkDoPrograma(base: string, titulo: string, codigo: string): string {
  return `${base}/cursos/${slugDoPrograma(titulo)}?ref=${codigo}`;
}

const ROBOS = /bot\b|crawler|spider|preview|facebookexternalhit|whatsapp\/|telegrambot|slurp|headless|curl\/|wget\/|python-requests|monitor/i;

/** Prévia de link e robôs não contam como clique nem recebem atribuição. */
export function pareceRobo(userAgent: string | null | undefined): boolean {
  return !userAgent || ROBOS.test(userAgent);
}

export type MotivoBloqueio = "mesma_conta" | "mesmo_email" | "mesmo_documento";

export const ROTULO_BLOQUEIO: Record<MotivoBloqueio, string> = {
  mesma_conta: "Compra feita na própria conta",
  mesmo_email: "Mesmo e-mail do afiliado",
  mesmo_documento: "Mesmo CPF/CNPJ do afiliado",
};

/** Compara e-mails como a mesma caixa (maiúsculas; no Gmail, pontos e +etiqueta). */
export function emailComparavel(email: string | null | undefined): string {
  const e = String(email ?? "").trim().toLowerCase();
  const [local, dominio] = e.split("@");
  if (!dominio) return e;
  if (dominio === "gmail.com" || dominio === "googlemail.com") return `${local.split("+")[0].replace(/\./g, "")}@gmail.com`;
  return `${local.split("+")[0]}@${dominio}`;
}

export type TipoMaterial = "imagem" | "story" | "video" | "banner" | "whatsapp" | "descricao" | "ideia";

export const ROTULO_MATERIAL: Record<TipoMaterial, string> = {
  imagem: "Imagem para Instagram",
  story: "Stories",
  video: "Vídeo ou Reels",
  banner: "Banner",
  whatsapp: "Texto para WhatsApp",
  descricao: "Descrição do curso",
  ideia: "Sugestão de conteúdo",
};

/** CSV seguro para planilha: aspas e nada que o Excel interprete como fórmula. */
export function celulaCsv(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

export function paraCsv(cabecalho: string[], linhas: unknown[][]): string {
  return "﻿" + [cabecalho, ...linhas].map((l) => l.map(celulaCsv).join(";")).join("\r\n");
}

// ─── Mudança de regras de comissão ───────────────────────────────────────────

/** Regras que mexem no bolso do afiliado. Mudar qualquer uma gera aviso no painel. */
export const REGRAS_DA_COMISSAO = ["percentual", "janelaDias", "diasLiberacao", "diaPagamento", "saqueMinimoCents"] as const;
export type RegraDaComissao = (typeof REGRAS_DA_COMISSAO)[number];

export const ROTULO_REGRA: Record<RegraDaComissao, string> = {
  percentual: "Comissão",
  janelaDias: "Janela de atribuição",
  diasLiberacao: "Liberação da comissão",
  diaPagamento: "Dia do pagamento",
  saqueMinimoCents: "Saque mínimo",
};

const reais = (c: number) => `R$ ${(c / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function valorDaRegra(regra: RegraDaComissao, c: Pick<ConfigAfiliados, RegraDaComissao>): string {
  switch (regra) {
    case "percentual": return `${c.percentual}%`;
    case "janelaDias": return `${c.janelaDias} dias`;
    case "diasLiberacao": return `${c.diasLiberacao} dias após o pagamento`;
    case "diaPagamento": return `até o dia ${c.diaPagamento} de cada mês`;
    case "saqueMinimoCents": return reais(c.saqueMinimoCents);
  }
}

export type DiferencaDeRegra = { regra: RegraDaComissao; rotulo: string; antes: string; depois: string };

/** O que muda entre duas configurações, só nas regras da comissão. Vazio = nada mudou. */
export function diferencasDeRegras(antes: ConfigAfiliados, depois: ConfigAfiliados): DiferencaDeRegra[] {
  return REGRAS_DA_COMISSAO.filter((r) => antes[r] !== depois[r]).map((r) => ({
    regra: r, rotulo: ROTULO_REGRA[r], antes: valorDaRegra(r, antes), depois: valorDaRegra(r, depois),
  }));
}
