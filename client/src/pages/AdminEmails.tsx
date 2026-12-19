import DashboardLayout from "@/components/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { trpc } from "@/lib/trpc";
import GerenciarCaixas from "@/components/GerenciarCaixas";
import ComporEmailDialog, { type DadosCompor } from "@/components/caixa/ComporEmailDialog";
import GerenciarModelos from "@/components/caixa/GerenciarModelos";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  FileText,
  Forward,
  Inbox,
  Mail,
  MailOpen,
  Paperclip,
  PenLine,
  RefreshCw,
  Reply,
  Search,
  Send,
  Settings2,
  Trash2,
  Undo2,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";

type Pasta = "entrada" | "arquivadas" | "enviados" | "rascunhos" | "lixeira";

const PASTAS: Array<{ id: Pasta; rotulo: string; icone: typeof Inbox }> = [
  { id: "entrada", rotulo: "Entrada", icone: Inbox },
  { id: "arquivadas", rotulo: "Arquivadas", icone: Archive },
  { id: "enviados", rotulo: "Enviados", icone: Send },
  { id: "rascunhos", rotulo: "Rascunhos", icone: PenLine },
  { id: "lixeira", rotulo: "Lixeira", icone: Trash2 },
];

/** "Maria Souza <maria@x.com>" → { nome: "Maria Souza", email: "maria@x.com" } */
function separarRemetente(remetente: string) {
  const m = remetente.match(/^\s*"?([^"<]*)"?\s*<([^>]+)>\s*$/);
  if (m) return { nome: m[1].trim() || m[2], email: m[2].trim() };
  return { nome: remetente.trim(), email: remetente.trim() };
}

function iniciais(nome: string) {
  const partes = nome.replace(/@.*/, "").split(/[\s._-]+/).filter(Boolean);
  return ((partes[0]?.[0] || "?") + (partes[1]?.[0] || "")).toUpperCase();
}

function dataCurta(valor: string | Date) {
  const d = new Date(valor);
  const hoje = new Date();
  const mesmoDia = d.toDateString() === hoje.toDateString();
  if (mesmoDia) return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const mesmoAno = d.getFullYear() === hoje.getFullYear();
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", ...(mesmoAno ? {} : { year: "numeric" }) });
}

function dataLonga(valor: string | Date) {
  return new Date(valor).toLocaleString("pt-BR", {
    weekday: "short",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function tamanho(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Corpo HTML do e-mail num iframe isolado: sem scripts (sandbox sem
 * allow-scripts), links abrem em nova aba e o estilo do e-mail não vaza para o
 * painel. allow-same-origin só serve para medir a altura do conteúdo.
 */
function CorpoHtml({ html }: { html: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [altura, setAltura] = useState(240);
  const doc = useMemo(
    () =>
      `<!doctype html><html><head><meta charset="utf-8"><base target="_blank">` +
      `<meta http-equiv="Content-Security-Policy" content="script-src 'none'; object-src 'none'; frame-src 'none'">` +
      `<style>body{margin:0;padding:4px 2px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:15px;line-height:1.6;color:#24303A;word-wrap:break-word}img{max-width:100%;height:auto}table{max-width:100%}blockquote{margin:8px 0;padding-left:12px;border-left:2px solid #E3DDD3;color:#5B6770}</style>` +
      `</head><body>${html}</body></html>`,
    [html],
  );

  const medir = () => {
    const b = ref.current?.contentDocument?.body;
    if (b) setAltura(Math.min(Math.max(b.scrollHeight + 16, 120), 20000));
  };

  return (
    <iframe
      ref={ref}
      title="Conteúdo do e-mail"
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={doc}
      onLoad={() => {
        medir();
        // Imagens carregam depois do onload do documento.
        setTimeout(medir, 400);
        setTimeout(medir, 1500);
      }}
      className="w-full rounded-md border-0 bg-white"
      style={{ height: altura }}
    />
  );
}

function CorpoTexto({ texto }: { texto: string }) {
  return <div className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground">{texto}</div>;
}

export default function AdminEmails() {
  const utils = trpc.useUtils();
  const [pasta, setPasta] = useState<Pasta>("entrada");
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [busca, setBusca] = useState("");
  /** Diálogo de composição aberto (novo, responder ou encaminhar). */
  const [compor, setCompor] = useState<DadosCompor | null>(null);
  const [modelosAberto, setModelosAberto] = useState(false);
  /** null = todas as caixas */
  const [caixaId, setCaixaId] = useState<number | null>(null);
  const [gerenciarAberto, setGerenciarAberto] = useState(false);

  const status = trpc.caixaEmail.status.useQuery();
  const caixas = trpc.caixaEmail.caixas.useQuery();
  const naoLidas = trpc.caixaEmail.contarNaoLidas.useQuery(undefined, { refetchInterval: 60_000 });
  const pastaDeRecebidos = pasta === "enviados" || pasta === "rascunhos" ? "entrada" : pasta;
  const recebidos = trpc.caixaEmail.listar.useQuery(
    { pasta: pastaDeRecebidos, caixaId },
    { enabled: pasta !== "enviados" && pasta !== "rascunhos", refetchInterval: pasta === "entrada" ? 60_000 : false },
  );
  const enviados = trpc.caixaEmail.listarEnviados.useQuery({ caixaId }, { enabled: pasta === "enviados" });
  const rascunhos = trpc.caixaEmail.listarRascunhos.useQuery({ caixaId });
  const enviadosHoje = trpc.caixaEmail.enviadosHoje.useQuery(undefined, { refetchInterval: 60_000 });
  const listaCaixas = caixas.data ?? [];
  const caixaAtual = listaCaixas.find((c) => c.id === caixaId) ?? null;
  const caixaPadrao = listaCaixas.find((c) => c.padrao) ?? listaCaixas[0] ?? null;
  const nomeCaixa = (id: number | null | undefined) => listaCaixas.find((c) => c.id === id)?.nome ?? "";
  const enderecoCaixa = (id: number | null | undefined) =>
    (listaCaixas.find((c) => c.id === id) ?? caixaPadrao)?.enderecoCompleto ?? "contato@shadiahasan.com";
  const mensagem = trpc.caixaEmail.obter.useQuery(
    { id: selecionado ?? 0 },
    { enabled: pasta !== "enviados" && pasta !== "rascunhos" && selecionado !== null },
  );

  const atualizar = async () => {
    await Promise.all([
      utils.caixaEmail.listar.invalidate(),
      utils.caixaEmail.contarNaoLidas.invalidate(),
      utils.caixaEmail.listarEnviados.invalidate(),
      utils.caixaEmail.obter.invalidate(),
      utils.caixaEmail.enviadosHoje.invalidate(),
      utils.caixaEmail.listarRascunhos.invalidate(),
    ]);
  };

  // Abrir marca como lida no servidor: atualiza lista e contador.
  useEffect(() => {
    if (mensagem.data) {
      void utils.caixaEmail.listar.invalidate();
      void utils.caixaEmail.contarNaoLidas.invalidate();
    }
  }, [mensagem.data?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setSelecionado(null);
    setBusca("");
  }, [pasta, caixaId]);

  const sincronizar = trpc.caixaEmail.sincronizar.useMutation({
    onSuccess: async (r) => {
      await atualizar();
      toast.success(r.novas ? `${r.novas} ${r.novas === 1 ? "mensagem nova" : "mensagens novas"}` : "Nenhuma mensagem nova");
    },
    onError: (e) => toast.error(e.message),
  });
  const marcarLida = trpc.caixaEmail.marcarLida.useMutation({ onSuccess: atualizar, onError: (e) => toast.error(e.message) });
  const arquivar = trpc.caixaEmail.arquivar.useMutation({ onSuccess: atualizar, onError: (e) => toast.error(e.message) });
  const excluir = trpc.caixaEmail.excluir.useMutation({ onSuccess: atualizar, onError: (e) => toast.error(e.message) });
  const excluirDeVez = trpc.caixaEmail.excluirDeVez.useMutation({ onSuccess: atualizar, onError: (e) => toast.error(e.message) });
  const moverParaCaixa = trpc.caixaEmail.moverParaCaixa.useMutation({
    onSuccess: async () => {
      toast.success("Mensagem movida");
      await atualizar();
    },
    onError: (e) => toast.error(e.message),
  });
  const linkAnexo = trpc.caixaEmail.linkAnexo.useMutation({
    onSuccess: (r) => window.open(r.url, "_blank", "noopener"),
    onError: (e) => toast.error(e.message),
  });
  const excluirRascunho = trpc.caixaEmail.excluirRascunho.useMutation({
    onSuccess: async () => {
      toast.success("Rascunho excluído");
      await atualizar();
    },
    onError: (e) => toast.error(e.message),
  });

  const termo = busca.trim().toLowerCase();
  const listaRecebidos = useMemo(
    () =>
      (recebidos.data ?? []).filter(
        (m) => !termo || `${m.remetente} ${m.assunto ?? ""} ${m.previa ?? ""}`.toLowerCase().includes(termo),
      ),
    [recebidos.data, termo],
  );
  const listaEnviados = useMemo(
    () =>
      (enviados.data ?? []).filter(
        (m) => !termo || `${m.destinatario} ${m.assunto ?? ""} ${m.corpo}`.toLowerCase().includes(termo),
      ),
    [enviados.data, termo],
  );
  const listaRascunhos = useMemo(
    () =>
      (rascunhos.data ?? []).filter(
        (r) => !termo || `${r.para} ${r.assunto} ${r.corpo}`.toLowerCase().includes(termo),
      ),
    [rascunhos.data, termo],
  );
  const enviadoSelecionado = pasta === "enviados" ? (enviados.data ?? []).find((m) => m.id === selecionado) : undefined;

  const carregandoLista =
    pasta === "enviados" ? enviados.isLoading : pasta === "rascunhos" ? rascunhos.isLoading : recebidos.isLoading;
  const vazio =
    pasta === "enviados"
      ? listaEnviados.length === 0
      : pasta === "rascunhos"
        ? listaRascunhos.length === 0
        : listaRecebidos.length === 0;
  const m = mensagem.data;

  // ─── Lista ─────────────────────────────────────────────────────────────────
  const lista = (
    <div className="flex h-full flex-col">
      <div className="border-b p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, assunto ou texto"
            className="pl-9"
            aria-label="Buscar mensagens"
          />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {carregandoLista ? (
          <div className="space-y-px p-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="space-y-2 rounded-md p-3">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-3 w-4/5" />
              </div>
            ))}
          </div>
        ) : vazio ? (
          <div className="flex h-full flex-col items-center justify-center gap-2 px-6 py-16 text-center">
            <MailOpen className="h-8 w-8 text-muted-foreground/60" />
            <p className="text-sm font-medium">{termo ? "Nada encontrado" : "Nada por aqui"}</p>
            <p className="text-xs text-muted-foreground">
              {termo
                ? "Tente outra palavra."
                : pasta === "entrada"
                  ? "Mensagens enviadas para o e-mail de contato aparecem aqui."
                  : pasta === "enviados"
                    ? "Respostas e e-mails escritos aqui ficam guardados nesta pasta."
                    : pasta === "rascunhos"
                      ? "Textos salvos para continuar depois aparecem aqui."
                      : "Pasta vazia."}
            </p>
          </div>
        ) : pasta === "rascunhos" ? (
          <ul className="divide-y">
            {listaRascunhos.map((r) => (
              <li key={r.id} className="flex items-stretch hover:bg-muted/60">
                <button
                  type="button"
                  onClick={() =>
                    setCompor({
                      modo: r.tipo === "responder" ? "responder" : "novo",
                      rascunhoId: r.id,
                      caixaId: r.caixaId,
                      mensagemOrigemId: r.mensagemOrigemId,
                      para: r.para,
                      assunto: r.assunto,
                      corpo: r.corpo,
                    })
                  }
                  className="min-w-0 flex-1 px-4 py-3 text-left focus-visible:bg-muted/60 focus-visible:outline-none"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-medium">
                      {r.tipo === "responder" ? "Resposta para" : "Para"}: {r.para || "(sem destinatário)"}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{dataCurta(r.atualizadoEm)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-sm">
                    {caixaId === null && listaCaixas.length > 1 && r.caixaId && (
                      <span className="mr-1.5 inline-block rounded bg-muted px-1.5 py-px align-[1px] text-[11px] font-medium text-muted-foreground">
                        {nomeCaixa(r.caixaId)}
                      </span>
                    )}
                    {r.assunto || "(sem assunto)"}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{r.corpo.replace(/\s+/g, " ")}</p>
                </button>
                <button
                  type="button"
                  aria-label="Excluir rascunho"
                  title="Excluir rascunho"
                  disabled={excluirRascunho.isPending}
                  onClick={() => {
                    if (!window.confirm("Excluir este rascunho? Não dá para desfazer.")) return;
                    excluirRascunho.mutate({ id: r.id });
                  }}
                  className="shrink-0 px-3 text-muted-foreground transition-colors hover:text-destructive focus-visible:text-destructive focus-visible:outline-none disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : pasta === "enviados" ? (
          <ul className="divide-y">
            {listaEnviados.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  onClick={() => setSelecionado(e.id)}
                  className={cn(
                    "w-full px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none",
                    selecionado === e.id && "bg-muted",
                  )}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="truncate text-sm font-medium">Para: {e.destinatario}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">{dataCurta(e.criadoEm)}</span>
                  </div>
                  <p className="mt-0.5 truncate text-sm">
                    {caixaId === null && listaCaixas.length > 1 && e.caixaId && (
                      <span className="mr-1.5 inline-block rounded bg-muted px-1.5 py-px align-[1px] text-[11px] font-medium text-muted-foreground">
                        {nomeCaixa(e.caixaId)}
                      </span>
                    )}
                    {e.assunto || "(sem assunto)"}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{e.corpo}</p>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <ul className="divide-y">
            {listaRecebidos.map((r) => {
              const { nome } = separarRemetente(r.remetente);
              return (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => setSelecionado(r.id)}
                    className={cn(
                      "relative w-full px-4 py-3 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none",
                      selecionado === r.id && "bg-muted",
                    )}
                  >
                    {!r.lida && <span className="absolute left-1.5 top-[1.15rem] h-2 w-2 rounded-full bg-primary" aria-label="Não lida" />}
                    <div className="flex items-baseline justify-between gap-3">
                      <span className={cn("truncate text-sm", r.lida ? "text-foreground/80" : "font-semibold")}>{nome}</span>
                      <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                        {r.temAnexo && <Paperclip className="h-3 w-3" aria-label="Com anexo" />}
                        {r.respondida && <Reply className="h-3 w-3" aria-label="Respondida" />}
                        {dataCurta(r.recebidoEm)}
                      </span>
                    </div>
                    <p className={cn("mt-0.5 truncate text-sm", !r.lida && "font-medium")}>
                      {caixaId === null && listaCaixas.length > 1 && r.caixaId && (
                        <span className="mr-1.5 inline-block rounded bg-muted px-1.5 py-px align-[1px] text-[11px] font-medium text-muted-foreground">
                          {nomeCaixa(r.caixaId)}
                        </span>
                      )}
                      {r.assunto || "(sem assunto)"}
                    </p>
                    <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{r.previa}</p>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );

  // ─── Leitura ───────────────────────────────────────────────────────────────
  const voltar = (
    <Button variant="ghost" size="sm" className="-ml-2 md:hidden" onClick={() => setSelecionado(null)}>
      <ArrowLeft className="mr-1 h-4 w-4" /> Voltar
    </Button>
  );

  const leituraVazia = (
    <div className="hidden h-full flex-col items-center justify-center gap-2 text-center md:flex">
      <Mail className="h-10 w-10 text-muted-foreground/40" />
      <p className="text-sm text-muted-foreground">
        {pasta === "rascunhos" ? "Clique em um rascunho para continuar escrevendo" : "Selecione uma mensagem para ler"}
      </p>
    </div>
  );

  let leitura: React.ReactNode = leituraVazia;

  if (pasta === "enviados" && enviadoSelecionado) {
    leitura = (
      <div className="space-y-5 p-5 md:p-8">
        {voltar}
        <div>
          <h2 className="font-serif text-2xl leading-snug">{enviadoSelecionado.assunto || "(sem assunto)"}</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            De <span className="text-foreground">{enviadoSelecionado.remetente || enderecoCaixa(enviadoSelecionado.caixaId)}</span> para{" "}
            <span className="text-foreground">{enviadoSelecionado.destinatario}</span> · {dataLonga(enviadoSelecionado.criadoEm)}
          </p>
        </div>
        <div className="rounded-lg border bg-card p-5">
          <CorpoTexto texto={enviadoSelecionado.corpo} />
        </div>
      </div>
    );
  } else if (pasta !== "enviados" && pasta !== "rascunhos" && selecionado !== null) {
    if (mensagem.isLoading || !m) {
      leitura = (
        <div className="space-y-4 p-5 md:p-8">
          {voltar}
          <Skeleton className="h-7 w-3/5" />
          <Skeleton className="h-4 w-2/5" />
          <Skeleton className="h-48 w-full" />
        </div>
      );
    } else {
      const { nome, email } = separarRemetente(m.remetente);
      const naLixeira = m.excluida;
      leitura = (
        <div className="space-y-5 p-5 md:p-8">
          {voltar}
          <h2 className="font-serif text-2xl leading-snug">{m.assunto || "(sem assunto)"}</h2>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
              {iniciais(nome)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold">{nome}</p>
              <p className="truncate text-xs text-muted-foreground">
                {email !== nome ? `${email} · ` : ""}
                {dataLonga(m.recebidoEm)}
              </p>
              <p className="truncate text-xs text-muted-foreground">Para {m.destinatario || enderecoCaixa(m.caixaId)}</p>
            </div>
            {listaCaixas.length > 1 && !m.excluida && (
              <Select
                value={String(m.caixaId ?? caixaPadrao?.id ?? "")}
                onValueChange={(v) => moverParaCaixa.mutate({ id: m.id, caixaId: Number(v) })}
              >
                <SelectTrigger className="h-8 w-auto shrink-0 gap-1.5 text-xs" aria-label="Caixa da mensagem">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent align="end">
                  {listaCaixas.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>
                      {c.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {!naLixeira && (
              <>
                <Button
                  size="sm"
                  onClick={() =>
                    setCompor({
                      modo: "responder",
                      caixaId: m.caixaId,
                      mensagemOrigemId: m.id,
                      para: email,
                      assunto: /^re:/i.test(m.assunto || "") ? (m.assunto as string) : `Re: ${m.assunto || "sua mensagem"}`,
                      corpo: "",
                    })
                  }
                >
                  <Reply className="mr-1.5 h-4 w-4" /> Responder
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    setCompor({
                      modo: "encaminhar",
                      caixaId: m.caixaId,
                      mensagemOrigemId: m.id,
                      para: "",
                      assunto: m.assunto || "",
                      corpo: "",
                    })
                  }
                >
                  <Forward className="mr-1.5 h-4 w-4" /> Encaminhar
                </Button>
                <Button size="sm" variant="outline" onClick={() => arquivar.mutate({ id: m.id, arquivada: !m.arquivada })}>
                  {m.arquivada ? <ArchiveRestore className="mr-1.5 h-4 w-4" /> : <Archive className="mr-1.5 h-4 w-4" />}
                  {m.arquivada ? "Voltar para entrada" : "Arquivar"}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    marcarLida.mutate({ id: m.id, lida: false });
                    setSelecionado(null);
                  }}
                >
                  <Mail className="mr-1.5 h-4 w-4" /> Não lida
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    excluir.mutate({ id: m.id, excluida: true });
                    setSelecionado(null);
                  }}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" /> Excluir
                </Button>
              </>
            )}
            {naLixeira && (
              <>
                <Button size="sm" variant="outline" onClick={() => excluir.mutate({ id: m.id, excluida: false })}>
                  <Undo2 className="mr-1.5 h-4 w-4" /> Restaurar
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive"
                  onClick={() => {
                    if (!window.confirm("Apagar esta mensagem de vez? Não dá para desfazer.")) return;
                    excluirDeVez.mutate({ id: m.id });
                    setSelecionado(null);
                  }}
                >
                  <Trash2 className="mr-1.5 h-4 w-4" /> Apagar de vez
                </Button>
              </>
            )}
          </div>

          {m.anexos.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {m.anexos.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => linkAnexo.mutate({ id: m.id, anexoId: a.id })}
                  disabled={linkAnexo.isPending}
                  className="inline-flex max-w-full items-center gap-2 rounded-md border bg-card px-3 py-2 text-left text-sm transition-colors hover:bg-muted disabled:opacity-60"
                  title="Baixar anexo"
                >
                  <Paperclip className="h-4 w-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{a.filename}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">{tamanho(a.size)}</span>
                </button>
              ))}
            </div>
          )}

          <div className="rounded-lg border bg-white p-4 md:p-5">
            {m.corpoHtml ? (
              <CorpoHtml html={m.corpoHtml} />
            ) : m.corpoTexto ? (
              <CorpoTexto texto={m.corpoTexto} />
            ) : (
              <p className="text-sm text-muted-foreground">Mensagem sem texto.</p>
            )}
          </div>

          {m.respostas.length > 0 && (
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Suas respostas</p>
              {m.respostas.map((r) => (
                <div key={r.id} className="rounded-lg border border-primary/20 bg-primary/5 p-4">
                  <p className="mb-2 text-xs text-muted-foreground">
                    Para {r.destinatario} · {dataLonga(r.criadoEm)}
                  </p>
                  <CorpoTexto texto={r.corpo} />
                </div>
              ))}
            </div>
          )}

        </div>
      );
    }
  }

  const contador = caixaId === null ? (naoLidas.data?.total ?? 0) : (naoLidas.data?.porCaixa[caixaId] ?? 0);

  return (
    <DashboardLayout>
      {/* contain: as faixas com rolagem horizontal não alargam a página no celular */}
      <div className="w-full space-y-5 [contain:inline-size]">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">E-mails</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <p className="text-muted-foreground">
                {caixaAtual
                  ? caixaAtual.enderecoCompleto
                  : listaCaixas.length > 1
                    ? `Todas as caixas · ${listaCaixas.length} endereços`
                    : enderecoCaixa(null)}
              </p>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-0.5 text-xs font-medium"
                title="E-mails enviados hoje por esta caixa (novos e respostas). Encaminhamentos não entram."
                aria-live="polite"
              >
                <Send className="h-3 w-3 text-muted-foreground" />
                Enviados hoje: {enviadosHoje.data ? enviadosHoje.data.total : "–"}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => setModelosAberto(true)} title="Textos prontos para reutilizar">
              <FileText className="mr-2 h-4 w-4" /> Modelos
            </Button>
            <Button
              variant="outline"
              onClick={() => sincronizar.mutate()}
              disabled={sincronizar.isPending || status.data?.resendConfigurado === false}
              title="Busca no Resend mensagens que ainda não apareceram aqui"
            >
              <RefreshCw className={cn("mr-2 h-4 w-4", sincronizar.isPending && "animate-spin")} />
              {sincronizar.isPending ? "Buscando..." : "Buscar novas"}
            </Button>
            <Button
              onClick={() =>
                setCompor({
                  modo: "novo",
                  caixaId: caixaAtual?.id ?? caixaPadrao?.id ?? null,
                  para: "",
                  assunto: "",
                  corpo: "",
                })
              }
              disabled={status.data?.resendConfigurado === false}
            >
              <PenLine className="mr-2 h-4 w-4" /> Escrever
            </Button>
          </div>
        </div>

        {status.data && !status.data.resendConfigurado && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            A chave do Resend (<code>RESEND_API_KEY</code>) não está configurada no servidor. Sem ela a caixa não recebe nem envia.
          </div>
        )}

        <div className="flex items-center gap-2">
          <div className="flex w-0 min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1" aria-label="Caixas">
            {[{ id: null as number | null, nome: "Todas", n: naoLidas.data?.total ?? 0 }, ...listaCaixas.map((c) => ({ id: c.id as number | null, nome: c.nome, n: naoLidas.data?.porCaixa[c.id] ?? 0 }))].map((c) => (
              <button
                key={c.id ?? "todas"}
                type="button"
                onClick={() => setCaixaId(c.id)}
                aria-pressed={caixaId === c.id}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors",
                  caixaId === c.id
                    ? "border-primary bg-primary text-primary-foreground"
                    : "bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                )}
              >
                {c.nome}
                {c.n > 0 && (
                  <span
                    className={cn(
                      "rounded-full px-1.5 text-[11px] font-semibold leading-[18px]",
                      caixaId === c.id ? "bg-primary-foreground/20" : "bg-primary/10 text-primary",
                    )}
                  >
                    {c.n}
                  </span>
                )}
              </button>
            ))}
          </div>
          <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setGerenciarAberto(true)}>
            <Settings2 className="mr-1.5 h-4 w-4" /> Caixas
          </Button>
        </div>

        <div className="flex gap-1 overflow-x-auto border-b" role="tablist" aria-label="Pastas">
          {PASTAS.map(({ id, rotulo, icone: Icone }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={pasta === id}
              onClick={() => setPasta(id)}
              className={cn(
                "-mb-px inline-flex shrink-0 items-center gap-2 border-b-2 px-3 py-2.5 text-sm transition-colors",
                pasta === id
                  ? "border-primary font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <Icone className="h-4 w-4" />
              {rotulo}
              {id === "rascunhos" && (rascunhos.data?.length ?? 0) > 0 && (
                <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold leading-none text-muted-foreground">
                  {rascunhos.data?.length}
                </span>
              )}
              {id === "entrada" && contador > 0 && (
                <span className="rounded-full bg-primary px-1.5 py-0.5 text-[11px] font-semibold leading-none text-primary-foreground">
                  {contador}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="overflow-hidden rounded-xl border bg-card md:grid md:h-[calc(100vh-15rem)] md:min-h-[520px] md:grid-cols-[minmax(300px,380px)_1fr]">
          <div className={cn("h-[calc(100vh-17rem)] min-h-[420px] md:h-auto md:border-r", selecionado !== null && "hidden md:block")}>
            {lista}
          </div>
          <div className={cn("min-h-0 overflow-y-auto bg-background/40", selecionado === null && "hidden md:block")}>{leitura}</div>
        </div>
      </div>

      {compor && <ComporEmailDialog dados={compor} caixas={listaCaixas} onFechar={() => setCompor(null)} />}
      <GerenciarModelos aberto={modelosAberto} onFechar={() => setModelosAberto(false)} />
      <GerenciarCaixas aberto={gerenciarAberto} onFechar={() => setGerenciarAberto(false)} />
    </DashboardLayout>
  );
}
