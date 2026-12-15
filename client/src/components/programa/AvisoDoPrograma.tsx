import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AutorizacaoEmail } from "@/components/AutorizacaoEmail";
import { trpc } from "@/lib/trpc";
import { atribuicaoAtual } from "@/lib/metaAttribution";
import { trackEvent } from "@/components/Analytics";
import { Bell } from "lucide-react";

/**
 * "Me avise deste programa" (15/12/2026): guarda o interesse da pessoa neste Programa,
 * com a caixa de autorização desmarcada e dupla confirmação por e-mail. Serve para
 * avisar de nova turma, novidade ou promoção só quem pediu aquele curso.
 */
export function AvisoDoPrograma({ programaId, titulo }: { programaId: number; titulo: string }) {
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [aceito, setAceito] = useState(false);
  const [erro, setErro] = useState("");
  const avisar = trpc.marketing.avisarCurso.useMutation();

  if (avisar.isSuccess) {
    return (
      <p className="text-sm text-muted-foreground" role="status">
        Pronto. Enviamos um link para o seu e-mail. Clique nele para confirmar e começar a receber os avisos de {titulo}.
      </p>
    );
  }

  if (!aberto) {
    return (
      <button
        type="button"
        onClick={() => { setAberto(true); trackEvent("aviso_curso_aberto", { programa_id: programaId }); }}
        className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
      >
        <Bell className="h-4 w-4" /> Me avise de novidades e promoções deste programa
      </button>
    );
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const limpo = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(limpo)) { setErro("Confira o e-mail digitado."); return; }
    if (!aceito) { setErro("Para receber os avisos, marque a caixa de autorização."); return; }
    setErro("");
    const a = atribuicaoAtual();
    avisar.mutate(
      {
        email: limpo,
        aceito: true,
        programaId,
        ...(nome.trim() ? { nome: nome.trim() } : {}),
        ...(a.utmSource ? { utmSource: a.utmSource.slice(0, 100) } : {}),
        ...(a.utmCampaign ? { utmCampaign: a.utmCampaign.slice(0, 150) } : {}),
      },
      {
        onSuccess: () => trackEvent("aviso_curso_pedido", { programa_id: programaId }),
        onError: (err) => setErro(err.message || "Não foi possível enviar agora. Tente de novo."),
      },
    );
  }

  return (
    <form onSubmit={enviar} className="space-y-3 rounded-xl border bg-card p-4 text-left" noValidate>
      <p className="text-sm font-medium">Quer ser avisado de {titulo}?</p>
      <p className="text-sm text-muted-foreground">Mandamos um e-mail quando houver novidade, nova turma ou promoção. Sem compromisso.</p>
      <div className="space-y-1.5">
        <Label htmlFor="avisoNome">Seu nome <span className="font-normal text-muted-foreground">(opcional)</span></Label>
        <Input id="avisoNome" value={nome} onChange={(e) => setNome(e.target.value)} maxLength={120} autoComplete="given-name" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="avisoEmail">Seu e-mail</Label>
        <Input id="avisoEmail" type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" />
      </div>
      <AutorizacaoEmail id="avisoNovidades" marcada={aceito} onChange={setAceito} />
      {erro && <p className="text-sm text-destructive" role="alert">{erro}</p>}
      <Button type="submit" className="w-full" disabled={avisar.isPending}>{avisar.isPending ? "Enviando..." : "Quero ser avisado"}</Button>
      <p className="text-xs text-muted-foreground">Você recebe um e-mail para confirmar. Sem a confirmação, nada é enviado.</p>
    </form>
  );
}
