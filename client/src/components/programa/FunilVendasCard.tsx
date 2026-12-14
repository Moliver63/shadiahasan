/**
 * FunilVendasCard — /admin/comercial
 * Pedidos da aula de R$ 19,90 e do curso completo por curso (criados, pagos e forma),
 * e as respostas da pergunta de desistência da /cursos, com opção de apagar um teste.
 * Dados: desistencia.relatorio (server/relatorioVendas.ts).
 */
import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Loader2, RefreshCw, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { formatarReais } from "@shared/comercial";

type Linha = { curso: string; criados: number; pagos: number; aguardando: number; cancelados: number; receitaCents: number; pagosPorForma: Record<string, number> };

const PERIODOS = [
  { valor: "1", rotulo: "Últimas 24 horas" },
  { valor: "7", rotulo: "Últimos 7 dias" },
  { valor: "30", rotulo: "Últimos 30 dias" },
  { valor: "0", rotulo: "Desde o início" },
];

function dataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

function TabelaPedidos({ titulo, linhas, vazio }: { titulo: string; linhas: Linha[]; vazio: string }) {
  const tot = linhas.reduce((s, l) => ({ criados: s.criados + l.criados, pagos: s.pagos + l.pagos, receita: s.receita + l.receitaCents }), { criados: 0, pagos: 0, receita: 0 });
  return (
    <section className="space-y-2">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold">{titulo}</h3>
        <p className="text-xs text-muted-foreground tabular-nums">{tot.criados} criado(s) · {tot.pagos} pago(s) · {formatarReais(tot.receita)}</p>
      </div>
      {linhas.length === 0 ? (
        <p className="text-sm text-muted-foreground rounded-md border border-dashed px-3 py-4">{vazio}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2 pr-4 font-medium">Curso</th>
                <th className="py-2 pr-4 font-medium text-right">Criados</th>
                <th className="py-2 pr-4 font-medium text-right">Pagos</th>
                <th className="py-2 pr-4 font-medium">Forma dos pagos</th>
                <th className="py-2 pr-4 font-medium text-right">Aguardando</th>
                <th className="py-2 font-medium text-right">Receita</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {linhas.map((l) => (
                <tr key={l.curso}>
                  <td className="py-2.5 pr-4 font-medium">{l.curso}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{l.criados}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{l.pagos}</td>
                  <td className="py-2.5 pr-4 text-muted-foreground">{Object.entries(l.pagosPorForma).map(([f, n]) => `${n} ${f}`).join(", ") || "—"}</td>
                  <td className="py-2.5 pr-4 text-right tabular-nums">{l.aguardando}</td>
                  <td className="py-2.5 text-right tabular-nums">{formatarReais(l.receitaCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function FunilVendasCard() {
  const [dias, setDias] = useState("7");
  const [apagar, setApagar] = useState<{ id: number; rotulo: string; curso: string; em: string } | null>(null);
  const { data, isLoading, isFetching, refetch } = trpc.desistencia.relatorio.useQuery({ dias: Number(dias) });
  const apagarM = trpc.desistencia.apagar.useMutation({
    onSuccess: (r) => { toast[r.apagada ? "success" : "info"](r.apagada ? "Resposta apagada." : "Essa resposta já não existia."); setApagar(null); refetch(); },
    onError: (e) => toast.error(e.message),
  });
  const des = data?.desistencias;
  const maior = Math.max(1, ...(des?.porMotivo ?? []).map((m) => m.total));

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div>
          <CardTitle className="text-base">Pedidos e desistências por curso</CardTitle>
          <p className="text-sm text-muted-foreground mt-1">Pedido criado = cobrança emitida no Asaas. Pago = pagamento confirmado. Um resumo do dia anterior vai por e-mail às 8h.</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Select value={dias} onValueChange={setDias}>
            <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
            <SelectContent>{PERIODOS.map((p) => <SelectItem key={p.valor} value={p.valor}>{p.rotulo}</SelectItem>)}</SelectContent>
          </Select>
          <Button variant="outline" size="icon" aria-label="Atualizar" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-8">
        {isLoading || !data ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Carregando…</div>
        ) : (
          <>
            <TabelaPedidos titulo="Aula de R$ 19,90" linhas={data.aula} vazio="Nenhum pedido da aula neste período." />
            <TabelaPedidos titulo="Curso completo" linhas={data.cursoCompleto} vazio="Nenhum pedido do curso completo neste período." />

            <section className="space-y-3">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="text-sm font-semibold">Por que desistiram do pagamento da aula</h3>
                <p className="text-xs text-muted-foreground tabular-nums">Pergunta mostrada {des!.mostradas} vez(es) · {des!.respostas} resposta(s)</p>
              </div>
              {des!.mostradas === 0 && des!.respostas === 0 ? (
                <p className="text-sm text-muted-foreground rounded-md border border-dashed px-3 py-4">Ninguém fechou o pagamento sem concluir neste período.</p>
              ) : (
                <div className="grid gap-6 md:grid-cols-2">
                  <ul className="space-y-2">
                    {des!.porMotivo.map((m) => (
                      <li key={m.motivo} className="text-sm">
                        <div className="flex justify-between gap-3"><span>{m.rotulo}</span><span className="tabular-nums text-muted-foreground">{m.total}</span></div>
                        <div className="mt-1 h-1.5 rounded-full bg-muted">
                          <div className="h-1.5 rounded-full bg-primary" style={{ width: `${(m.total / maior) * 100}%` }} />
                        </div>
                      </li>
                    ))}
                  </ul>
                  <table className="w-full text-sm self-start">
                    <thead className="text-left text-muted-foreground">
                      <tr><th className="pb-2 pr-4 font-medium">Curso</th><th className="pb-2 pr-4 font-medium text-right">Mostrada</th><th className="pb-2 font-medium text-right">Respostas</th></tr>
                    </thead>
                    <tbody className="divide-y">
                      {des!.porCurso.map((c) => (
                        <tr key={c.curso}><td className="py-2 pr-4">{c.curso}</td><td className="py-2 pr-4 text-right tabular-nums">{c.mostradas}</td><td className="py-2 text-right tabular-nums">{c.respostas}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {des!.recentes.length > 0 && (
                <details className="rounded-md border">
                  <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Respostas uma a uma ({des!.recentes.length}) · apagar teste</summary>
                  <ul className="divide-y">
                    {des!.recentes.map((r) => (
                      <li key={r.id} className="flex items-start justify-between gap-3 px-3 py-2 text-sm">
                        <div className="min-w-0">
                          <p><span className="font-medium">{r.rotulo}</span><span className="text-muted-foreground"> · {r.curso} · {dataHora(r.em)}</span></p>
                          {r.texto && <p className="text-muted-foreground break-words">“{r.texto}”</p>}
                        </div>
                        <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setApagar(r)}><Trash2 className="h-4 w-4 mr-1" />Apagar</Button>
                      </li>
                    ))}
                  </ul>
                </details>
              )}
              <p className="text-xs text-muted-foreground">Anônimo: sem nome, e-mail, CPF ou IP. A pergunta aparece uma vez por navegador e só para quem não está logado. Poucas respostas são pista, não estatística.</p>
            </section>
          </>
        )}
      </CardContent>

      <Dialog open={!!apagar} onOpenChange={(v) => !v && setApagar(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Apagar esta resposta?</DialogTitle>
            <DialogDescription>{apagar ? `${apagar.rotulo} · ${apagar.curso} · ${dataHora(apagar.em)}. ` : ""}Use para tirar um teste seu da contagem. Não dá para desfazer.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setApagar(null)}>Cancelar</Button>
            <Button variant="destructive" disabled={apagarM.isPending} onClick={() => apagar && apagarM.mutate({ id: apagar.id })}>Apagar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
