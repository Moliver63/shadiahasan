/** Aba "Documentos" do painel: o afiliado envia fotos ou PDF para a equipe conferir. */
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { Camera, CheckCircle2, Clock, FileText, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { BOTAO_VERDE, CAMPO, CARTAO, dataBR, SERIF } from "@/components/afiliados/marca";
import {
  DIAS_GUARDA_APOS_DECISAO, IDADE_MAXIMA_COMPROVANTE_DIAS, LIMITE_ARQUIVO_BYTES, LIMITE_TOTAL_BYTES, ROTULO_SLOT, slotsObrigatorios, type Slot, type TipoIdentidade,
} from "@shared/afiliadosDocumentos";

type Pronto = { base64: string; bytes: number; nome: string; previa: string | null; aviso?: string };

/** Acima disto a foto é recomprimida, para a análise automática conseguir ler. */
const ALVO_FOTO_BYTES = 2_500_000;

const LIMITE_PDF_ORIGINAL_BYTES = 20 * 1024 * 1024;

const lerBase64 = (b: Blob) => new Promise<string>((ok, erro) => {
  const f = new FileReader();
  f.onload = () => ok(String(f.result).split(",")[1] ?? "");
  f.onerror = () => erro(new Error("leitura"));
  f.readAsDataURL(b);
});

const paraJpeg = async (tela: HTMLCanvasElement, nome: string, aviso?: string): Promise<Pronto> => {
  for (const qualidade of [0.85, 0.7, 0.55]) {
    const blob = await new Promise<Blob | null>((ok) => tela.toBlob(ok, "image/jpeg", qualidade));
    if (blob && blob.size <= ALVO_FOTO_BYTES) return { base64: await lerBase64(blob), bytes: blob.size, nome, previa: URL.createObjectURL(blob), aviso };
  }
  throw new Error("Foto grande demais.");
};

/**
 * Tudo vira JPEG de até 2200 px: envia rápido no celular, sai sem os dados
 * escondidos da câmera (como a localização) e a análise consegue ler. Se este
 * aparelho não conseguir converter um PDF, ele vai como está para a equipe.
 */
async function preparar(arquivo: File): Promise<Pronto> {
  if (arquivo.type === "application/pdf") {
    if (arquivo.size > LIMITE_PDF_ORIGINAL_BYTES) throw new Error("PDF maior que 20 MB.");
    try {
      const { pdfParaImagem } = await import("@/lib/pdfParaImagem");
      const { tela, paginas } = await pdfParaImagem(arquivo, 2200);
      return await paraJpeg(tela, arquivo.name, paginas > 1 ? "Usamos só a primeira página. Se faltar algo, envie uma foto da outra." : undefined);
    } catch (e) {
      if (e instanceof Error && e.name === "PasswordException") throw new Error("Este PDF tem senha. Envie uma foto ou um PDF sem senha.");
      if (arquivo.size > LIMITE_ARQUIVO_BYTES) throw new Error("PDF maior que 5 MB. Envie uma foto.");
      return { base64: await lerBase64(arquivo), bytes: arquivo.size, nome: arquivo.name, previa: null };
    }
  }
  const url = URL.createObjectURL(arquivo);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const escala = Math.min(1, 2200 / Math.max(img.naturalWidth, img.naturalHeight));
    const tela = document.createElement("canvas");
    tela.width = Math.round(img.naturalWidth * escala);
    tela.height = Math.round(img.naturalHeight * escala);
    const ctx = tela.getContext("2d");
    if (!ctx) throw new Error("sem canvas");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(img, 0, 0, tela.width, tela.height);
    return await paraJpeg(tela, arquivo.name);
  } catch {
    throw new Error("Não foi possível abrir este arquivo. Envie uma foto (JPG ou PNG) ou um PDF.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

const AJUDA: Record<Slot, string> = {
  identidade_frente: "Documento inteiro, sem reflexo. A CNH digital em PDF também serve.",
  identidade_verso: "O verso do mesmo documento.",
  cpf: "Só se o número não aparecer no documento com foto.",
  endereco: `Conta de água, luz, internet ou telefone no seu nome, dos últimos ${IDADE_MAXIMA_COMPROVANTE_DIAS} dias.`,
};

export function DocumentosAfiliado({ situacao, motivo, enviadoEm, bloqueado }: {
  situacao: "nao_enviado" | "em_analise" | "aceito" | "reenviar"; motivo: string | null; enviadoEm: string | null; bloqueado: boolean;
}) {
  if (situacao === "aceito" || situacao === "em_analise") {
    const aceito = situacao === "aceito";
    const Icone = aceito ? CheckCircle2 : Clock;
    return (
      <div className={`${CARTAO} flex max-w-xl items-start gap-4`} role="status">
        <Icone className="mt-1 h-7 w-7 shrink-0 text-[#23686C]" aria-hidden />
        <div>
          <h2 className={`${SERIF} text-2xl font-semibold text-[#0B3354]`}>{aceito ? "Documentos aceitos" : "Documentos recebidos"}</h2>
          <p className="mt-1 text-[#5B6770]">{aceito ? "Não há nada mais a enviar." : `Enviados em ${dataBR(enviadoEm, true)}. A equipe vai conferir e avisar se precisar de algo.`}</p>
        </div>
      </div>
    );
  }
  if (bloqueado) return <p className={CARTAO}>O envio não está disponível para este cadastro.</p>;
  return <Formulario motivo={situacao === "reenviar" ? motivo : null} />;
}

function Formulario({ motivo }: { motivo: string | null }) {
  const utils = trpc.useUtils();
  const [tipo, setTipo] = useState<TipoIdentidade>("cnh");
  const [nascimento, setNascimento] = useState("");
  const [arquivos, setArquivos] = useState<Partial<Record<Slot, Pronto>>>({});
  const [preparando, setPreparando] = useState<Slot | null>(null);
  const [aceito, setAceito] = useState(false);
  const [erro, setErro] = useState("");
  const enviar = trpc.afiliados.enviarDocumentos.useMutation({
    onSuccess: () => { toast.success("Documentos enviados."); setArquivos({}); utils.afiliados.painel.invalidate(); },
    onError: (e) => { setErro(e.message); utils.afiliados.painel.invalidate(); },
  });
  useEffect(() => setErro(""), [tipo, arquivos, nascimento, aceito]);
  const previas = useRef(new Set<string>());
  useEffect(() => () => previas.current.forEach((u) => URL.revokeObjectURL(u)), []);

  const obrigatorios = slotsObrigatorios(tipo);
  const campos: Slot[] = ["identidade_frente", "identidade_verso", "cpf", "endereco"];

  const escolher = async (slot: Slot, f: File | undefined) => {
    if (!f) return;
    setPreparando(slot);
    try {
      const p = await preparar(f);
      if (p.previa) previas.current.add(p.previa);
      setArquivos((a) => ({ ...a, [slot]: p }));
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível abrir o arquivo.");
    } finally {
      setPreparando(null);
    }
  };

  const submeter = (e: React.FormEvent) => {
    e.preventDefault();
    const lista = campos.flatMap((slot) => (arquivos[slot] ? [{ slot, base64: arquivos[slot]!.base64, bytes: arquivos[slot]!.bytes }] : []));
    const falta = obrigatorios.filter((s) => !arquivos[s]);
    if (!nascimento) return setErro("Informe sua data de nascimento.");
    if (falta.length) return setErro(`Falta enviar: ${falta.map((s) => ROTULO_SLOT[s].toLowerCase()).join(", ")}.`);
    if (lista.reduce((t, a) => t + a.bytes, 0) > LIMITE_TOTAL_BYTES) return setErro("Os arquivos somam mais de 12 MB. Envie fotos menores.");
    if (!aceito) return setErro("É preciso autorizar o envio e a análise dos documentos.");
    enviar.mutate({ tipoIdentidade: tipo, nascimento, aceitouConsentimento: true, arquivos: lista.map(({ slot, base64 }) => ({ slot, base64 })) });
  };

  return (
    // data-clarity-mask: a gravação de sessões do Clarity não registra nada daqui
    <form onSubmit={submeter} noValidate data-clarity-mask="true" className="max-w-2xl space-y-4">
      {motivo && <p role="alert" className="rounded-xl bg-[#FBF3E4] p-4 text-sm font-medium text-[#8A5A12]">A equipe pediu um novo envio: {motivo}</p>}
      <div className={`${CARTAO} grid gap-4 sm:grid-cols-2`}>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold">Documento com foto</legend>
          <div className="grid grid-cols-2 gap-2">
            {(["cnh", "rg"] as const).map((t) => (
              <label key={t} className={`flex min-h-12 cursor-pointer items-center justify-center rounded-xl border text-sm font-semibold focus-within:outline-2 focus-within:outline-[#23686C] ${tipo === t ? "border-[#0B3354] bg-[#0B3354] text-white" : "border-[#8A939A] bg-white"}`}>
                <input type="radio" name="tipo" className="sr-only" checked={tipo === t} onChange={() => setTipo(t)} />{t.toUpperCase()}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1.5 text-sm font-semibold">Data de nascimento
          <input type="date" className={`${CAMPO} appearance-none`} value={nascimento} onChange={(e) => setNascimento(e.target.value)} />
        </label>
      </div>
      <ul className="space-y-3">
        {campos.map((slot) => {
          const a = arquivos[slot];
          return (
            <li key={slot} className={`${CARTAO} flex items-center gap-4`}>
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[#E6EFEE] text-[#23686C]">
                {a?.previa ? <img src={a.previa} alt="" className="h-full w-full object-cover" /> : a ? <FileText className="h-7 w-7" aria-hidden /> : <Camera className="h-7 w-7" aria-hidden />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{ROTULO_SLOT[slot]}{!obrigatorios.includes(slot) && <span className="font-normal text-[#5B6770]"> (opcional)</span>}</p>
                <p className={`text-sm text-[#5B6770] ${a ? "truncate" : ""}`}>{a ? a.nome : AJUDA[slot]}</p>
                {a?.aviso && <p role="status" className="text-sm font-medium text-[#8A5A12]">{a.aviso}</p>}
                <label className="mt-1 inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-[#23686C] underline focus-within:outline-2 focus-within:outline-[#23686C]">
                  <input type="file" className="sr-only" accept="image/*,application/pdf" aria-label={`${a ? "Trocar" : "Escolher"} arquivo: ${ROTULO_SLOT[slot]}`}
                    onChange={(e) => { void escolher(slot, e.target.files?.[0]); e.target.value = ""; }} />
                  {preparando === slot ? "Preparando…" : a ? "Trocar arquivo" : "Tirar foto ou escolher arquivo"}
                </label>
              </div>
            </li>
          );
        })}
      </ul>
      <div className={`${CARTAO} space-y-3`}>
        <p className="flex items-start gap-3 text-sm text-[#5B6770]">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#23686C]" aria-hidden />
          <span>Os arquivos são guardados cifrados, só a equipe abre e são apagados {DIAS_GUARDA_APOS_DECISAO} dias depois da decisão. Uma inteligência artificial operada pela empresa Groq lê os dados para apontar o que conferir. Ela não aprova nem recusa ninguém.</span>
        </p>
        <label className="flex min-h-11 items-start gap-3 text-sm font-medium">
          <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[#23686C]" checked={aceito} onChange={(e) => setAceito(e.target.checked)} />
          <span>Autorizo o envio destes documentos e a análise deles por inteligência artificial, inclusive com processamento fora do Brasil, para conferir meu cadastro de afiliado, como descrito nos <Link href="/afiliados/termos" className="text-[#23686C] underline">termos</Link>.</span>
        </label>
        {erro && <p role="alert" className="text-sm font-medium text-[#8C2F22]">{erro}</p>}
        <button type="submit" className={`${BOTAO_VERDE} w-full sm:w-auto`} disabled={enviar.isPending || preparando !== null}>{enviar.isPending ? "Enviando…" : "Enviar documentos"}</button>
      </div>
    </form>
  );
}
