import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { aplicarVariaveis, juntarCorpo, rotuloDaVariavel, variaveisDoModelo } from "@/lib/modelosEmail";
import { trpc } from "@/lib/trpc";
import { Save, Send } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

/**
 * Diálogo de composição da caixa (/admin/emails): Novo e-mail, Responder e
 * Encaminhar.
 *
 * Layout em coluna com no máximo 90% da altura da tela: topo fixo (De/Para/
 * Assunto), meio com rolagem (o texto do e-mail) e RODAPÉ FIXO com os botões,
 * sempre visível no computador e no celular.
 *
 * Extras: Ctrl+Enter (Cmd+Enter no Mac) envia; "Salvar rascunho" e salvamento
 * automático a cada 30 s; "Inserir modelo" com variáveis ({{empresa}}...).
 * O envio em si continua nas mesmas procedures de sempre (enviarNovo, responder,
 * encaminhar): este arquivo só cuida da tela.
 */

export type ModoCompor = "novo" | "responder" | "encaminhar";

export type DadosCompor = {
  modo: ModoCompor;
  /** Rascunho que está sendo continuado. */
  rascunhoId?: number | null;
  caixaId?: number | null;
  /** Mensagem recebida (responder e encaminhar). */
  mensagemOrigemId?: number | null;
  para: string;
  assunto: string;
  corpo: string;
};

type CaixaOpcao = { id: number; nome: string; enderecoCompleto: string; padrao: boolean };

const AUTOSSALVAR_MS = 30_000;
const EMAIL_OK = /^\S+@\S+\.\S+$/;

const instantaneo = (f: { para: string; assunto: string; corpo: string; caixaId: number }) =>
  JSON.stringify([f.para, f.assunto, f.corpo, f.caixaId]);

const ehMac = () => typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent || "");

export default function ComporEmailDialog({
  dados,
  caixas,
  onFechar,
}: {
  dados: DadosCompor;
  caixas: CaixaOpcao[];
  onFechar: () => void;
}) {
  const { modo } = dados;
  const utils = trpc.useUtils();
  const padrao = caixas.find((c) => c.padrao) ?? caixas[0] ?? null;
  const caixaDaMensagem = caixas.find((c) => c.id === dados.caixaId) ?? padrao;

  const [form, setForm] = useState({
    para: dados.para,
    assunto: dados.assunto,
    corpo: dados.corpo,
    caixaId: dados.caixaId ?? padrao?.id ?? 0,
  });
  const [rascunhoId, setRascunhoId] = useState<number | null>(dados.rascunhoId ?? null);
  const [salvoEm, setSalvoEm] = useState<Date | null>(null);
  const [confirmarSaida, setConfirmarSaida] = useState(false);
  const baseRef = useRef(instantaneo(form));
  const salvandoRef = useRef(false);
  const corpoRef = useRef<HTMLTextAreaElement>(null);

  // Modelos
  const modelos = trpc.caixaEmail.listarModelos.useQuery(undefined, { enabled: modo !== "encaminhar" });
  const [modeloPendente, setModeloPendente] = useState<NonNullable<typeof modelos.data>[number] | null>(null);
  const [valoresModelo, setValoresModelo] = useState<Record<string, string>>({});

  const salvar = trpc.caixaEmail.salvarRascunho.useMutation();
  const apagarRascunho = trpc.caixaEmail.excluirRascunho.useMutation();

  const invalidarTudo = () =>
    Promise.all([
      utils.caixaEmail.listar.invalidate(),
      utils.caixaEmail.contarNaoLidas.invalidate(),
      utils.caixaEmail.listarEnviados.invalidate(),
      utils.caixaEmail.obter.invalidate(),
      utils.caixaEmail.enviadosHoje.invalidate(),
      utils.caixaEmail.listarRascunhos.invalidate(),
    ]);

  /** Envio feito: some o rascunho (se havia), atualiza as listas e fecha. */
  const concluir = async (mensagem: string) => {
    toast.success(mensagem);
    if (rascunhoId) {
      try {
        await apagarRascunho.mutateAsync({ id: rascunhoId });
      } catch {
        /* rascunho que sobrar pode ser apagado na pasta Rascunhos */
      }
    }
    await invalidarTudo();
    onFechar();
  };

  const enviarNovo = trpc.caixaEmail.enviarNovo.useMutation({
    onSuccess: () => concluir("E-mail enviado"),
    onError: (e) => toast.error(e.message),
  });
  const responder = trpc.caixaEmail.responder.useMutation({
    onSuccess: () => concluir("Resposta enviada"),
    onError: (e) => toast.error(e.message),
  });
  const encaminhar = trpc.caixaEmail.encaminhar.useMutation({
    onSuccess: () => concluir("Mensagem encaminhada"),
    onError: (e) => toast.error(e.message),
  });
  const enviando = enviarNovo.isPending || responder.isPending || encaminhar.isPending;

  const emailOk = EMAIL_OK.test(form.para);
  const temConteudo = modo === "responder" ? !!form.corpo.trim() : !!(form.para.trim() || form.assunto.trim() || form.corpo.trim());
  const podeEnviar =
    !enviando &&
    (modo === "novo"
      ? emailOk && !!form.assunto.trim() && !!form.corpo.trim()
      : modo === "responder"
        ? !!form.corpo.trim() && !!dados.mensagemOrigemId
        : emailOk && !!dados.mensagemOrigemId);
  /** Há texto que ainda não foi nem enviado nem guardado como rascunho. */
  const sujo = modo !== "encaminhar" && temConteudo && instantaneo(form) !== baseRef.current;

  const enviar = () => {
    if (!podeEnviar || confirmarSaida) return;
    if (modo === "novo") {
      enviarNovo.mutate({ para: form.para, assunto: form.assunto, corpo: form.corpo, caixaId: form.caixaId || undefined });
    } else if (modo === "responder") {
      responder.mutate({ id: dados.mensagemOrigemId!, corpo: form.corpo });
    } else {
      encaminhar.mutate({ id: dados.mensagemOrigemId!, para: form.para });
    }
  };

  const gravarRascunho = async (silencioso: boolean): Promise<boolean> => {
    if (modo === "encaminhar" || !temConteudo || salvandoRef.current) return false;
    salvandoRef.current = true;
    const foto = instantaneo(form);
    try {
      const r = await salvar.mutateAsync({
        id: rascunhoId ?? undefined,
        tipo: modo,
        caixaId: form.caixaId || null,
        mensagemOrigemId: modo === "responder" ? (dados.mensagemOrigemId ?? null) : null,
        para: form.para,
        assunto: form.assunto,
        corpo: form.corpo,
      });
      setRascunhoId(r.id);
      baseRef.current = foto;
      setSalvoEm(new Date());
      void utils.caixaEmail.listarRascunhos.invalidate();
      if (!silencioso) toast.success("Rascunho salvo");
      return true;
    } catch (e) {
      if (!silencioso) toast.error(e instanceof Error ? e.message : "Não foi possível salvar o rascunho.");
      return false;
    } finally {
      salvandoRef.current = false;
    }
  };

  // Salvamento automático: a cada 30 s, só se mudou algo desde o último.
  const ultimo = useRef({ sujo, gravarRascunho });
  ultimo.current = { sujo, gravarRascunho };
  useEffect(() => {
    if (modo === "encaminhar") return;
    const t = setInterval(() => {
      if (ultimo.current.sujo) void ultimo.current.gravarRascunho(true);
    }, AUTOSSALVAR_MS);
    return () => clearInterval(t);
  }, [modo]);

  const tentarFechar = () => {
    if (enviando) return;
    if (sujo) setConfirmarSaida(true);
    else onFechar();
  };

  // Modelos
  const inserirModelo = (m: { assunto: string; corpo: string }, valores: Record<string, string>) => {
    const assunto = aplicarVariaveis(m.assunto, valores);
    const corpo = aplicarVariaveis(m.corpo, valores);
    setForm((f) => ({
      ...f,
      assunto: modo === "novo" && assunto ? assunto : f.assunto,
      corpo: juntarCorpo(f.corpo, corpo),
    }));
    setModeloPendente(null);
    setTimeout(() => corpoRef.current?.focus(), 0);
  };
  const escolherModelo = (id: string) => {
    const m = (modelos.data ?? []).find((x) => String(x.id) === id);
    if (!m) return;
    const vars = variaveisDoModelo(m);
    if (vars.length === 0) {
      inserirModelo(m, {});
      return;
    }
    setModeloPendente(m);
    setValoresModelo(Object.fromEntries(vars.map((v) => [v, ""])));
  };

  const mac = ehMac();
  const atalho = mac ? "⌘+Enter" : "Ctrl+Enter";
  const titulo = modo === "novo" ? "Novo e-mail" : modo === "responder" ? "Responder" : "Encaminhar mensagem";
  const rotuloEnviar = modo === "novo" ? "Enviar" : modo === "responder" ? "Enviar resposta" : "Encaminhar";
  const rotuloEnviando = modo === "encaminhar" ? "Encaminhando..." : "Enviando...";
  const variaveisPendentes = modeloPendente ? variaveisDoModelo(modeloPendente) : [];

  return (
    <>
      <Dialog
        open
        onOpenChange={(aberto) => {
          if (!aberto) tentarFechar();
        }}
      >
        <DialogContent
          onKeyDown={(e) => {
            // Ctrl+Enter / Cmd+Enter envia, com o foco em qualquer campo do diálogo.
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              e.stopPropagation();
              enviar();
            }
          }}
          className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl [@supports(height:1dvh)]:max-h-[90dvh]"
        >
          {/* Topo fixo */}
          <div className="shrink-0 space-y-3 border-b px-4 pb-3 pt-4 sm:px-6 sm:pt-5">
            <DialogHeader className="pr-8">
              <DialogTitle>{titulo}</DialogTitle>
              <DialogDescription className="sr-only sm:not-sr-only">
                {modo === "encaminhar"
                  ? "A mensagem original vai inteira, com os anexos."
                  : modo === "responder"
                    ? `Sai de ${caixaDaMensagem?.enderecoCompleto ?? "contato"} com a assinatura e a mensagem original citada.`
                    : "Sai com a assinatura da marca. As respostas voltam para a caixa escolhida."}
              </DialogDescription>
            </DialogHeader>

            {modo === "novo" && caixas.length > 1 && (
              <div className="space-y-1">
                <Label>De</Label>
                <Select value={String(form.caixaId || padrao?.id || "")} onValueChange={(v) => setForm({ ...form, caixaId: Number(v) })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {caixas.map((c) => (
                      <SelectItem key={c.id} value={String(c.id)}>
                        {c.nome} · {c.enderecoCompleto}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            {modo === "responder" ? (
              <div className="space-y-0.5 text-sm">
                <p className="truncate">
                  <span className="text-muted-foreground">Para </span>
                  {form.para}
                </p>
                <p className="truncate">
                  <span className="text-muted-foreground">Assunto </span>
                  {form.assunto}
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-1">
                  <Label htmlFor="compor-para">Para</Label>
                  <Input
                    id="compor-para"
                    type="email"
                    autoFocus
                    value={form.para}
                    onChange={(e) => setForm({ ...form, para: e.target.value })}
                    placeholder="nome@exemplo.com"
                  />
                </div>
                {modo === "novo" ? (
                  <div className="space-y-1">
                    <Label htmlFor="compor-assunto">Assunto</Label>
                    <Input id="compor-assunto" value={form.assunto} onChange={(e) => setForm({ ...form, assunto: e.target.value })} />
                  </div>
                ) : (
                  <p className="truncate text-sm">
                    <span className="text-muted-foreground">Mensagem </span>
                    {dados.assunto || "(sem assunto)"}
                  </p>
                )}
              </>
            )}
          </div>

          {/* Meio, com rolagem */}
          {modo !== "encaminhar" && (
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-3 sm:px-6">
              <Select value="" onValueChange={escolherModelo} disabled={!modelos.data?.length}>
                <SelectTrigger className="h-8 w-full text-xs sm:w-60" aria-label="Inserir modelo">
                  <SelectValue placeholder={modelos.data?.length === 0 ? "Nenhum modelo salvo" : "Inserir modelo"} />
                </SelectTrigger>
                <SelectContent>
                  {(modelos.data ?? []).map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>
                      {m.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {modeloPendente && (
                <div className="space-y-3 rounded-lg border bg-muted/40 p-3">
                  <p className="text-sm font-medium">Preencha para usar “{modeloPendente.nome}”</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {variaveisPendentes.map((v) => (
                      <div key={v} className="space-y-1">
                        <Label htmlFor={`var-${v}`} className="text-xs">
                          {rotuloDaVariavel(v)}
                        </Label>
                        <Input
                          id={`var-${v}`}
                          value={valoresModelo[v] ?? ""}
                          onChange={(e) => setValoresModelo({ ...valoresModelo, [v]: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
                              e.preventDefault();
                              inserirModelo(modeloPendente, valoresModelo);
                            }
                          }}
                        />
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" size="sm" variant="ghost" onClick={() => setModeloPendente(null)}>
                      Cancelar
                    </Button>
                    <Button type="button" size="sm" onClick={() => inserirModelo(modeloPendente, valoresModelo)}>
                      Inserir
                    </Button>
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <Label htmlFor="compor-corpo" className="sr-only">
                  Mensagem
                </Label>
                <Textarea
                  id="compor-corpo"
                  ref={corpoRef}
                  autoFocus={modo === "responder"}
                  value={form.corpo}
                  onChange={(e) => setForm({ ...form, corpo: e.target.value })}
                  placeholder={modo === "responder" ? "Escreva sua resposta" : "Escreva a mensagem"}
                  className="min-h-[200px] resize-none text-[15px]"
                />
              </div>
            </div>
          )}

          {/* Rodapé fixo: os botões nunca saem da tela */}
          <div className="shrink-0 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
            <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
              <span className="mr-auto hidden text-xs text-muted-foreground sm:inline" aria-live="polite">
                {salvoEm
                  ? `Rascunho salvo às ${salvoEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`
                  : `${atalho} envia`}
              </span>
              {modo !== "encaminhar" && (
                <Button
                  type="button"
                  variant="outline"
                  className="px-2.5 sm:px-4"
                  onClick={() => void gravarRascunho(false)}
                  disabled={!temConteudo || salvar.isPending || enviando}
                >
                  <Save className="mr-1.5 hidden h-4 w-4 sm:inline" />
                  {salvar.isPending ? "Salvando..." : "Salvar rascunho"}
                </Button>
              )}
              <Button type="button" variant="ghost" className="px-2.5 sm:px-4" onClick={tentarFechar} disabled={enviando}>
                Cancelar
              </Button>
              <Button type="button" className="px-3 sm:px-4" onClick={enviar} disabled={!podeEnviar} title={`${rotuloEnviar} (${atalho})`}>
                <Send className="mr-1.5 hidden h-4 w-4 sm:inline" />
                {enviando ? rotuloEnviando : rotuloEnviar}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmarSaida} onOpenChange={setConfirmarSaida}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Salvar como rascunho?</AlertDialogTitle>
            <AlertDialogDescription>Você escreveu algo que ainda não foi enviado.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <Button
              variant="outline"
              onClick={() => {
                setConfirmarSaida(false);
                onFechar();
              }}
            >
              Descartar
            </Button>
            <AlertDialogAction
              onClick={async () => {
                if (await gravarRascunho(false)) onFechar();
              }}
            >
              Salvar rascunho
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
