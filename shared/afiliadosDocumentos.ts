/**
 * Conferência de documentos de afiliado (sem banco, sem rede).
 *
 * A IA só LÊ o que está escrito nos arquivos. Quem compara com o cadastro é este
 * código, e quem aprova ou recusa é a equipe. Nada aqui comprova autenticidade.
 */
import { isValidCpfCnpj, onlyDigits } from "./br-document";

export const VERSAO_CONSENTIMENTO_DOCUMENTOS = "2026-11-30";

export const SLOTS = ["identidade_frente", "identidade_verso", "cpf", "endereco"] as const;
export type Slot = (typeof SLOTS)[number];
export type TipoIdentidade = "cnh" | "rg";

export const ROTULO_SLOT: Record<Slot, string> = {
  identidade_frente: "Documento com foto (frente)",
  identidade_verso: "Documento com foto (verso)",
  cpf: "CPF",
  endereco: "Comprovante de endereço",
};

export const LIMITE_ARQUIVO_BYTES = 5 * 1024 * 1024;
export const LIMITE_TOTAL_BYTES = 12 * 1024 * 1024;
export const IDADE_MAXIMA_COMPROVANTE_DIAS = 90;
/** Arquivos apagados este tanto de dias depois da decisão da equipe. */
export const DIAS_GUARDA_APOS_DECISAO = 90;
/** Envio que ninguém decidiu também não fica para sempre. */
export const DIAS_GUARDA_SEM_DECISAO = 180;

/** Situação da leitura automática. Nenhuma delas aprova ou recusa. */
export type SituacaoAnalise = "aguardando" | "analisando" | "sem_inconsistencias" | "conferir" | "manual";

export const ROTULO_ANALISE: Record<SituacaoAnalise, string> = {
  aguardando: "Aguardando análise",
  analisando: "Em análise pela IA",
  sem_inconsistencias: "Sem inconsistências",
  conferir: "Conferir",
  manual: "Conferência manual",
};

export function slotsObrigatorios(tipo: TipoIdentidade): Slot[] {
  return tipo === "rg" ? ["identidade_frente", "identidade_verso", "endereco"] : ["identidade_frente", "endereco"];
}

export type TipoLido = "cnh" | "rg" | "cpf" | "comprovante_endereco" | "outro";

export type Leitura = {
  slot: Slot;
  tipo: TipoLido;
  legivel: boolean;
  cortado: boolean;
  nome: string | null;
  cpf: string | null;
  nascimento: string | null; // AAAA-MM-DD
  validade: string | null;
  emissao: string | null;
  observacoes: string[];
};

export type Declarado = {
  nome: string;
  /** CPF do cadastro; null quando o cadastro é de empresa (CNPJ). */
  cpf: string | null;
  nascimento: string; // AAAA-MM-DD
  tipoIdentidade: TipoIdentidade;
};

const LIGACOES = new Set(["DE", "DA", "DO", "DAS", "DOS", "E"]);

function palavras(nome: string): string[] {
  return nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z\s]/g, " ").split(/\s+/).filter((p) => p && !LIGACOES.has(p));
}

/** Mesmo primeiro nome e todas as palavras do nome mais curto presentes no outro. */
export function mesmoNome(a: string, b: string): boolean {
  const x = palavras(a);
  const y = palavras(b);
  if (x.length < 2 || y.length < 2 || x[0] !== y[0]) return false;
  const [curto, longo] = x.length <= y.length ? [x, y] : [y, x];
  return curto.every((p) => longo.includes(p));
}

export function dataValida(v: string | null | undefined): v is string {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

const br = (iso: string) => iso.split("-").reverse().join("/");

export function idadeEm(nascimento: string, hoje: string): number {
  const anos = Number(hoje.slice(0, 4)) - Number(nascimento.slice(0, 4));
  return hoje.slice(5) < nascimento.slice(5) ? anos - 1 : anos;
}

/**
 * Devolve os pontos que a equipe precisa conferir. Lista vazia = nenhuma
 * inconsistência encontrada. O que não foi possível ler conta como ponto.
 * `hoje` no formato AAAA-MM-DD (Brasília).
 */
export function conferirDocumentos(leituras: Leitura[], enviados: Slot[], d: Declarado, hoje: string): string[] {
  const pontos: string[] = [];
  const por = new Map(leituras.map((l) => [l.slot, l]));

  for (const slot of enviados) {
    const l = por.get(slot);
    const onde = ROTULO_SLOT[slot];
    if (!l) { pontos.push(`${onde}: a IA não devolveu leitura deste arquivo.`); continue; }
    if (!l.legivel) pontos.push(`${onde}: imagem pouco legível.`);
    if (l.cortado) pontos.push(`${onde}: documento cortado ou incompleto.`);
    const esperado: TipoLido = slot === "cpf" ? "cpf" : slot === "endereco" ? "comprovante_endereco" : d.tipoIdentidade;
    // O cartão de CPF antigo ou a própria identidade servem no campo CPF
    const aceito = l.tipo === esperado || (slot === "cpf" && (l.tipo === "cnh" || l.tipo === "rg"));
    if (!aceito) pontos.push(`${onde}: o arquivo não parece ser o documento esperado.`);
    for (const o of l.observacoes.slice(0, 3)) pontos.push(`${onde}: observação da IA: ${o.slice(0, 200)}`);
  }

  const identidade = leituras.filter((l) => l.slot === "identidade_frente" || l.slot === "identidade_verso");
  const comCpf = [...identidade, ...leituras.filter((l) => l.slot === "cpf")];
  const empresa = d.cpf === null;

  const nomes = identidade.map((l) => l.nome).filter((n): n is string => !!n);
  if (!nomes.length) pontos.push("Nome não identificado no documento com foto.");
  else if (!empresa && nomes.some((n) => !mesmoNome(n, d.nome))) pontos.push("O nome do documento com foto é diferente do nome do cadastro.");

  const cpfs = comCpf.map((l) => onlyDigits(l.cpf ?? "")).filter(Boolean);
  if (!cpfs.length) pontos.push("CPF não identificado nos documentos.");
  else {
    if (cpfs.some((c) => c.length !== 11 || !isValidCpfCnpj(c))) pontos.push("Há um número de CPF inválido ou lido de forma incompleta.");
    else if (!empresa && cpfs.some((c) => c !== d.cpf)) pontos.push("O CPF dos documentos é diferente do CPF do cadastro.");
    else if (new Set(cpfs).size > 1) pontos.push("Os documentos mostram números de CPF diferentes.");
  }

  const nascimentos = identidade.map((l) => l.nascimento).filter(dataValida);
  if (!nascimentos.length) pontos.push("Data de nascimento não identificada no documento com foto.");
  else if (nascimentos.some((n) => n !== d.nascimento)) pontos.push("A data de nascimento do documento é diferente da informada.");
  if (idadeEm(d.nascimento, hoje) < 18) pontos.push("A data de nascimento informada indica menos de 18 anos.");

  if (d.tipoIdentidade === "cnh") {
    const validades = identidade.map((l) => l.validade).filter(dataValida);
    if (!validades.length) pontos.push("Validade da CNH não identificada.");
    else {
      const maior = validades.sort().at(-1)!;
      if (maior < hoje) pontos.push(`CNH vencida em ${br(maior)}.`);
    }
  }

  const end = por.get("endereco");
  if (end) {
    if (!dataValida(end.emissao)) pontos.push("Data do comprovante de endereço não identificada.");
    else {
      const dias = Math.floor((Date.parse(`${hoje}T00:00:00Z`) - Date.parse(`${end.emissao}T00:00:00Z`)) / 86_400_000);
      if (dias > IDADE_MAXIMA_COMPROVANTE_DIAS) pontos.push(`Comprovante de endereço de ${br(end.emissao)}, com mais de ${IDADE_MAXIMA_COMPROVANTE_DIAS} dias.`);
      // Conta de luz e telefone trazem vencimento ou emissão no máximo um pouco à frente
      if (dias < -45) pontos.push("A data do comprovante de endereço está no futuro.");
    }
    const titulares = empresa ? [d.nome, ...nomes] : [d.nome];
    if (!end.nome) pontos.push("Titular do comprovante de endereço não identificado.");
    else if (!titulares.some((t) => mesmoNome(end.nome!, t))) pontos.push("O comprovante de endereço está em nome de outra pessoa.");
  }

  return pontos;
}
