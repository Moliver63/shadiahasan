/**
 * Regras puras da campanha nacional de afiliados de 12 meses (sem banco, sem rede).
 * Usadas pelo servidor, pelas telas e pelos testes.
 *
 * Venda válida = comissão liberada (paga e recebida, sem estorno depois do prazo de
 * liberação) feita dentro da janela da campanha. Cada pedido conta uma vez.
 * Estorno e cancelamento tiram a venda da contagem.
 */

export const VERSAO_REGULAMENTO_CAMPANHA = "2026-12-07-rascunho";

export type ConfigCampanha = {
  /** Chave geral. Nasce desligada. */
  ativa: boolean;
  /** Preenchido ao ligar. ISO 8601. */
  inicio: string | null;
  /** inicio + 12 meses. */
  fim: string | null;
  metaIphone: number;
  metaDubai: number;
  vagasEquipe: number;
  /** Modelo exato do iPhone, definido no início da campanha e escrito no regulamento. */
  modeloIphone: string;
  /** Referência interna, em centavos. Não aparece para o afiliado. */
  custoPassagemCents: number;
  /** Referência interna, em centavos. 0 = ainda não informado. */
  custoIphoneCents: number;
  /** Prazo de entrega depois do encerramento. */
  prazoEntregaDias: number;
};

export const CONFIG_CAMPANHA_PADRAO: ConfigCampanha = {
  ativa: false,
  inicio: null,
  fim: null,
  metaIphone: 200,
  metaDubai: 300,
  vagasEquipe: 3,
  modeloIphone: "iPhone 18 Pro, 256 GB",
  custoPassagemCents: 1_300_000,
  custoIphoneCents: 1_199_900,
  prazoEntregaDias: 60,
};

export function validarConfigCampanha(c: ConfigCampanha): string | null {
  const inteiro = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;
  if (!inteiro(c.metaIphone, 1, 100_000)) return "Meta do iPhone inválida.";
  if (!inteiro(c.metaDubai, 1, 100_000) || c.metaDubai <= c.metaIphone) return "A meta de Dubai precisa ser maior que a do iPhone.";
  if (!inteiro(c.vagasEquipe, 1, 20)) return "Número de vagas na equipe inválido.";
  if (!inteiro(c.custoPassagemCents, 0, 100_000_000)) return "Custo de referência da passagem inválido.";
  if (!inteiro(c.custoIphoneCents, 0, 100_000_000)) return "Custo de referência do iPhone inválido.";
  if (!inteiro(c.prazoEntregaDias, 1, 365)) return "Prazo de entrega inválido.";
  if (typeof c.modeloIphone !== "string" || c.modeloIphone.length > 120) return "Modelo do iPhone inválido.";
  if (c.ativa) {
    if (!c.modeloIphone.trim()) return "Informe o modelo exato do iPhone antes de ligar a campanha.";
    if (!c.inicio || !c.fim || Number.isNaN(Date.parse(c.inicio)) || Number.isNaN(Date.parse(c.fim)) || Date.parse(c.fim) <= Date.parse(c.inicio)) {
      return "Período da campanha inválido.";
    }
  }
  return null;
}

/** Lê a configuração gravada. Qualquer falha volta ao padrão, e a campanha fica desligada. */
export function lerConfigCampanhaGravada(bruto: string | null | undefined): ConfigCampanha {
  if (!bruto) return { ...CONFIG_CAMPANHA_PADRAO };
  try {
    const c = { ...CONFIG_CAMPANHA_PADRAO, ...(JSON.parse(bruto) as Partial<ConfigCampanha>) };
    c.ativa = c.ativa === true;
    return validarConfigCampanha(c) ? { ...CONFIG_CAMPANHA_PADRAO } : c;
  } catch {
    return { ...CONFIG_CAMPANHA_PADRAO };
  }
}

/** 12 meses corridos a partir do início (no mesmo dia do mês; 29/02 cai em 28/02). */
export function fimDaCampanha(inicio: Date): Date {
  const fim = new Date(inicio.getTime());
  const dia = fim.getUTCDate();
  fim.setUTCDate(1);
  fim.setUTCFullYear(fim.getUTCFullYear() + 1);
  const ultimo = new Date(Date.UTC(fim.getUTCFullYear(), fim.getUTCMonth() + 1, 0)).getUTCDate();
  fim.setUTCDate(Math.min(dia, ultimo));
  return fim;
}

export type EstadoCampanha = "desligada" | "em_andamento" | "encerrada";

export function estadoDaCampanha(c: ConfigCampanha, agora = new Date()): EstadoCampanha {
  if (!c.ativa || !c.inicio || !c.fim) return "desligada";
  if (agora.getTime() >= Date.parse(c.fim)) return "encerrada";
  if (agora.getTime() < Date.parse(c.inicio)) return "desligada";
  return "em_andamento";
}

/** A venda feita nesta data entra na campanha? */
export function dentroDaJanela(c: ConfigCampanha, quando: Date): boolean {
  if (!c.inicio || !c.fim) return false;
  return quando.getTime() >= Date.parse(c.inicio) && quando.getTime() < Date.parse(c.fim);
}

// ─── Metas e escolha ─────────────────────────────────────────────────────────

export type TipoPremio = "iphone" | "dubai";
export type AcaoMeta = "escolher_iphone" | "continuar_dubai" | "escolher_dubai";
export type FaseMeta = "abaixo_iphone" | "iphone_garantido" | "dubai_liberado" | "escolhido";

export const ROTULO_ACAO: Record<AcaoMeta, string> = {
  escolher_iphone: "Escolher o iPhone",
  continuar_dubai: "Continuar para a meta de Dubai",
  escolher_dubai: "Quero a passagem para Dubai",
};

export const ROTULO_PREMIO: Record<TipoPremio, string> = {
  iphone: "iPhone",
  dubai: "Passagem para Dubai",
};

const vendas = (n: number) => (n === 1 ? "1 venda" : `${n} vendas`);
const falta = (n: number) => (n === 1 ? "Falta 1 venda" : `Faltam ${n} vendas`);

export type SituacaoMetas = {
  fase: FaseMeta;
  vendas: number;
  faltaIphone: number;
  faltaDubai: number;
  /** 0 a 100, em relação à meta mais alta. */
  progressoPercentual: number;
  titulo: string;
  texto: string;
  acoes: AcaoMeta[];
};

/**
 * O que o painel mostra para o afiliado, só pelo número de vendas válidas e pela escolha já feita.
 * `escolha` é o prêmio já escolhido (um por afiliado) ou null.
 */
export function situacaoDasMetas(vendasValidas: number, escolha: TipoPremio | null, c: Pick<ConfigCampanha, "metaIphone" | "metaDubai">): SituacaoMetas {
  const v = Math.max(0, Math.floor(vendasValidas));
  const faltaIphone = Math.max(0, c.metaIphone - v);
  const faltaDubai = Math.max(0, c.metaDubai - v);
  const progressoPercentual = Math.min(100, Math.floor((v / c.metaDubai) * 100));
  const base = { vendas: v, faltaIphone, faltaDubai, progressoPercentual };

  if (escolha) {
    return {
      ...base, fase: "escolhido", acoes: [],
      titulo: escolha === "iphone" ? "Você escolheu o iPhone" : "Você escolheu a passagem para Dubai",
      texto: "A escolha é única e já está registrada. A equipe confirma a meta ao fim da campanha e combina a entrega com você.",
    };
  }
  if (v < c.metaIphone) {
    return {
      ...base, fase: "abaixo_iphone", acoes: [],
      titulo: `${vendas(v)} confirmadas`,
      texto: `${falta(faltaIphone)} para garantir o iPhone.`,
    };
  }
  if (v < c.metaDubai) {
    return {
      ...base, fase: "iphone_garantido", acoes: ["escolher_iphone", "continuar_dubai"],
      titulo: "iPhone garantido",
      texto: `iPhone garantido. ${falta(faltaDubai)} para você poder escolher Dubai.`,
    };
  }
  return {
    ...base, fase: "dubai_liberado", acoes: ["escolher_iphone", "escolher_dubai"],
    titulo: "Você chegou à meta de Dubai",
    texto: "Escolha entre o iPhone e a passagem para Dubai. Só dá para resgatar um prêmio.",
  };
}

export type ResultadoEscolha = { ok: true } | { ok: false; motivo: string };

/** Valida a escolha com o número de vendas válidas lido dentro da mesma transação. */
export function validarEscolha(
  tipo: TipoPremio, vendasValidas: number, jaEscolheu: boolean,
  c: Pick<ConfigCampanha, "metaIphone" | "metaDubai">, estado: EstadoCampanha,
): ResultadoEscolha {
  if (estado === "desligada") return { ok: false, motivo: "A campanha não está aberta." };
  if (jaEscolheu) return { ok: false, motivo: "Cada afiliado resgata um prêmio só. A sua escolha já foi registrada." };
  if (tipo !== "iphone" && tipo !== "dubai") return { ok: false, motivo: "Prêmio inválido." };
  const meta = tipo === "iphone" ? c.metaIphone : c.metaDubai;
  if (vendasValidas < meta) return { ok: false, motivo: `Esse prêmio libera com ${meta} vendas confirmadas. Você tem ${vendasValidas}.` };
  return { ok: true };
}

/** A meta ainda vale? Estorno depois da escolha pode derrubar a contagem. */
export function metaMantida(tipo: TipoPremio, vendasValidas: number, c: Pick<ConfigCampanha, "metaIphone" | "metaDubai">): boolean {
  return vendasValidas >= (tipo === "iphone" ? c.metaIphone : c.metaDubai);
}

/** Texto que o afiliado lê e confirma antes de resgatar. */
export function regrasDoResgate(tipo: TipoPremio, c: Pick<ConfigCampanha, "modeloIphone" | "prazoEntregaDias">): string[] {
  const comum = [
    "Você pode resgatar um prêmio só. Depois de confirmar, a escolha não muda.",
    "A meta é conferida ao fim da campanha. Estornos e cancelamentos tiram a venda da contagem.",
    "O prêmio é pessoal e não pode ser trocado por dinheiro.",
  ];
  if (tipo === "iphone") {
    return [
      `iPhone novo e lacrado${c.modeloIphone ? `: ${c.modeloIphone}` : ""}.`,
      `Entrega em até ${c.prazoEntregaDias} dias depois do encerramento da campanha.`,
      ...comum,
    ];
  }
  return [
    "Passagem individual, em classe econômica, com ida, volta e conexões incluídas.",
    "Saída do aeroporto comercial mais próximo da sua residência.",
    "As datas são combinadas com a equipe. Documentos de viagem, visto e despesas fora da passagem são por sua conta.",
    ...comum,
  ];
}

// ─── Ranking ─────────────────────────────────────────────────────────────────

export type LinhaRanking = {
  afiliadoId: number;
  vendas: number;
  /** Quando a última venda contada ficou válida (ms). Desempate: quem chegou primeiro. */
  chegouEmMs: number;
};

export type PosicaoRanking = LinhaRanking & { posicao: number };

/**
 * Mais vendas válidas primeiro. Empate: quem completou o total antes. Persistindo o empate,
 * o menor id (cadastro mais antigo). A ordem é sempre a mesma para os mesmos dados.
 */
export function ordenarRanking(linhas: LinhaRanking[]): PosicaoRanking[] {
  return [...linhas]
    .filter((l) => l.vendas > 0)
    .sort((a, b) => b.vendas - a.vendas || a.chegouEmMs - b.chegouEmMs || a.afiliadoId - b.afiliadoId)
    .map((l, i) => ({ ...l, posicao: i + 1 }));
}

/** "Maria da Silva" vira "Maria S.". O ranking nacional não mostra o nome inteiro. */
export function nomeNoRanking(nome: string): string {
  const partes = String(nome ?? "").trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return "Afiliado";
  if (partes.length === 1) return partes[0];
  const ultimo = partes[partes.length - 1];
  return `${partes[0]} ${ultimo.charAt(0).toUpperCase()}.`;
}

export type CandidatoEquipe = PosicaoRanking & { elegivel: boolean };

/** As vagas vão para os primeiros elegíveis na ordem do ranking. A equipe da Shadia decide a seleção. */
export function candidatosAEquipe<T extends CandidatoEquipe>(ranking: T[], vagas: number): T[] {
  return ranking.filter((r) => r.elegivel).slice(0, vagas);
}

export const CRITERIOS_EQUIPE = [
  "Cadastro ativo, com documentos aceitos, durante toda a campanha.",
  "Nenhuma violação dos termos do programa (autoindicação, spam, propaganda enganosa).",
  "Ao menos 1 venda válida dentro da campanha.",
  "Ranking por vendas válidas ao fim dos 12 meses. Empate: quem completou o total primeiro. Persistindo, o cadastro mais antigo.",
  "Ser bem colocado dá o direito de ser considerado. A contratação depende de entrevista e de acordo entre as partes.",
];

// ─── Orçamento (admin) ───────────────────────────────────────────────────────

export type ResumoOrcamento = {
  iphonesEscolhidos: number;
  dubaiEscolhidos: number;
  comprometidoCents: number;
  /** Se todos os afiliados que já passaram da meta de Dubai escolherem a passagem. */
  piorCasoCents: number;
  custoIphoneInformado: boolean;
};

export function orcamento(
  c: Pick<ConfigCampanha, "custoPassagemCents" | "custoIphoneCents">,
  escolhidos: { iphone: number; dubai: number },
  naMetaDeDubaiSemEscolha: number,
  naMetaDeIphoneSemEscolha: number,
): ResumoOrcamento {
  const comprometidoCents = escolhidos.iphone * c.custoIphoneCents + escolhidos.dubai * c.custoPassagemCents;
  const piorCasoCents = comprometidoCents
    + naMetaDeDubaiSemEscolha * Math.max(c.custoPassagemCents, c.custoIphoneCents)
    + naMetaDeIphoneSemEscolha * c.custoIphoneCents;
  return {
    iphonesEscolhidos: escolhidos.iphone, dubaiEscolhidos: escolhidos.dubai,
    comprometidoCents, piorCasoCents, custoIphoneInformado: c.custoIphoneCents > 0,
  };
}

export type StatusEscolha = "escolhido" | "confirmado" | "em_entrega" | "entregue" | "cancelado";

export const ROTULO_STATUS_ESCOLHA: Record<StatusEscolha, string> = {
  escolhido: "Escolhido (aguarda conferência)",
  confirmado: "Meta confirmada",
  em_entrega: "Em entrega",
  entregue: "Entregue",
  cancelado: "Cancelado",
};

/** Caminhos permitidos. Entregue e cancelado são finais. */
export const PROXIMOS_STATUS: Record<StatusEscolha, StatusEscolha[]> = {
  escolhido: ["confirmado", "cancelado"],
  confirmado: ["em_entrega", "cancelado"],
  em_entrega: ["entregue", "cancelado"],
  entregue: [],
  cancelado: [],
};
