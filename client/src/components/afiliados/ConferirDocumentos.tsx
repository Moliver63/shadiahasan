/** Conferência dos documentos pela equipe, dentro da ficha do afiliado. */
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { dataBR, Selo } from "@/components/afiliados/marca";
import { DIAS_GUARDA_APOS_DECISAO, ROTULO_ANALISE, ROTULO_SLOT } from "@shared/afiliadosDocumentos";

export function ConferirDocumentos({ afiliadoId }: { afiliadoId: number }) {
  const utils = trpc.useUtils();
  const q = trpc.afiliados.admin.documentos.useQuery({ afiliadoId }, {
    // Enquanto a IA lê, a tela se atualiza sozinha
    refetchInterval: (query) => {
      const s = query.state.data?.envio;
      return s && !s.decisao && (s.situacao === "analisando" || (s.situacao === "aguardando" && !s.analisadoEm)) ? 4000 : false;
    },
  });
  const opcoes = (ok: string) => ({
    onSuccess: () => { toast.success(ok); utils.afiliados.invalidate(); },
    onError: (e: { message: string }) => { toast.error(e.message); utils.afiliados.invalidate(); },
  });
  const decidir = trpc.afiliados.admin.decidirDocumentos.useMutation(opcoes("Decisão registrada."));
  const reanalisar = trpc.afiliados.admin.reanalisarDocumentos.useMutation(opcoes("Análise concluída."));
  const apagar = trpc.afiliados.admin.apagarDocumentos.useMutation(opcoes("Arquivos apagados."));
  const abrir = trpc.afiliados.admin.abrirDocumento.useMutation({ onError: (e) => toast.error(e.message) });
  const [aberto, setAberto] = useState<{ url: string; mime: string; rotulo: string } | null>(null);
  const [motivo, setMotivo] = useState("");
  // O arquivo aberto só existe nesta tela
  useEffect(() => () => { if (aberto) URL.revokeObjectURL(aberto.url); }, [aberto]);

  const ver = async (documentoId: number) => {
    const r = await abrir.mutateAsync({ documentoId }).catch(() => null);
    if (!r) return;
    const bytes = Uint8Array.from(atob(r.base64), (c) => c.charCodeAt(0));
    setAberto({ url: URL.createObjectURL(new Blob([bytes], { type: r.mime })), mime: r.mime, rotulo: ROTULO_SLOT[r.slot] });
    abrir.reset();
  };

  if (q.isLoading) return <p role="status" className="text-sm text-muted-foreground">Carregando documentos…</p>;
  if (q.error) return <p role="alert" className="text-sm text-destructive">{q.error.message}</p>;
  const envio = q.data?.envio;
  return (
    // data-clarity-mask: a gravação de sessões do Clarity não registra nada daqui
    <section data-clarity-mask="true" className="space-y-3 rounded-lg border p-3" aria-label="Documentos">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">Documentos</h3>
        {envio && <Selo status={envio.decisao ?? envio.situacao} rotulo={envio.apagadoEm ? "Arquivos apagados" : envio.decisao === "aceito" ? "Aceitos" : envio.decisao === "recusado" ? "Novo envio pedido" : ROTULO_ANALISE[envio.situacao]} />}
      </div>
      {!q.data?.iaLigada && <p className="rounded-md bg-amber-100 p-2 text-sm text-amber-900">Análise automática desligada: falta a variável GROQ_API_KEY_SH no servidor. A conferência é manual.</p>}
      {!envio ? <p className="text-sm text-muted-foreground">Nenhum documento enviado.</p> : (
        <>
          <p className="text-sm text-muted-foreground">
            {envio.tipoIdentidade.toUpperCase()} · enviado em {dataBR(envio.enviadoEm, true)}{envio.nascimento ? ` · nascimento informado: ${envio.nascimento.split("-").reverse().join("/")}` : ""}
            {envio.decididoEm ? ` · decidido em ${dataBR(envio.decididoEm, true)}` : ""}{envio.motivoDecisao ? ` · ${envio.motivoDecisao}` : ""}
          </p>
          {envio.pontos.length > 0 && <ul className="list-disc space-y-1 rounded-md bg-amber-50 p-3 pl-7 text-sm text-amber-950">{envio.pontos.map((p, i) => <li key={i}>{p}</li>)}</ul>}
          {envio.situacao === "sem_inconsistencias" && !envio.apagadoEm && <p className="rounded-md bg-emerald-50 p-3 text-sm text-emerald-900">A leitura bateu com o cadastro.</p>}
          {!envio.apagadoEm && <p className="text-xs text-muted-foreground">A IA só lê e compara o texto. Ela não confirma que o documento é verdadeiro nem compara rostos. Confira os arquivos antes de decidir.</p>}
          <div className="flex flex-wrap gap-2">
            {envio.arquivos.map((a) => <Button key={a.id} size="sm" variant="outline" disabled={abrir.isPending} onClick={() => ver(a.id)}>Ver {ROTULO_SLOT[a.slot].toLowerCase()}</Button>)}
          </div>
          {aberto && (
            <figure className="space-y-2 rounded-md border bg-muted/40 p-2">
              <figcaption className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>{aberto.rotulo}</span>
                <span className="flex gap-2">
                  <Button size="sm" variant="outline" asChild><a href={aberto.url} target="_blank" rel="noreferrer">Abrir em nova aba</a></Button>
                  <Button size="sm" variant="ghost" onClick={() => setAberto(null)}>Fechar</Button>
                </span>
              </figcaption>
              {aberto.mime === "application/pdf"
                ? <iframe title={aberto.rotulo} src={aberto.url} className="h-[60vh] w-full rounded bg-white" />
                : <img src={aberto.url} alt={aberto.rotulo} className="mx-auto max-h-[60vh] w-auto max-w-full rounded" />}
            </figure>
          )}
          {!envio.decisao && !envio.apagadoEm && (
            <div className="space-y-2 border-t pt-3">
              <div><Label htmlFor="motivo-doc">Para pedir novo envio, escreva o motivo (o afiliado vê este texto)</Label><Input id="motivo-doc" maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></div>
              <div className="flex flex-wrap gap-2">
                <Button disabled={decidir.isPending} onClick={() => decidir.mutate({ verificacaoId: envio.id, aceitar: true, motivo: null })}>Aceitar documentos</Button>
                <Button variant="outline" disabled={decidir.isPending || !motivo.trim()} onClick={() => decidir.mutate({ verificacaoId: envio.id, aceitar: false, motivo }, { onSuccess: () => setMotivo("") })}>Pedir novo envio</Button>
                {q.data?.iaLigada && <Button variant="ghost" disabled={reanalisar.isPending} onClick={() => reanalisar.mutate({ verificacaoId: envio.id })}>{reanalisar.isPending ? "Analisando…" : "Analisar de novo"}</Button>}
              </div>
            </div>
          )}
          {!envio.apagadoEm && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs text-muted-foreground">
              <span>Apagados automaticamente {DIAS_GUARDA_APOS_DECISAO} dias após a decisão.</span>
              <Button size="sm" variant="ghost" disabled={apagar.isPending} onClick={() => window.confirm("Apagar agora todos os arquivos deste afiliado? Não dá para desfazer.") && apagar.mutate({ afiliadoId }, { onSuccess: () => setAberto(null) })}>Apagar arquivos agora</Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
