import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { FilePlus2, Pencil, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";

/**
 * Área "Modelos" da caixa de e-mail: textos reutilizáveis (nome + assunto +
 * corpo). Ao compor, "Inserir modelo" preenche assunto e corpo e troca as
 * variáveis {{empresa}}, {{setor}} e {{cidade}} pelos valores pedidos na hora.
 */

type Edicao = { id?: number; nome: string; assunto: string; corpo: string };

const VARIAVEIS_SUGERIDAS = ["empresa", "setor", "cidade"];

export default function GerenciarModelos({ aberto, onFechar }: { aberto: boolean; onFechar: () => void }) {
  const utils = trpc.useUtils();
  const modelos = trpc.caixaEmail.listarModelos.useQuery(undefined, { enabled: aberto });
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const corpoRef = useRef<HTMLTextAreaElement>(null);

  const salvar = trpc.caixaEmail.salvarModelo.useMutation({
    onSuccess: async () => {
      toast.success("Modelo salvo");
      setEdicao(null);
      await utils.caixaEmail.listarModelos.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const excluir = trpc.caixaEmail.excluirModelo.useMutation({
    onSuccess: async () => {
      toast.success("Modelo excluído");
      await utils.caixaEmail.listarModelos.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const fechar = () => {
    setEdicao(null);
    onFechar();
  };

  /** Coloca {{variavel}} onde está o cursor do texto. */
  const inserirVariavel = (nome: string) => {
    if (!edicao) return;
    const marca = `{{${nome}}}`;
    const el = corpoRef.current;
    const ini = el?.selectionStart ?? edicao.corpo.length;
    const fim = el?.selectionEnd ?? edicao.corpo.length;
    setEdicao({ ...edicao, corpo: edicao.corpo.slice(0, ini) + marca + edicao.corpo.slice(fim) });
    setTimeout(() => {
      el?.focus();
      el?.setSelectionRange(ini + marca.length, ini + marca.length);
    }, 0);
  };

  const podeSalvar = !!edicao && !!edicao.nome.trim() && !!edicao.corpo.trim() && !salvar.isPending;

  return (
    <Dialog open={aberto} onOpenChange={(o) => !o && fechar()}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl [@supports(height:1dvh)]:max-h-[90dvh]">
        <div className="shrink-0 border-b px-4 pb-3 pt-4 sm:px-6 sm:pt-5">
          <DialogHeader className="pr-8">
            <DialogTitle>{edicao ? (edicao.id ? "Editar modelo" : "Novo modelo") : "Modelos de e-mail"}</DialogTitle>
            <DialogDescription>
              {edicao
                ? "Use {{empresa}}, {{setor}} e {{cidade}} no assunto ou no texto. Ao inserir o modelo, o painel pergunta os valores."
                : "Textos prontos para reutilizar ao escrever ou responder."}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3 sm:px-6">
          {edicao ? (
            <div className="space-y-4">
              <div className="space-y-1">
                <Label htmlFor="modelo-nome">Nome do modelo</Label>
                <Input
                  id="modelo-nome"
                  autoFocus
                  value={edicao.nome}
                  maxLength={120}
                  onChange={(e) => setEdicao({ ...edicao, nome: e.target.value })}
                  placeholder="Ex.: Primeiro contato com empresa"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="modelo-assunto">Assunto</Label>
                <Input
                  id="modelo-assunto"
                  value={edicao.assunto}
                  maxLength={300}
                  onChange={(e) => setEdicao({ ...edicao, assunto: e.target.value })}
                  placeholder="Ex.: Parceria com {{empresa}}"
                />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label htmlFor="modelo-corpo">Texto</Label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-muted-foreground">Inserir variável:</span>
                    {VARIAVEIS_SUGERIDAS.map((v) => (
                      <Button key={v} type="button" size="sm" variant="outline" className="h-7 px-2 text-xs" onClick={() => inserirVariavel(v)}>
                        {`{{${v}}}`}
                      </Button>
                    ))}
                  </div>
                </div>
                <Textarea
                  id="modelo-corpo"
                  ref={corpoRef}
                  value={edicao.corpo}
                  maxLength={20000}
                  onChange={(e) => setEdicao({ ...edicao, corpo: e.target.value })}
                  placeholder="Escreva o texto do modelo"
                  className="min-h-[200px] resize-none text-[15px]"
                />
              </div>
            </div>
          ) : modelos.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : (modelos.data ?? []).length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <FilePlus2 className="h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm font-medium">Nenhum modelo ainda</p>
              <p className="text-xs text-muted-foreground">Crie o primeiro para não escrever o mesmo e-mail duas vezes.</p>
            </div>
          ) : (
            <ul className="divide-y rounded-lg border">
              {(modelos.data ?? []).map((m) => (
                <li key={m.id} className="flex items-start gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{m.nome}</p>
                    {m.assunto && <p className="truncate text-xs text-muted-foreground">{m.assunto}</p>}
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">{m.corpo}</p>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      aria-label={`Editar ${m.nome}`}
                      onClick={() => setEdicao({ id: m.id, nome: m.nome, assunto: m.assunto, corpo: m.corpo })}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      aria-label={`Excluir ${m.nome}`}
                      disabled={excluir.isPending}
                      onClick={() => {
                        if (!window.confirm(`Excluir o modelo "${m.nome}"? Não dá para desfazer.`)) return;
                        excluir.mutate({ id: m.id });
                      }}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="shrink-0 border-t bg-background px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {edicao ? (
              <>
                <Button type="button" variant="ghost" onClick={() => setEdicao(null)}>
                  Voltar
                </Button>
                <Button
                  type="button"
                  onClick={() =>
                    salvar.mutate({ id: edicao.id, nome: edicao.nome, assunto: edicao.assunto, corpo: edicao.corpo })
                  }
                  disabled={!podeSalvar}
                >
                  {salvar.isPending ? "Salvando..." : "Salvar modelo"}
                </Button>
              </>
            ) : (
              <>
                <Button type="button" variant="ghost" onClick={fechar}>
                  Fechar
                </Button>
                <Button type="button" onClick={() => setEdicao({ nome: "", assunto: "", corpo: "" })}>
                  <FilePlus2 className="mr-1.5 h-4 w-4" /> Novo modelo
                </Button>
              </>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
