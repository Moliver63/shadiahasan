/** Regra do pagamento no painel do afiliado: documentos aprovados e Pix no próprio CPF. */
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { dataDaVersao, type DiferencaDeRegra } from "@shared/afiliados";
import { BOTAO_CLARO, CARTAO, dataBR } from "@/components/afiliados/marca";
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
  const data = dataDaVersao(termos.versaoAtual);
  return (
    <section role="alert" className={`${CARTAO} flex flex-wrap items-center justify-between gap-3 border-[#E0B45A] bg-[#FBF3E4]`}>
      <p className="max-w-2xl text-sm text-[#5A3A08]">
        Atualizamos os termos do programa de afiliados (versão de {data}). Mudou o jeito de receber (documentos aprovados e chave Pix no seu CPF) e entrou o aviso de que a comissão pode mudar, sempre só para vendas futuras e com aviso aqui no painel.
        {" "}<a href="/afiliados/termos" className="font-semibold underline">Ler os termos</a>
      </p>
      <button type="button" className={BOTAO_CLARO} disabled={aceitar.isPending} onClick={() => aceitar.mutate()}>Li e aceito os novos termos</button>
    </section>
  );
}

/** Aviso de que as regras da comissão mudaram. Vale para vendas feitas a partir da data indicada. */
export function AvisoMudancaRegras({ aviso }: { aviso: { desde: string; diferencas: DiferencaDeRegra[] } | null | undefined }) {
  const utils = trpc.useUtils();
  const visto = trpc.afiliados.regrasVistas.useMutation({
    onSuccess: () => utils.afiliados.painel.invalidate(),
    onError: (e) => toast.error(e.message),
  });
  if (!aviso) return null;
  return (
    <section role="alert" className={`${CARTAO} space-y-3 border-[#E0B45A] bg-[#FBF3E4]`} data-testid="aviso-mudanca-regras">
      <p className="text-sm font-semibold text-[#5A3A08]">As regras da comissão mudaram</p>
      <ul className="space-y-1 text-sm text-[#5A3A08]">
        {aviso.diferencas.map((d) => (
          <li key={d.regra}><strong>{d.rotulo}:</strong> era {d.antes}, agora {d.depois}.</li>
        ))}
      </ul>
      <p className="text-sm text-[#5A3A08]">
        Vale para vendas feitas a partir de {dataBR(aviso.desde, true)}. As vendas anteriores seguem as regras da época e não mudam.
      </p>
      <button type="button" className={BOTAO_CLARO} disabled={visto.isPending} onClick={() => visto.mutate()}>Entendi</button>
    </section>
  );
}
