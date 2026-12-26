/** Regra do pagamento no painel do afiliado: documentos aprovados e Pix no próprio CPF. */
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { BOTAO_CLARO, CARTAO } from "@/components/afiliados/marca";
import {
  AVISO_RETENCAO, ITENS_DOCUMENTOS, ROTULO_DOCUMENTOS, ROTULO_PIX, type SituacaoDocumentos, type SituacaoPix,
} from "@shared/afiliadosPagamento";

export type PagamentoDoPainel = { liberado: boolean; documentos: SituacaoDocumentos; pix: SituacaoPix; faltas: string[] };

const COR: Record<string, string> = { ok: "text-[#1F6B3B]", pendente: "text-[#8A5A12]", analise: "text-[#0B3354]" };
const tom = (rotulo: string) => (rotulo.startsWith("Ok") || rotulo === "Aprovado" ? COR.ok : rotulo.startsWith("Em ") ? COR.analise : COR.pendente);

/** Lista com o status de cada documento. O status vem da decisão da equipe sobre o envio. */
export function StatusDosDocumentos({ situacao }: { situacao: SituacaoDocumentos }) {
  const rotulo = ROTULO_DOCUMENTOS[situacao];
  return (
    <ul className="space-y-1 text-sm" aria-label="Status dos documentos">
      {ITENS_DOCUMENTOS.map((nome) => (
        <li key={nome} className="flex flex-wrap justify-between gap-2"><span>{nome}</span><span className={`font-semibold ${tom(rotulo)}`}>{rotulo}</span></li>
      ))}
    </ul>
  );
}

/** "Envie seus documentos para receber": aparece enquanto o pagamento está retido. */
export function AvisoPagamento({ pagamento }: { pagamento: PagamentoDoPainel }) {
  if (pagamento.liberado) return null;
  return (
    <section role="status" className="space-y-3 rounded-2xl bg-[#0B3354] p-5 text-white">
      <h2 className="text-lg font-semibold">Envie seus documentos para receber</h2>
      <p className="max-w-2xl text-sm text-[#DCE6EE]">
        Sua conta já pode divulgar e as comissões acumulam normalmente. Para receber o pagamento, a equipe precisa aprovar seus documentos
        (CNH ou RG, CPF e comprovante de endereço) e a chave Pix precisa estar no seu CPF.
      </p>
      <div className="grid gap-4 rounded-xl bg-white/10 p-4 text-sm sm:grid-cols-2">
        <div>
          <p className="mb-1 font-semibold">Documentos</p>
          <ul className="space-y-1">
            {ITENS_DOCUMENTOS.map((n) => <li key={n} className="flex justify-between gap-2"><span>{n}</span><span className="font-semibold">{ROTULO_DOCUMENTOS[pagamento.documentos]}</span></li>)}
          </ul>
        </div>
        <div>
          <p className="mb-1 font-semibold">Chave Pix</p>
          <p>{ROTULO_PIX[pagamento.pix]}</p>
        </div>
      </div>
      <p className="max-w-2xl text-sm text-[#DCE6EE]">{AVISO_RETENCAO}</p>
      <div className="flex flex-wrap gap-2">
        {pagamento.documentos !== "aceito" && pagamento.documentos !== "em_analise" && <a href="#documentos" className={BOTAO_CLARO}>Enviar documentos</a>}
        {pagamento.pix === "sem_chave" && <a href="#pagamentos" className={BOTAO_CLARO}>Cadastrar chave Pix</a>}
      </div>
    </section>
  );
}

/** Quem aceitou uma versão antiga dos termos aceita a nova aqui. */
export function AvisoTermosNovos({ termos }: { termos: { precisaAceitar: boolean; versaoAtual: string } }) {
  const utils = trpc.useUtils();
  const aceitar = trpc.afiliados.aceitarTermos.useMutation({
    onSuccess: () => { toast.success("Termos aceitos."); utils.afiliados.painel.invalidate(); },
    onError: (e) => toast.error(e.message),
  });
  if (!termos.precisaAceitar) return null;
  const data = termos.versaoAtual.split("-").reverse().join("/");
  return (
    <section role="alert" className={`${CARTAO} flex flex-wrap items-center justify-between gap-3 border-[#E0B45A] bg-[#FBF3E4]`}>
      <p className="max-w-2xl text-sm text-[#5A3A08]">
        Atualizamos os termos do programa de afiliados (versão de {data}). A mudança trata de como o pagamento funciona: para receber comissão, é preciso ter os documentos aprovados e a chave Pix no seu CPF.
        {" "}<a href="/afiliados/termos" className="font-semibold underline">Ler os termos</a>
      </p>
      <button type="button" className={BOTAO_CLARO} disabled={aceitar.isPending} onClick={() => aceitar.mutate()}>Li e aceito os novos termos</button>
    </section>
  );
}
