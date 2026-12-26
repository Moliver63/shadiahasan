/**
 * AdminAfiliados — /admin/afiliados
 * Cadastros, saques (o Pix é feito fora do sistema e registrado aqui), materiais,
 * regras, relatórios e auditoria. Regras em server/afiliados/.
 */
import { useEffect, useState } from "react";
import DashboardLayout from "@/components/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import { trpc } from "@/lib/trpc";
import { ConferirDocumentos } from "@/components/afiliados/ConferirDocumentos";
import { AdminCampanha } from "@/components/afiliados/AdminCampanha";
import { ROTULO_ANALISE, type SituacaoAnalise } from "@shared/afiliadosDocumentos";
import { dataBR, Selo } from "@/components/afiliados/marca";
import { formatarReais, reaisParaCentavos } from "@shared/comercial";
import { ROTULO_PIX, type SituacaoPix } from "@shared/afiliadosPagamento";
import { CONFIG_PADRAO, diferencasDeRegras, ROTULO_COMISSAO, ROTULO_MATERIAL, type ConfigAfiliados, type StatusComissao, type TipoMaterial } from "@shared/afiliados";

type Saidas = inferRouterOutputs<AppRouter>["afiliados"]["admin"];
type Afiliado = Saidas["afiliados"][number];
type Saque = Saidas["saques"][number];

const CAMPO = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

function useAviso() {
  const utils = trpc.useUtils();
  return (ok: string) => ({
    onSuccess: () => { toast.success(ok); utils.afiliados.invalidate(); },
    onError: (e: { message: string }) => { toast.error(e.message); utils.afiliados.invalidate(); },
  });
}

function Estado({ q, children }: { q: { isLoading: boolean; error: { message: string } | null; refetch: () => unknown }; children: React.ReactNode }) {
  if (q.isLoading) return <p role="status" className="py-8 text-center text-muted-foreground">Carregando…</p>;
  if (q.error) return <div role="alert" className="py-8 text-center"><p className="mb-3 text-destructive">{q.error.message}</p><Button variant="outline" onClick={() => q.refetch()}>Tentar de novo</Button></div>;
  return <>{children}</>;
}

function Tabela({ colunas, children, vazia }: { colunas: string[]; children: React.ReactNode; vazia?: string | false }) {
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

export default function AdminAfiliados() {
  return (
    <DashboardLayout>
      <div className="space-y-5 p-1">
        <div>
          <h1 className="text-2xl font-semibold">Programa de afiliados</h1>
          <p className="text-sm text-muted-foreground">O sistema não transfere dinheiro. Faça o Pix no banco e registre o comprovante aqui.</p>
        </div>
        <Tabs defaultValue="visao">
          <TabsList className="h-auto flex-wrap justify-start">
            {[["visao", "Visão geral"], ["afiliados", "Afiliados"], ["saques", "Saques"], ["campanha", "Campanha"], ["materiais", "Materiais"], ["comissao", "Comissão"], ["regras", "Regras"], ["relatorios", "Relatórios"], ["auditoria", "Auditoria"]].map(([v, r]) => <TabsTrigger key={v} value={v}>{r}</TabsTrigger>)}
          </TabsList>
          <TabsContent value="visao" className="mt-4"><Visao /></TabsContent>
          <TabsContent value="afiliados" className="mt-4"><Afiliados /></TabsContent>
          <TabsContent value="saques" className="mt-4"><Saques /></TabsContent>
          <TabsContent value="campanha" className="mt-4"><AdminCampanha /></TabsContent>
          <TabsContent value="materiais" className="mt-4"><Materiais /></TabsContent>
          <TabsContent value="comissao" className="mt-4"><Comissao /></TabsContent>
          <TabsContent value="regras" className="mt-4"><Regras /></TabsContent>
          <TabsContent value="relatorios" className="mt-4"><Relatorios /></TabsContent>
          <TabsContent value="auditoria" className="mt-4"><Auditoria /></TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}

function Visao() {
  const q = trpc.afiliados.admin.visaoGeral.useQuery();
  const aviso = useAviso();
  const estorno = trpc.afiliados.admin.informarEstorno.useMutation(aviso("Estorno registrado."));
  const [valor, setValor] = useState<Record<string, string>>({});
  const d = q.data;
  return (
    <Estado q={q}>
      {d && (
        <div className="space-y-5">
          {!d.segredoConfigurado && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">Falta a variável AFILIADOS_SEGREDO no servidor. Sem ela o programa não pode ser ligado.</p>}
          {!d.iaConfigurada && <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">Falta a variável GROQ_API_KEY_SH no servidor. Os documentos são recebidos e a conferência é manual.</p>}
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[["Receita por afiliados", formatarReais(d.receitaCents)], ["Vendas válidas", d.vendas], ["Comissões pendentes", formatarReais(d.pendentesCents)], ["Liberadas a pagar", formatarReais(d.saldoCents)], ["Já pagas", formatarReais(d.pagasCents)], ["Afiliados ativos", d.ativos], ["Aguardando aprovação", d.aguardando], ["Saques em aberto", d.saquesAbertos], ["Documentos para conferir", d.documentosAbertos]].map(([r, v]) => (
              <Card key={String(r)}><CardContent className="p-4"><p className="text-sm text-muted-foreground">{r}</p><p className="text-2xl font-semibold">{v}</p></CardContent></Card>
            ))}
          </div>
          <Card>
            <CardHeader><CardTitle className="text-base">Cursos mais vendidos por afiliados</CardTitle></CardHeader>
            <CardContent>
              <Tabela colunas={["Curso", "Vendas", "Receita"]} vazia={!d.cursos.length && "Nenhuma venda ainda."}>
                {d.cursos.map((c) => <tr key={c.titulo}><td>{c.titulo}</td><td>{c.vendas}</td><td>{formatarReais(c.receitaCents)}</td></tr>)}
              </Tabela>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle className="text-base">Alertas para conferir</CardTitle></CardHeader>
            <CardContent>
              {!d.alertas.length ? <p className="text-sm text-muted-foreground">Nada suspeito no momento.</p> : (
                <ul className="space-y-3 text-sm">
                  {d.alertas.map((a, i) => (
                    <li key={i} className="rounded-lg border p-3">
                      <p><strong>{a.codigo}</strong> · {a.texto}{a.paymentId ? ` · ${a.paymentId}` : ""}</p>
                      {a.tipo === "estorno_incerto" && a.paymentId && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          <Input className="w-48" inputMode="decimal" placeholder="Total estornado (R$)" aria-label="Total estornado em reais" value={valor[a.paymentId] ?? ""} onChange={(e) => setValor({ ...valor, [a.paymentId!]: e.target.value })} />
                          <Button size="sm" disabled={estorno.isPending} onClick={() => {
                            const c = reaisParaCentavos(valor[a.paymentId!] ?? "");
                            if (c === null) return toast.error("Informe um valor válido.");
                            estorno.mutate({ paymentId: a.paymentId!, estornadoCents: c });
                          }}>Registrar estorno</Button>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </Estado>
  );
}

function Afiliados() {
  const q = trpc.afiliados.admin.afiliados.useQuery();
  const aviso = useAviso();
  const mudar = trpc.afiliados.admin.mudarStatus.useMutation(aviso("Situação atualizada."));
  const percentual = trpc.afiliados.admin.percentual.useMutation(aviso("Comissão atualizada."));
  const [aberto, setAberto] = useState<Afiliado | null>(null);
  const [motivo, setMotivo] = useState("");
  const [pct, setPct] = useState("");
  const vendas = trpc.afiliados.admin.vendas.useQuery({ afiliadoId: aberto?.id ?? 0 }, { enabled: !!aberto });
  const lista = q.data ?? [];
  const atual = aberto ? lista.find((a) => a.id === aberto.id) ?? aberto : null;
  const alterar = (status: "ativo" | "suspenso" | "bloqueado") => atual && mudar.mutate({ afiliadoId: atual.id, status, motivo: motivo || null });
  return (
    <Estado q={q}>
      <p className="mb-3 text-sm text-muted-foreground">Ordenados pela receita gerada (ranking interno).</p>
      <Tabela colunas={["#", "Afiliado", "Situação", "Cliques (30 dias)", "Vendas", "Receita", "Saldo", ""]} vazia={!lista.length && "Nenhum cadastro ainda."}>
        {lista.map((a, i) => (
          <tr key={a.id}>
            <td>{i + 1}</td>
            <td><strong>{a.nome}</strong><br /><span className="text-muted-foreground">{a.codigo} · {a.email}</span></td>
            <td><Selo status={a.status} /><br /><ResumoPagamento a={a} />{a.documentos && <><br /><span className="text-xs text-muted-foreground">Documentos: {a.documentos === "aceito" ? "aceitos" : a.documentos === "recusado" ? "novo envio pedido" : (ROTULO_ANALISE[a.documentos as SituacaoAnalise] ?? a.documentos).toLowerCase()}</span></>}</td><td>{a.cliques30d}</td><td>{a.vendas}</td><td>{formatarReais(a.receitaCents)}</td><td>{formatarReais(a.saldoCents)}</td>
            <td><Button size="sm" variant="outline" onClick={() => { setAberto(a); setMotivo(""); setPct(a.percentualProprio?.toString() ?? ""); }}>Abrir</Button></td>
          </tr>
        ))}
      </Tabela>
      <Dialog open={!!aberto} onOpenChange={(o) => !o && setAberto(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          {atual && (
            <>
              <DialogHeader>
                <DialogTitle>{atual.nome} ({atual.codigo})</DialogTitle>
                <DialogDescription>{atual.email} · WhatsApp {atual.whatsapp} · documento final {atual.documentoFinal}{atual.redes ? ` · ${atual.redes}` : ""}{atual.origem ? ` · origem: ${atual.origem}` : ""}</DialogDescription>
              </DialogHeader>
              <div className="space-y-3">
                <p className="text-sm">Situação: <Selo status={atual.status} /> {atual.motivoStatus}</p>
                <PixDoAfiliado a={atual} />
                <ConferirDocumentos key={atual.id} afiliadoId={atual.id} />
                <div><Label htmlFor="motivo">Motivo (obrigatório para suspender ou bloquear)</Label><Input id="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} /></div>
                <div className="flex flex-wrap gap-2">
                  {atual.status !== "ativo" && <Button disabled={mudar.isPending} onClick={() => alterar("ativo")}>{atual.status === "pendente" ? "Aprovar (sem exigir documentos)" : "Reativar"}</Button>}
                  {atual.status !== "suspenso" && <Button variant="outline" disabled={mudar.isPending || !motivo.trim()} onClick={() => alterar("suspenso")}>Suspender</Button>}
                  {atual.status !== "bloqueado" && <Button variant="destructive" disabled={mudar.isPending || !motivo.trim()} onClick={() => alterar("bloqueado")}>Bloquear</Button>}
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  <div><Label htmlFor="pct">Comissão individual (%, vazio usa o padrão)</Label><Input id="pct" className="w-32" inputMode="numeric" value={pct} onChange={(e) => setPct(e.target.value)} /></div>
                  <Button variant="outline" disabled={percentual.isPending} onClick={() => percentual.mutate({ afiliadoId: atual.id, percentual: pct.trim() ? Number(pct) : null })}>Salvar</Button>
                </div>
                <h3 className="font-medium">Vendas</h3>
                <Estado q={vendas}>
                  <Tabela colunas={["Data", "Curso", "Pago", "Comissão", "Situação"]} vazia={!vendas.data?.length && "Sem vendas."}>
                    {vendas.data?.map((v) => <tr key={v.id}><td>{dataBR(v.criadoEm)}</td><td>{v.curso}</td><td>{formatarReais(v.baseCents)}</td><td>{formatarReais(v.valorCents)}</td><td><Selo status={v.status} rotulo={ROTULO_COMISSAO[v.status as StatusComissao]} /></td></tr>)}
                  </Tabela>
                </Estado>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </Estado>
  );
}

/** Resumo na lista: documentos ok/pendentes e Pix ok/pendente. */
function ResumoPagamento({ a }: { a: Afiliado }) {
  const pixOk = a.pixSituacao === "confere" || a.pixSituacao === "confirmado";
  return (
    <span className="text-xs">
      <span className={a.documentosAceitos ? "text-green-700" : "text-amber-700"}>Documentos: {a.documentosAceitos ? "ok" : "pendentes"}</span>
      {" · "}
      <span className={pixOk ? "text-green-700" : "text-amber-700"}>Pix: {pixOk ? "ok" : a.pixSituacao === "a_confirmar" ? "confirmar titular" : "pendente"}</span>
    </span>
  );
}

/** Chave Pix do afiliado. Chave que não é o CPF do cadastro exige a minha confirmação do titular antes do pagamento. */
function PixDoAfiliado({ a }: { a: Afiliado }) {
  const aviso = useAviso();
  const confirmar = trpc.afiliados.admin.confirmarTitular.useMutation(aviso("Titular confirmado."));
  if (!a.pixSituacao) return <p className="rounded-lg border p-3 text-sm">Chave Pix: <strong>pendente</strong> (o afiliado ainda não cadastrou).</p>;
  return (
    <div className="space-y-2 rounded-lg border p-3 text-sm">
      <p>Chave Pix: <strong>{a.pixTipo} com final {a.pixFinal}</strong> · {ROTULO_PIX[a.pixSituacao as SituacaoPix]}</p>
      {a.pixSituacao === "a_confirmar" && (
        <>
          <p role="alert" className="rounded-md bg-amber-100 p-2 text-amber-900">
            Esta chave não é o CPF do cadastro. Antes de pagar, confira no seu banco, ao digitar a chave, se o nome e o CPF do recebedor são do afiliado. Só então confirme.
          </p>
          <Button size="sm" disabled={confirmar.isPending} onClick={() => confirmar.mutate({ afiliadoId: a.id })}>Confirmei que o titular é o afiliado</Button>
        </>
      )}
    </div>
  );
}

function Saques() {
  const q = trpc.afiliados.admin.saques.useQuery();
  const aviso = useAviso();
  const aprovar = trpc.afiliados.admin.aprovarSaque.useMutation(aviso("Saque aprovado."));
  const recusar = trpc.afiliados.admin.recusarSaque.useMutation(aviso("Saque recusado."));
  const revelar = trpc.afiliados.admin.revelarPagamento.useMutation({ onError: (e) => toast.error(e.message) });
  const registrar = trpc.afiliados.admin.registrarPagamento.useMutation();
  const utils = trpc.useUtils();
  const [pagar, setPagar] = useState<Saque | null>(null);
  const [negar, setNegar] = useState<Saque | null>(null);
  const [motivo, setMotivo] = useState("");
  const [semPix, setSemPix] = useState(false);
  const [comprovante, setComprovante] = useState("");
  const [divergencia, setDivergencia] = useState("");
  const lista = q.data ?? [];
  const confirmar = (forcar: boolean) => pagar && registrar.mutate({ saqueId: pagar.id, comprovante, confirmarDivergencia: forcar }, {
    onSuccess: () => { toast.success("Pagamento registrado."); setPagar(null); utils.afiliados.invalidate(); },
    onError: (e) => e.message.startsWith("DIVERGENCIA:") ? setDivergencia(e.message.replace("DIVERGENCIA: ", "")) : toast.error(e.message),
  });
  return (
    <Estado q={q}>
      <Tabela colunas={["Pedido", "Afiliado", "Valor", "Pix", "Situação", "Ações"]} vazia={!lista.length && "Nenhum pedido de saque."}>
        {lista.map((s) => (
          <tr key={s.id}>
            <td>{dataBR(s.pedidoEm)}</td>
            <td>{s.nome}<br /><span className="text-muted-foreground">{s.codigo} · saldo {formatarReais(s.saldoCents)}</span></td>
            <td>{formatarReais(s.valorCents)}<br /><span className="text-muted-foreground">{s.itens} comissão(ões)</span></td>
            <td>{s.tipoChave} final {s.chaveFinal}<br /><span className="text-muted-foreground">{s.titular}</span><br /><span className={s.pixSituacao === "a_confirmar" ? "text-xs font-semibold text-amber-700" : "text-xs text-muted-foreground"}>{s.pixSituacao ? ROTULO_PIX[s.pixSituacao as SituacaoPix] : "Sem chave"}</span>{!s.documentosAceitos && <><br /><span className="text-xs font-semibold text-red-700">Documentos pendentes: pagamento bloqueado</span></>}</td>
            <td><Selo status={s.status} />{s.comprovante && <><br />{s.comprovante}</>}{s.motivo && <><br /><span className="text-muted-foreground">{s.motivo}</span></>}</td>
            <td>
              <div className="flex flex-wrap gap-2">
                {s.status === "solicitado" && <Button size="sm" disabled={aprovar.isPending} onClick={() => aprovar.mutate({ saqueId: s.id })}>Conferir e aprovar</Button>}
                {s.status === "aprovado" && <Button size="sm" onClick={() => { setPagar(s); setComprovante(""); setDivergencia(""); revelar.reset(); revelar.mutate({ saqueId: s.id }); }}>Pagar</Button>}
                {(s.status === "solicitado" || s.status === "aprovado") && <Button size="sm" variant="outline" onClick={() => { setNegar(s); setMotivo(""); setSemPix(false); }}>Recusar</Button>}
              </div>
            </td>
          </tr>
        ))}
      </Tabela>
      <Dialog open={!!pagar} onOpenChange={(o) => !o && setPagar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Pagar {pagar && formatarReais(pagar.valorCents)} a {pagar?.nome}</DialogTitle>
            <DialogDescription>Faça o Pix no seu banco, confira o nome do recebedor e informe o identificador do comprovante. Esta consulta fica registrada.</DialogDescription>
          </DialogHeader>
          {revelar.data ? (
            <dl className="space-y-1 rounded-lg border p-3 text-sm">
              <div><dt className="inline font-medium">Chave Pix: </dt><dd className="inline break-all">{revelar.data.chave}</dd></div>
              <div><dt className="inline font-medium">Titular: </dt><dd className="inline">{revelar.data.titular}</dd></div>
              <div><dt className="inline font-medium">CPF/CNPJ do cadastro: </dt><dd className="inline">{revelar.data.documento}</dd></div>
            </dl>
          ) : <p className="text-sm text-muted-foreground">{revelar.isError ? "Dados indisponíveis." : "Buscando dados…"}</p>}
          <div><Label htmlFor="comp">Identificador do comprovante</Label><Input id="comp" value={comprovante} onChange={(e) => { setComprovante(e.target.value); setDivergencia(""); }} maxLength={140} /></div>
          {divergencia && <p role="alert" className="rounded-lg bg-amber-100 p-3 text-sm text-amber-900">{divergencia}</p>}
          <DialogFooter>
            {divergencia
              ? <Button variant="destructive" disabled={registrar.isPending} onClick={() => confirmar(true)}>O Pix já foi enviado: registrar mesmo assim</Button>
              : <Button disabled={registrar.isPending || comprovante.trim().length < 6} onClick={() => confirmar(false)}>Registrar pagamento</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={!!negar} onOpenChange={(o) => !o && setNegar(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Recusar saque de {negar?.nome}</DialogTitle><DialogDescription>O saldo continua do afiliado. Ele vê o motivo no painel.</DialogDescription></DialogHeader>
          <Input aria-label="Motivo da recusa" placeholder="Motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} />
          {negar?.status === "aprovado" && (
            <label className="flex items-start gap-3 rounded-lg bg-amber-100 p-3 text-sm text-amber-900">
              <input type="checkbox" className="mt-0.5 h-5 w-5" checked={semPix} onChange={(e) => setSemPix(e.target.checked)} />
              <span>Conferi no banco: nenhum Pix foi enviado para este pedido.</span>
            </label>
          )}
          <DialogFooter><Button variant="destructive" disabled={motivo.trim().length < 3 || recusar.isPending || (negar?.status === "aprovado" && !semPix)} onClick={() => negar && recusar.mutate({ saqueId: negar.id, motivo, pixNaoEnviado: semPix }, { onSuccess: () => setNegar(null) })}>Recusar</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </Estado>
  );
}

type FormMaterial = { id?: number; collectionId: number | null; tipo: TipoMaterial; titulo: string; texto: string; url: string; ativo: boolean };
const MATERIAL_NOVO: FormMaterial = { collectionId: null, tipo: "whatsapp", titulo: "", texto: "", url: "", ativo: true };

function Materiais() {
  const q = trpc.afiliados.admin.materiais.useQuery();
  const cfg = trpc.afiliados.admin.config.useQuery();
  const aviso = useAviso();
  const salvar = trpc.afiliados.admin.salvarMaterial.useMutation(aviso("Material salvo."));
  const excluir = trpc.afiliados.admin.excluirMaterial.useMutation(aviso("Material excluído."));
  const [f, setF] = useState<FormMaterial>(MATERIAL_NOVO);
  const lista = q.data ?? [];
  return (
    <Estado q={q}>
      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        <form className="space-y-3 rounded-lg border p-4" onSubmit={(e) => { e.preventDefault(); salvar.mutate({ ...f, texto: f.texto || null, url: f.url || null }, { onSuccess: () => setF(MATERIAL_NOVO) }); }}>
          <h2 className="font-medium">{f.id ? "Editar material" : "Novo material"}</h2>
          <div><Label htmlFor="m-tipo">Tipo</Label><select id="m-tipo" className={CAMPO} value={f.tipo} onChange={(e) => setF({ ...f, tipo: e.target.value as TipoMaterial })}>{Object.entries(ROTULO_MATERIAL).map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select></div>
          <div><Label htmlFor="m-curso">Curso</Label><select id="m-curso" className={CAMPO} value={f.collectionId ?? ""} onChange={(e) => setF({ ...f, collectionId: e.target.value ? Number(e.target.value) : null })}><option value="">Todos</option>{cfg.data?.programas.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></div>
          <div><Label htmlFor="m-titulo">Título</Label><Input id="m-titulo" required maxLength={160} value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} /></div>
          <div><Label htmlFor="m-texto">Texto</Label><Textarea id="m-texto" rows={5} maxLength={5000} value={f.texto} onChange={(e) => setF({ ...f, texto: e.target.value })} /></div>
          <div><Label htmlFor="m-url">Link do arquivo (https://)</Label><Input id="m-url" type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />Visível para afiliados</label>
          <div className="flex gap-2"><Button type="submit" disabled={salvar.isPending}>Salvar</Button>{f.id && <Button type="button" variant="outline" onClick={() => setF(MATERIAL_NOVO)}>Cancelar</Button>}</div>
        </form>
        <Tabela colunas={["Material", "Tipo", "Visível", "Ações"]} vazia={!lista.length && "Nenhum material publicado."}>
          {lista.map((m) => (
            <tr key={m.id}>
              <td>{m.titulo}</td><td>{ROTULO_MATERIAL[m.tipo as TipoMaterial] ?? m.tipo}</td><td>{m.ativo ? "Sim" : "Não"}</td>
              <td><div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setF({ id: m.id, collectionId: m.collectionId, tipo: m.tipo, titulo: m.titulo, texto: m.texto ?? "", url: m.url ?? "", ativo: m.ativo === 1 })}>Editar</Button>
                <Button size="sm" variant="ghost" onClick={() => window.confirm(`Excluir "${m.titulo}"?`) && excluir.mutate({ id: m.id })}>Excluir</Button>
              </div></td>
            </tr>
          ))}
        </Tabela>
      </div>
    </Estado>
  );
}

/** Aba "Comissão": comissão (%), prazo de liberação, dia do pagamento e saque mínimo. Só admin (o servidor também barra). */
function Comissao() {
  const q = trpc.afiliados.admin.comissao.useQuery();
  const aviso = useAviso();
  const salvar = trpc.afiliados.admin.salvarComissao.useMutation({ ...aviso("Regras da comissão salvas. Os afiliados serão avisados no painel."), onSettled: () => setConfirmar(false) });
  const [f, setF] = useState({ percentual: 20, diasLiberacao: 15, diaPagamento: 10 });
  const [minimo, setMinimo] = useState("50,00");
  const [confirmar, setConfirmar] = useState(false);
  const d = q.data;
  useEffect(() => {
    if (d) { setF({ percentual: d.config.percentual, diasLiberacao: d.config.diasLiberacao, diaPagamento: d.config.diaPagamento }); setMinimo((d.config.saqueMinimoCents / 100).toFixed(2).replace(".", ",")); }
  }, [d]);
  const centavos = reaisParaCentavos(minimo);
  const nova = d && centavos !== null ? { ...d.config, ...f, saqueMinimoCents: centavos } : null;
  const diferencas = d && nova ? diferencasDeRegras({ ...CONFIG_PADRAO, ...d.config }, { ...CONFIG_PADRAO, ...nova }) : [];
  const numero = (rotulo: string, k: "percentual" | "diasLiberacao" | "diaPagamento", dica: string) => (
    <div className="space-y-1.5"><Label htmlFor={`c-${k}`}>{rotulo}</Label><Input id={`c-${k}`} type="number" value={f[k]} onChange={(e) => setF({ ...f, [k]: Number(e.target.value) })} /><p className="text-xs text-muted-foreground">{dica}</p></div>
  );
  const agora = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
  return (
    <Estado q={q}>
      {d && (
        <div className="max-w-3xl space-y-5">
          <form className="space-y-4 rounded-lg border p-4" onSubmit={(e) => {
            e.preventDefault();
            if (centavos === null) return void toast.error("Saque mínimo inválido.");
            if (diferencas.length === 0) return void toast.info("Nada mudou: os valores são os mesmos de hoje.");
            setConfirmar(true);
          }}>
            <p className="text-sm text-muted-foreground" data-testid="vigente-desde">
              {d.vigenteDesde ? <>Valores atuais em vigor desde {dataBR(d.vigenteDesde, true)}.</> : <>Valores atuais: padrão do sistema, sem nenhuma mudança registrada.</>}
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              {numero("Comissão (%)", "percentual", `Entre ${d.limites.percentual[0]} e ${d.limites.percentual[1]}.`)}
              {numero("Dias para liberar a comissão", "diasLiberacao", `Entre ${d.limites.diasLiberacao[0]} e ${d.limites.diasLiberacao[1]}. Nunca menos de 7 (prazo de arrependimento).`)}
              {numero("Dia do pagamento", "diaPagamento", `Entre ${d.limites.diaPagamento[0]} e ${d.limites.diaPagamento[1]}.`)}
              <div className="space-y-1.5"><Label htmlFor="c-minimo">Valor mínimo para o Pix (R$)</Label><Input id="c-minimo" inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value)} /></div>
            </div>
            <p className="rounded-lg bg-muted p-3 text-sm">
              A mudança vale para <strong>todos os afiliados, antigos e novos</strong>, mas só para vendas feitas a partir do momento em que você salvar. Comissões de vendas anteriores não mudam: cada uma guarda o percentual e o prazo da hora da venda. Afiliado com percentual próprio (definido na lista de afiliados) continua com o dele.
            </p>
            <Button type="submit" disabled={salvar.isPending}>Revisar e salvar</Button>
          </form>

          <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Confirmar mudança nas regras da comissão?</AlertDialogTitle>
                <AlertDialogDescription asChild>
                  <div className="space-y-3 text-sm">
                    <table className="w-full text-left"><thead><tr className="text-muted-foreground"><th className="py-1 font-medium">Regra</th><th className="font-medium">Antes</th><th className="font-medium">Depois</th></tr></thead>
                      <tbody>{diferencas.map((x) => <tr key={x.regra} className="border-t"><td className="py-1">{x.rotulo}</td><td>{x.antes}</td><td className="font-semibold text-foreground">{x.depois}</td></tr>)}</tbody>
                    </table>
                    <p>Vale para vendas feitas a partir de <strong>{agora}</strong> (quando você confirmar). Vendas anteriores não mudam.</p>
                    <p>Todos os afiliados recebem um aviso no painel.</p>
                  </div>
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Voltar</AlertDialogCancel>
                <AlertDialogAction disabled={salvar.isPending} onClick={(e) => { e.preventDefault(); if (nova) salvar.mutate({ percentual: nova.percentual, diasLiberacao: nova.diasLiberacao, diaPagamento: nova.diaPagamento, saqueMinimoCents: nova.saqueMinimoCents, confirmo: true }); }}>Confirmar e salvar</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <div>
            <h2 className="mb-2 text-lg font-semibold">Histórico de mudanças</h2>
            <Tabela colunas={["Quando", "Quem mudou", "O que mudou"]} vazia={!d.historico.length && "Nenhuma mudança registrada ainda."}>
              {d.historico.map((h) => (
                <tr key={h.id}>
                  <td>{dataBR(h.em, true)}</td><td>{h.quem}</td>
                  <td>{h.diferencas.map((x) => <div key={x.regra}>{x.rotulo}: {h.inicial ? `${x.depois} (primeiro registro)` : `${x.antes} → ${x.depois}`}</div>)}</td>
                </tr>
              ))}
            </Tabela>
          </div>
        </div>
      )}
    </Estado>
  );
}

function Regras() {
  const q = trpc.afiliados.admin.config.useQuery();
  const aviso = useAviso();
  const salvar = trpc.afiliados.admin.salvarConfig.useMutation(aviso("Regras salvas."));
  const [f, setF] = useState<ConfigAfiliados>(CONFIG_PADRAO);
  const [minimo, setMinimo] = useState("50,00");
  const [pareceres, setPareceres] = useState(false);
  useEffect(() => {
    if (q.data) { setF(q.data.config); setMinimo((q.data.config.saqueMinimoCents / 100).toFixed(2).replace(".", ",")); }
  }, [q.data]);
  const ligando = f.ativo && q.data && !q.data.config.ativo;
  const numero = (rotulo: string, k: "percentual" | "janelaDias" | "diasLiberacao" | "diaPagamento") => (
    <div><Label htmlFor={k}>{rotulo}</Label><Input id={k} type="number" value={f[k]} onChange={(e) => setF({ ...f, [k]: Number(e.target.value) })} /></div>
  );
  return (
    <Estado q={q}>
      <form className="max-w-2xl space-y-4 rounded-lg border p-4" onSubmit={(e) => {
        e.preventDefault();
        const c = reaisParaCentavos(minimo);
        if (c === null) return void toast.error("Saque mínimo inválido.");
        salvar.mutate({ ...f, saqueMinimoCents: c, confirmoPareceres: pareceres });
      }}>
        <label className="flex items-center gap-3 font-medium"><input type="checkbox" className="h-5 w-5" checked={f.ativo} onChange={(e) => setF({ ...f, ativo: e.target.checked })} />Programa ligado</label>
        {ligando && (
          <label className="flex items-start gap-3 rounded-lg bg-amber-100 p-3 text-sm text-amber-900">
            <input type="checkbox" className="mt-0.5 h-5 w-5" checked={pareceres} onChange={(e) => setPareceres(e.target.checked)} />
            <span>Confirmo que recebi o parecer sobre o Código de Ética do Psicólogo (CRP-12 ou advogado) e a orientação do contador sobre os pagamentos, e que os termos do programa foram revisados.</span>
          </label>
        )}
        <div className="grid gap-4 sm:grid-cols-2 [&>div]:space-y-1.5">
          {numero("Comissão (%)", "percentual")}
          {numero("Janela de atribuição (dias)", "janelaDias")}
          {numero("Liberação após o pagamento (dias, mínimo 7)", "diasLiberacao")}
          {numero("Dia do pagamento", "diaPagamento")}
          <div><Label htmlFor="minimo">Saque mínimo (R$)</Label><Input id="minimo" inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value)} /></div>
          <div><Label htmlFor="aprovacao">Aprovação de cadastro</Label><select id="aprovacao" className={CAMPO} value={f.aprovacao} onChange={(e) => setF({ ...f, aprovacao: e.target.value as ConfigAfiliados["aprovacao"] })}><option value="manual">Manual</option><option value="automatica">Automática (e-mail confirmado)</option></select></div>
        </div>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Cursos que geram comissão (precisam ter preço)</legend>
          {q.data?.programas.map((p) => (
            <label key={p.id} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.programas.includes(p.id)} onChange={(e) => setF({ ...f, programas: e.target.checked ? [...f.programas, p.id] : f.programas.filter((x) => x !== p.id) })} />{p.title}</label>
          ))}
        </fieldset>
        <p className="text-sm text-muted-foreground">Mudanças valem para cobranças criadas daqui para frente.</p>
        <Button type="submit" disabled={salvar.isPending || !!(ligando && !pareceres)}>Salvar regras</Button>
      </form>
    </Estado>
  );
}

function Relatorios() {
  const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const [de, setDe] = useState(`${hoje.slice(0, 8)}01`);
  const [ate, setAte] = useState(hoje);
  const exportar = trpc.afiliados.admin.relatorio.useMutation({ onError: (e) => toast.error(e.message) });
  const baixar = async (tipo: "vendas" | "pagamentos") => {
    const r = await exportar.mutateAsync({ tipo, de, ate }).catch(() => null);
    if (!r) return;
    const url = URL.createObjectURL(new Blob([r.csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `afiliados-${tipo}-${de}-a-${ate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="max-w-xl space-y-4 rounded-lg border p-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><Label htmlFor="de">De</Label><Input id="de" type="date" value={de} onChange={(e) => setDe(e.target.value)} /></div>
        <div><Label htmlFor="ate">Até</Label><Input id="ate" type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button disabled={exportar.isPending || !de || !ate} onClick={() => baixar("vendas")}>Baixar vendas e comissões (CSV)</Button>
        <Button variant="outline" disabled={exportar.isPending || !de || !ate} onClick={() => baixar("pagamentos")}>Baixar pagamentos (CSV)</Button>
      </div>
    </div>
  );
}

function Auditoria() {
  const q = trpc.afiliados.admin.auditoria.useQuery();
  const lista = q.data ?? [];
  return (
    <Estado q={q}>
      <Tabela colunas={["Quando", "Quem", "Ação", "Alvo", "Antes", "Depois"]} vazia={!lista.length && "Sem registros."}>
        {lista.map((h) => (
          <tr key={h.id}><td>{dataBR(h.em, true)}</td><td>{h.quem ?? "Sistema"}</td><td>{h.acao.replace(/_/g, " ")}</td><td>{h.alvoTipo} {h.alvoId ?? ""}</td><td className="max-w-48 truncate" title={h.antes ?? ""}>{h.antes}</td><td className="max-w-48 truncate" title={h.depois ?? ""}>{h.depois}</td></tr>
        ))}
      </Tabela>
    </Estado>
  );
}
