/** Aba "Campanha" de /admin/afiliados: configuração, orçamento, escolhas, ranking e vagas da equipe. */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../../server/routers";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { dataBR } from "@/components/afiliados/marca";
import { formatarReais, reaisParaCentavos } from "@shared/comercial";
import { CONFIG_CAMPANHA_PADRAO, ROTULO_PREMIO, ROTULO_STATUS_ESCOLHA, type ConfigCampanha, type StatusEscolha } from "@shared/campanhaAfiliados";

type Visao = inferRouterOutputs<AppRouter>["afiliados"]["admin"]["campanha"];

const ESTADO: Record<Visao["estado"], string> = { desligada: "Desligada", em_andamento: "Em andamento", encerrada: "Encerrada" };

function Tabela({ colunas, children, vazia }: { colunas: string[]; children?: React.ReactNode; vazia?: string | false }) {
  if (vazia) return <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">{vazia}</p>;
  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead><tr className="border-b text-muted-foreground">{colunas.map((c) => <th key={c} scope="col" className="px-3 py-2 font-medium">{c}</th>)}</tr></thead>
        <tbody className="[&_td]:px-3 [&_td]:py-2 [&_tr]:border-b [&_tr:last-child]:border-0">{children}</tbody>
      </table>
    </div>
  );
}

export function AdminCampanha() {
  const q = trpc.afiliados.admin.campanha.useQuery();
  const utils = trpc.useUtils();
  const aviso = (ok: string) => ({
    onSuccess: () => { toast.success(ok); utils.afiliados.invalidate(); },
    onError: (e: { message: string }) => { toast.error(e.message); utils.afiliados.invalidate(); },
  });
  const salvar = trpc.afiliados.admin.salvarCampanha.useMutation(aviso("Campanha salva."));
  const status = trpc.afiliados.admin.statusPremio.useMutation(aviso("Situação atualizada."));

  const [f, setF] = useState<ConfigCampanha>(CONFIG_CAMPANHA_PADRAO);
  const [passagem, setPassagem] = useState("13.000,00");
  const [iphone, setIphone] = useState("");
  const [regulamento, setRegulamento] = useState(false);
  const [reiniciar, setReiniciar] = useState(false);
  const [nota, setNota] = useState<Record<number, string>>({});
  useEffect(() => {
    if (!q.data) return;
    const c = q.data.config;
    setF(c);
    setPassagem((c.custoPassagemCents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }));
    setIphone(c.custoIphoneCents ? (c.custoIphoneCents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "");
  }, [q.data]);

  if (q.isLoading) return <p role="status" className="py-8 text-center text-muted-foreground">Carregando…</p>;
  if (q.error || !q.data) return <div role="alert" className="py-8 text-center"><p className="mb-3 text-destructive">{q.error?.message}</p><Button variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button></div>;
  const d = q.data;
  const ligando = f.ativa && !d.config.ativa;
  const num = (rotulo: string, k: "metaIphone" | "metaDubai" | "vagasEquipe" | "prazoEntregaDias") => (
    <div className="space-y-1.5"><Label htmlFor={`c-${k}`}>{rotulo}</Label><Input id={`c-${k}`} type="number" value={f[k]} onChange={(e) => setF({ ...f, [k]: Number(e.target.value) })} /></div>
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Cartao rotulo="Situação" valor={ESTADO[d.estado]} nota={d.config.inicio ? `${dataBR(d.config.inicio)} a ${dataBR(d.config.fim)}` : "Sem período definido"} />
        <Cartao rotulo="Vendas válidas" valor={String(d.totais.vendasValidas)} nota={`${d.totais.afiliadosComVenda} afiliados com venda`} />
        <Cartao rotulo={`Na meta (${d.config.metaIphone} / ${d.config.metaDubai})`} valor={`${d.totais.naMetaDeIphone} / ${d.totais.naMetaDeDubai}`} nota="Já passaram da meta do iPhone / de Dubai" />
        <Cartao rotulo="Orçamento comprometido" valor={formatarReais(d.orcamento.comprometidoCents)} nota={`Pior caso: ${formatarReais(d.orcamento.piorCasoCents)}`} />
      </div>
      {!d.orcamento.custoIphoneInformado && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">O custo de referência do iPhone não foi informado, então iPhone entra no orçamento como R$ 0,00. Informe abaixo.</p>}
      {d.totais.semAtivoComVenda > 0 && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">{d.totais.semAtivoComVenda} afiliado(s) com venda estão suspensos ou bloqueados e ficam fora do ranking e do resgate.</p>}

      <form className="max-w-2xl space-y-4 rounded-lg border p-4" onSubmit={(e) => {
        e.preventDefault();
        const p = reaisParaCentavos(passagem);
        const i = iphone.trim() ? reaisParaCentavos(iphone) : 0;
        if (p === null || i === null) return void toast.error("Valor de referência inválido.");
        salvar.mutate({
          ativa: f.ativa, metaIphone: f.metaIphone, metaDubai: f.metaDubai, vagasEquipe: f.vagasEquipe, modeloIphone: f.modeloIphone,
          custoPassagemCents: p, custoIphoneCents: i, prazoEntregaDias: f.prazoEntregaDias, reiniciarPeriodo: reiniciar, confirmoRegulamento: regulamento,
        });
      }}>
        <h3 className="font-semibold">Configuração da campanha</h3>
        <label className="flex items-center gap-3 font-medium"><input type="checkbox" className="h-5 w-5" checked={f.ativa} onChange={(e) => setF({ ...f, ativa: e.target.checked })} />Campanha ligada</label>
        {ligando && (
          <label className="flex items-start gap-3 rounded-lg bg-amber-100 p-3 text-sm text-amber-900">
            <input type="checkbox" className="mt-0.5 h-5 w-5" checked={regulamento} onChange={(e) => setRegulamento(e.target.checked)} />
            <span>Confirmo que o regulamento foi revisado por advogado (inclusive prêmios por meta de vendas, vagas na equipe e tributos), que o orçamento foi aprovado e que o modelo do iPhone está certo. Ao ligar, os 12 meses começam agora.</span>
          </label>
        )}
        <div className="space-y-1.5"><Label htmlFor="c-modelo">Modelo exato do iPhone (vai no regulamento)</Label><Input id="c-modelo" maxLength={120} value={f.modeloIphone} onChange={(e) => setF({ ...f, modeloIphone: e.target.value })} placeholder="Modelo, armazenamento e cor" /></div>
        <div className="grid gap-4 sm:grid-cols-2">
          {num("Meta do iPhone (vendas)", "metaIphone")}
          {num("Meta de Dubai (vendas)", "metaDubai")}
          {num("Vagas na equipe", "vagasEquipe")}
          {num("Prazo de entrega (dias após o encerramento)", "prazoEntregaDias")}
          <div className="space-y-1.5"><Label htmlFor="c-pass">Custo de referência da passagem (R$)</Label><Input id="c-pass" inputMode="decimal" value={passagem} onChange={(e) => setPassagem(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="c-iph">Custo de referência do iPhone (R$)</Label><Input id="c-iph" inputMode="decimal" value={iphone} onChange={(e) => setIphone(e.target.value)} /></div>
        </div>
        <label className="flex items-start gap-3 text-sm"><input type="checkbox" className="mt-0.5 h-5 w-5" checked={reiniciar} onChange={(e) => setReiniciar(e.target.checked)} /><span>Reiniciar o período (12 meses contam de agora)<br /><span className="text-muted-foreground">Só funciona enquanto ninguém tiver escolhido prêmio.</span></span></label>
        <p className="text-sm text-muted-foreground">Prêmio em Pix no lugar da passagem não existe no sistema. Só entra depois de validação jurídica e valor definido. Os custos aqui são só referência interna e não aparecem para o afiliado.</p>
        <Button type="submit" disabled={salvar.isPending || !!(ligando && !regulamento)}>Salvar campanha</Button>
      </form>

      <section className="space-y-2">
        <h3 className="font-semibold">Prêmios escolhidos</h3>
        <Tabela colunas={["Afiliado", "Prêmio", "Vendas (na escolha / agora)", "Situação", "Ação"]} vazia={d.escolhas.length === 0 && "Ninguém escolheu prêmio ainda."}>
          {d.escolhas.map((e) => (
            <tr key={e.id}>
              <td><strong>{e.nome}</strong><br /><span className="text-muted-foreground">{e.codigo} · {e.whatsapp}</span></td>
              <td>{ROTULO_PREMIO[e.tipo]}<br /><span className="text-muted-foreground">{dataBR(e.escolhidoEm)}</span></td>
              <td>{e.vendasNaEscolha} / {e.vendasAgora}{!e.metaMantida && e.status !== "cancelado" && e.status !== "entregue" && <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-900">meta caiu</span>}</td>
              <td>{ROTULO_STATUS_ESCOLHA[e.status]}{e.nota && <><br /><span className="text-muted-foreground">{e.nota}</span></>}</td>
              <td>
                {e.proximos.length === 0 ? <span className="text-muted-foreground">Final</span> : (
                  <div className="flex flex-col gap-1.5">
                    <Input aria-label="Nota" placeholder="Nota (opcional)" maxLength={300} value={nota[e.id] ?? ""} onChange={(ev) => setNota({ ...nota, [e.id]: ev.target.value })} />
                    <div className="flex flex-wrap gap-1.5">
                      {e.proximos.map((p: StatusEscolha) => (
                        <Button key={p} size="sm" variant={p === "cancelado" ? "outline" : "default"} disabled={status.isPending}
                          onClick={() => { if (p === "cancelado" && !window.confirm("Cancelar este prêmio? Não dá para desfazer.")) return; status.mutate({ id: e.id, para: p, nota: (nota[e.id] ?? "").trim() || null }); }}>
                          {p === "cancelado" ? "Cancelar" : ROTULO_STATUS_ESCOLHA[p]}
                        </Button>
                      ))}
                    </div>
                  </div>
                )}
              </td>
            </tr>
          ))}
        </Tabela>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold">Ranking nacional (20 primeiros)</h3>
        <Tabela colunas={["Posição", "Afiliado", "Vendas válidas", "Chegou ao total em", "Documentos"]} vazia={d.ranking.length === 0 && "Sem vendas válidas ainda."}>
          {d.ranking.map((r) => (
            <tr key={r.afiliadoId}>
              <td>{r.posicao}º</td><td>{r.nome} <span className="text-muted-foreground">({r.codigo})</span></td><td>{r.vendas}</td>
              <td>{dataBR(r.chegouEm, true)}</td><td>{r.docsAceitos ? "Aceitos" : "Sem aceite"}</td>
            </tr>
          ))}
        </Tabela>
      </section>

      <section className="space-y-2">
        <h3 className="font-semibold">Candidatos às {d.config.vagasEquipe} vagas na equipe (hoje)</h3>
        <p className="text-sm text-muted-foreground">Os primeiros elegíveis do ranking: cadastro ativo, documentos aceitos e ao menos 1 venda válida. A seleção final é da equipe da Shadia.</p>
        <Tabela colunas={["Posição", "Afiliado", "Vendas válidas"]} vazia={d.equipe.length === 0 && "Ninguém elegível ainda."}>
          {d.equipe.map((r) => <tr key={r.afiliadoId}><td>{r.posicao}º</td><td>{r.nome}</td><td>{r.vendas}</td></tr>)}
        </Tabela>
      </section>
    </div>
  );
}

function Cartao({ rotulo, valor, nota }: { rotulo: string; valor: string; nota?: string }) {
  return (
    <div className="rounded-lg border p-4">
      <p className="text-sm text-muted-foreground">{rotulo}</p>
      <p className="mt-1 text-2xl font-bold">{valor}</p>
      {nota && <p className="mt-1 text-xs text-muted-foreground">{nota}</p>}
    </div>
  );
}
