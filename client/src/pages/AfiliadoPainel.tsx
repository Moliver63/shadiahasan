/** /afiliados/painel — painel do afiliado. Tudo vem filtrado pela sessão no servidor. */
import { useEffect, useState } from "react";
import { Link, Redirect } from "wouter";
import { Bar, CartesianGrid, ComposedChart, Legend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import QRCode from "qrcode";
import { Copy, Download, MessageCircle, QrCode } from "lucide-react";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SEOHead } from "@/components/SEOHead";
import { BOTAO_CHEIO, BOTAO_CLARO, BOTAO_VERDE, Cabecalho, CAMPO, Carregando, CARTAO, dataBR, Falha, Fonte, Selo, SERIF, Vazio } from "@/components/afiliados/marca";
import { DocumentosAfiliado } from "@/components/afiliados/DocumentosAfiliado";
import { AvisoMudancaRegras, AvisoPagamento, AvisoTermosNovos, StatusDosDocumentos } from "@/components/afiliados/PagamentoStatus";
import { CampanhaPainel, CampanhaResumo, campanhaLigada } from "@/components/afiliados/CampanhaPainel";
import { formatarReais } from "@shared/comercial";
import { ROTULO_PIX } from "@shared/afiliadosPagamento";
import { ROTULO_COMISSAO, ROTULO_MATERIAL, valorDaComissao, type StatusComissao, type TipoMaterial } from "@shared/afiliados";

const ABAS = [
  ["visao", "Visão geral"], ["campanha", "Campanha"], ["documentos", "Documentos"], ["cursos", "Cursos"], ["links", "Meus links"], ["vendas", "Minhas vendas"], ["comissoes", "Comissões"],
  ["materiais", "Materiais de divulgação"], ["pagamentos", "Pagamentos"], ["config", "Configurações"], ["suporte", "Suporte"],
] as const;
type Aba = (typeof ABAS)[number][0];
type Painel = NonNullable<inferRouterOutputs<AppRouter>["afiliados"]["painel"]>;

const abaDoEndereco = (): Aba => ABAS.find(([id]) => `#${id}` === window.location.hash)?.[0] ?? "visao";

async function copiar(texto: string) {
  try {
    await navigator.clipboard.writeText(texto);
    toast.success("Copiado.");
  } catch {
    toast.error("Não foi possível copiar. Selecione e copie manualmente.");
  }
}

export default function AfiliadoPainel() {
  const { user, loading } = useAuth();
  const [dias, setDias] = useState<7 | 30 | 90>(30);
  const [aba, setAba] = useState<Aba>(abaDoEndereco);
  const q = trpc.afiliados.painel.useQuery({ dias }, { enabled: !!user, placeholderData: (a) => a });
  const camp = trpc.afiliados.campanha.useQuery(undefined, { enabled: !!user });
  const campanhaAberta = campanhaLigada(camp.data);
  const abas = ABAS.filter(([id]) => id !== "campanha" || campanhaAberta);
  useEffect(() => {
    const f = () => setAba(abaDoEndereco());
    window.addEventListener("hashchange", f);
    return () => window.removeEventListener("hashchange", f);
  }, []);

  if (!loading && !user) return <Redirect to="/login?next=%2Fafiliados%2Fpainel" />;

  const d = q.data;
  let corpo: React.ReactNode;
  if (loading || q.isLoading) corpo = <Carregando texto="Carregando seu painel" />;
  else if (q.error) corpo = <Falha mensagem={q.error.message} aoTentar={() => q.refetch()} />;
  else if (!d) corpo = (
    <div className="px-[6%] py-20 text-center">
      <h1 className={`${SERIF} text-3xl font-semibold text-[#0B3354]`}>Você ainda não é afiliado</h1>
      <p className="mt-3 text-[#5B6770]">Faça o cadastro para receber seus links.</p>
      <Link href="/afiliados#cadastro" className={`${BOTAO_CHEIO} mt-6`}>Quero ser afiliado</Link>
    </div>
  );
  else corpo = (
    <div className="flex flex-col md:flex-row">
      <nav aria-label="Seções do painel" className="flex shrink-0 gap-1 overflow-x-auto border-b border-[#E3DDD3] bg-white p-2 md:w-60 md:flex-col md:border-b-0 md:border-r md:p-4">
        {abas.map(([id, rotulo]) => (
          <a key={id} href={`#${id}`} aria-current={aba === id ? "page" : undefined}
            className={`flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-xl px-3 text-sm font-medium ${aba === id ? "bg-[#0B3354] text-white" : "text-[#24303A] hover:bg-[#E6EFEE]"}`}>
            {rotulo}
          </a>
        ))}
      </nav>
      <main className="min-w-0 flex-1 space-y-6 p-4 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className={`${SERIF} text-3xl font-semibold text-[#0B3354]`}>{ABAS.find(([id]) => id === aba)?.[1]}</h1>
            <p className="text-sm text-[#5B6770]">{d.afiliado.nome} · Código {d.afiliado.codigo}</p>
          </div>
          <Selo status={d.afiliado.status} rotulo={d.afiliado.status === "pendente" ? "Em análise" : undefined} />
        </div>
        <Aviso d={d} />
        <AvisoTermosNovos termos={d.termos} />
        <AvisoMudancaRegras aviso={d.avisoRegras} />
        {aba !== "documentos" && <AvisoPagamento pagamento={d.pagamento} />}
        {(aba === "visao" || aba === "documentos") && <PresenteCadastro d={d} />}
        {aba === "visao" && campanhaLigada(camp.data) && <CampanhaResumo d={camp.data} />}
        {aba === "visao" && <Visao d={d} dias={dias} setDias={setDias} />}
        {aba === "campanha" && camp.data && <CampanhaPainel d={camp.data} />}
        {aba === "documentos" && <section className={`${CARTAO} space-y-2`}><h2 className="font-semibold">Status dos documentos</h2><StatusDosDocumentos situacao={d.pagamento.documentos} /><p className="text-sm text-[#5B6770]">{d.pagamento.liberado ? "Tudo certo para receber." : "Enquanto faltar documento aprovado, o pagamento fica retido e o saldo segue guardado para o ciclo seguinte."}</p></section>}
        {aba === "documentos" && <DocumentosAfiliado {...d.documentos} bloqueado={d.afiliado.status === "bloqueado"} />}
        {aba === "cursos" && <Cursos d={d} />}
        {aba === "links" && <Links d={d} />}
        {aba === "vendas" && <Vendas d={d} />}
        {aba === "comissoes" && <Comissoes d={d} />}
        {aba === "materiais" && <Materiais d={d} />}
        {aba === "pagamentos" && <Pagamentos d={d} />}
        {aba === "config" && <Configuracoes d={d} />}
        {aba === "suporte" && <Suporte />}
      </main>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#24303A]">
      <Fonte />
      <SEOHead title="Painel do afiliado" description="Acompanhe seus links, vendas e comissões." noindex />
      <Cabecalho>
        <Link href="/afiliados" className="py-2 hover:underline">Sobre o programa</Link>
        <Link href="/minha-area" className="py-2 hover:underline">Minha Área</Link>
      </Cabecalho>
      {corpo}
    </div>
  );
}

function Aviso({ d }: { d: Painel }) {
  const s = d.afiliado.status;
  const texto = s === "pendente" ? "Seu cadastro está em análise. Os links aparecem depois da aprovação. Você não precisa dos documentos para ser aprovado."
    : s !== "ativo" ? `Seu cadastro está ${s}. ${d.afiliado.motivoStatus ?? ""} Novas indicações e saques ficam parados.`
    : !d.programaLigado ? "O programa está pausado. Novas indicações não são registradas." : null;
  return texto ? <p role="status" className="rounded-xl bg-[#FBF3E4] p-4 text-sm font-medium text-[#8A5A12]">{texto}</p> : null;
}


function Numero({ rotulo, valor, destaque }: { rotulo: string; valor: string; destaque?: boolean }) {
  return (
    <div className={destaque ? "rounded-2xl bg-[#0B3354] p-5 text-white" : CARTAO}>
      <p className={`text-sm ${destaque ? "text-[#DCE6EE]" : "text-[#5B6770]"}`}>{rotulo}</p>
      <p className={`${SERIF} mt-1 text-3xl font-bold ${destaque ? "text-[#E8C98A]" : "text-[#0B3354]"}`}>{valor}</p>
    </div>
  );
}

function Visao({ d, dias, setDias }: { d: Painel; dias: number; setDias: (v: 7 | 30 | 90) => void }) {
  const m = d.metricas;
  const serie = d.serie.map((s) => ({ ...s, rotulo: `${s.dia.slice(8, 10)}/${s.dia.slice(5, 7)}` }));
  const semDados = serie.every((s) => !s.cliques && !s.vendas);
  return (
    <>
      <div role="group" aria-label="Período" className="flex gap-2">
        {([7, 30, 90] as const).map((n) => (
          <button key={n} type="button" aria-pressed={dias === n} onClick={() => setDias(n)}
            className={`min-h-11 rounded-full border px-4 text-sm font-semibold ${dias === n ? "border-[#0B3354] bg-[#0B3354] text-white" : "border-[#C9C1B4] bg-white"}`}>{n} dias</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero rotulo={`Cliques (${dias} dias)`} valor={String(m.cliques)} />
        <Numero rotulo="Visitantes únicos por dia" valor={String(m.visitantes)} />
        <Numero rotulo={`Vendas (${dias} dias)`} valor={String(m.vendas)} />
        <Numero rotulo="Conversão" valor={m.conversao === null ? "—" : `${m.conversao.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`} />
        <Numero rotulo="Disponível para saque" valor={formatarReais(m.saldoCents)} destaque />
        <Numero rotulo="Pendente" valor={formatarReais(m.pendenteCents)} />
        <Numero rotulo="Aprovada, aguardando liberação" valor={formatarReais(m.aprovadaCents)} />
        <Numero rotulo="Total recebido" valor={formatarReais(m.recebidoCents)} />
      </div>
      <section className={CARTAO} aria-label="Desempenho por dia">
        <h2 className="mb-3 font-semibold">Desempenho por dia</h2>
        {semDados ? <Vazio>Ainda não há cliques neste período. Copie um link em “Meus links” e compartilhe.</Vazio> : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={serie} margin={{ left: -20, right: -20 }}>
                <CartesianGrid stroke="#EAE5DD" vertical={false} />
                <XAxis dataKey="rotulo" tickLine={false} fontSize={12} minTickGap={16} />
                <YAxis yAxisId="c" allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                <YAxis yAxisId="v" orientation="right" allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} />
                <Tooltip />
                <Legend />
                <Bar yAxisId="c" dataKey="cliques" name="Cliques (eixo esquerdo)" fill="#9DBFC1" radius={[4, 4, 0, 0]} />
                <Line yAxisId="v" dataKey="vendas" name="Vendas (eixo direito)" stroke="#0B3354" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </>
  );
}

function Cursos({ d }: { d: Painel }) {
  if (!d.cursos.length) return <Vazio>Nenhum curso disponível para divulgação no momento.</Vazio>;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {d.cursos.map((c) => (
        <article key={c.id} className="flex flex-col overflow-hidden rounded-2xl border border-[#E3DDD3] bg-white">
          {c.coverUrl && <img src={c.coverUrl} alt="" loading="lazy" className="aspect-square w-full bg-[#F5F2EC] object-contain" />}
          <div className="flex flex-1 flex-col gap-2 p-4">
            <h2 className={`${SERIF} text-xl font-semibold text-[#0B3354]`}>{c.title}</h2>
            <p className="line-clamp-3 flex-1 text-sm text-[#5B6770]">{c.headline || c.description}</p>
            <p className="text-sm">{formatarReais(c.priceCents)} · comissão <strong>{formatarReais(valorDaComissao(c.priceCents, d.regras.percentual))}</strong></p>
            {c.link ? <button type="button" className={BOTAO_CHEIO} onClick={() => copiar(c.link!)}>Copiar meu link</button> : <p className="text-sm text-[#8A5A12]">Link indisponível no momento.</p>}
          </div>
        </article>
      ))}
    </div>
  );
}

function Links({ d }: { d: Painel }) {
  const [qr, setQr] = useState<{ titulo: string; imagem: string; slug: string } | null>(null);
  const abrirQr = async (titulo: string, link: string, slug: string) => {
    try {
      setQr({ titulo, slug, imagem: await QRCode.toDataURL(link, { width: 640, margin: 2, color: { dark: "#0B3354" } }) });
    } catch {
      toast.error("Não foi possível gerar o QR Code.");
    }
  };
  const comLink = d.cursos.filter((c) => c.link);
  if (!comLink.length) return <Vazio>Os links aparecem quando o cadastro está ativo e o programa aberto.</Vazio>;
  return (
    <>
      <p className="text-sm text-[#5B6770]">A indicação vale por {d.regras.janelaDias} dias a partir do clique, no mesmo navegador. Identifique a divulgação como publicidade.</p>
      <ul className="space-y-3">
        {comLink.map((c) => (
          <li key={c.id} className={`${CARTAO} space-y-3`}>
            <h2 className="font-semibold">{c.title}</h2>
            <input readOnly aria-label={`Link do curso ${c.title}`} className={`${CAMPO} bg-[#F5F2EC] text-sm`} value={c.link!} onFocus={(e) => e.target.select()} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={`${BOTAO_CHEIO} gap-2`} onClick={() => copiar(c.link!)}><Copy className="h-4 w-4" aria-hidden />Copiar</button>
              <a className={`${BOTAO_VERDE} gap-2`} target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Conheça o curso "${c.title}", da Shadia Hasan (publicidade): ${c.link}`)}`}><MessageCircle className="h-4 w-4" aria-hidden />WhatsApp</a>
              <button type="button" className={`${BOTAO_CLARO} gap-2`} onClick={() => abrirQr(c.title, c.link!, c.slug)}><QrCode className="h-4 w-4" aria-hidden />QR Code</button>
            </div>
          </li>
        ))}
      </ul>
      <Dialog open={!!qr} onOpenChange={(o) => !o && setQr(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader><DialogTitle>{qr?.titulo}</DialogTitle></DialogHeader>
          {qr && (
            <>
              <img src={qr.imagem} alt={`QR Code do link de ${qr.titulo}`} className="mx-auto w-full max-w-72" />
              <a href={qr.imagem} download={`qrcode-${qr.slug}.png`} className={`${BOTAO_CHEIO} gap-2`}><Download className="h-4 w-4" aria-hidden />Baixar imagem</a>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function Tabela({ colunas, linhas, vazio }: { colunas: string[]; linhas: Array<{ id: number; celulas: React.ReactNode[] }>; vazio: string }) {
  if (!linhas.length) return <Vazio>{vazio}</Vazio>;
  return (
    <div className="overflow-x-auto rounded-2xl border border-[#E3DDD3] bg-white">
      <table className="w-full min-w-[560px] text-left text-sm">
        <thead><tr className="border-b border-[#E3DDD3] text-[#5B6770]">{colunas.map((c) => <th key={c} scope="col" className="px-4 py-3 font-semibold">{c}</th>)}</tr></thead>
        <tbody>{linhas.map((l) => <tr key={l.id} className="border-b border-[#F0ECE5] last:border-0">{l.celulas.map((v, i) => <td key={i} className="px-4 py-3">{v}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Vendas({ d }: { d: Painel }) {
  return (
    <Tabela vazio="Nenhuma venda indicada ainda." colunas={["Data", "Curso", "Valor pago", "Sua comissão", "Situação"]}
      linhas={d.vendas.map((v) => ({ id: v.id, celulas: [dataBR(v.criadoEm), v.curso, formatarReais(v.baseCents), formatarReais(v.valorCents), <Selo status={v.status} rotulo={ROTULO_COMISSAO[v.status as StatusComissao]} />] }))} />
  );
}

const TIPO_LANCAMENTO: Record<string, string> = { credito: "Comissão liberada", ajuste: "Ajuste", estorno: "Estorno", pagamento: "Pagamento por Pix" };

function Comissoes({ d }: { d: Painel }) {
  return (
    <>
      <p className="text-sm text-[#5B6770]">A comissão fica pendente por {d.regras.diasLiberacao} dias. No cartão, só fica disponível depois que o valor é recebido.</p>
      <Tabela vazio="Nenhuma comissão ainda." colunas={["Venda", "Curso", "%", "Comissão", "Liberação prevista", "Situação"]}
        linhas={d.vendas.map((v) => ({ id: v.id, celulas: [dataBR(v.criadoEm), v.curso, `${v.percentual}%`, formatarReais(v.valorCents), v.status === "pendente" ? dataBR(v.liberaEm) : "", <Selo status={v.status} rotulo={ROTULO_COMISSAO[v.status as StatusComissao]} />] }))} />
      <h2 className="font-semibold">Extrato do saldo</h2>
      <Tabela vazio="Sem lançamentos." colunas={["Data", "Lançamento", "Valor"]}
        linhas={d.extrato.map((e) => ({ id: e.id, celulas: [dataBR(e.criadoEm, true), TIPO_LANCAMENTO[e.tipo] ?? e.tipo, formatarReais(e.valorCents)] }))} />
    </>
  );
}

function Materiais({ d }: { d: Painel }) {
  const lista = d.materiais;
  if (!lista.length) return <Vazio>Os materiais de divulgação aparecerão aqui quando forem publicados pela equipe.</Vazio>;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {lista.map((m) => (
        <article key={m.id} className={`${CARTAO} flex flex-col gap-3`}>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#23686C]">{ROTULO_MATERIAL[m.tipo as TipoMaterial] ?? m.tipo}{m.curso ? ` · ${m.curso}` : ""}</p>
          <h2 className="font-semibold">{m.titulo}</h2>
          {m.texto && <p className="whitespace-pre-wrap text-sm text-[#5B6770]">{m.texto}</p>}
          <div className="mt-auto flex flex-wrap gap-2">
            {m.texto && <button type="button" className={`${BOTAO_CHEIO} gap-2`} onClick={() => copiar(m.texto!)}><Copy className="h-4 w-4" aria-hidden />Copiar texto</button>}
            {m.url && <a className={BOTAO_CLARO} href={m.url} target="_blank" rel="noopener noreferrer">Abrir arquivo</a>}
          </div>
        </article>
      ))}
    </div>
  );
}

function Pagamentos({ d }: { d: Painel }) {
  const utils = trpc.useUtils();
  const atualizar = () => utils.afiliados.painel.invalidate();
  const [tipo, setTipo] = useState<"cpf" | "cnpj" | "email" | "telefone" | "aleatoria">("cpf");
  const [chave, setChave] = useState("");
  const [titular, setTitular] = useState(d.afiliado.nome);
  const [editando, setEditando] = useState(false);
  const salvar = trpc.afiliados.salvarPix.useMutation({ onSuccess: () => { toast.success("Chave Pix salva."); setEditando(false); setChave(""); atualizar(); }, onError: (e) => toast.error(e.message) });
  const sacar = trpc.afiliados.pedirSaque.useMutation({ onSuccess: (r) => { toast.success(`Saque de ${formatarReais(r.valorCents)} solicitado.`); atualizar(); }, onError: (e) => toast.error(e.message) });
  const ativo = d.afiliado.status === "ativo";
  const aberto = d.saques.some((s) => s.status === "solicitado" || s.status === "aprovado");
  const falta = d.regras.saqueMinimoCents - d.metricas.saldoCents;
  return (
    <>
      <section className={`${CARTAO} space-y-3`}>
        <h2 className="font-semibold">Saque</h2>
        <p className={`${SERIF} text-4xl font-bold text-[#0B3354]`}>{formatarReais(d.metricas.saldoCents)}</p>
        <p className="text-sm text-[#5B6770]">Mínimo de {formatarReais(d.regras.saqueMinimoCents)}. Pagamentos até o dia {d.regras.proximoPagamento} para pedidos já aprovados.{d.metricas.saldoCents < 0 ? " O saldo negativo será descontado das próximas comissões." : ""}</p>
        <button type="button" className={BOTAO_VERDE} disabled={!ativo || aberto || falta > 0 || !d.pix || !d.pagamento.liberado || sacar.isPending} onClick={() => sacar.mutate()}>Solicitar saque</button>
        <p className="text-sm text-[#8A5A12]">{aberto ? "Há um pedido em andamento." : !d.pagamento.liberado ? `Pagamento retido: ${d.pagamento.faltas.join(" ")} O saldo fica guardado para o ciclo seguinte.` : !d.pix ? "Cadastre a chave Pix abaixo." : falta > 0 ? `Faltam ${formatarReais(falta)} para o mínimo.` : ""}</p>
      </section>
      <section className={`${CARTAO} space-y-3`}>
        <h2 className="font-semibold">Chave Pix</h2>
        <p className="text-sm text-[#5B6770]">A chave precisa ser do seu CPF. Se você usar e-mail, telefone ou chave aleatória, a equipe confirma que é sua antes de pagar.</p>
        {d.pix && !editando ? (
          <>
            <p className="text-sm">{d.pix.tipoChave.toUpperCase()} com final {d.pix.chaveFinal} · {d.pix.titular}</p>
            <p className="text-sm font-semibold">{ROTULO_PIX[d.pagamento.pix]}</p>
            <button type="button" className={BOTAO_CLARO} disabled={!ativo || aberto} onClick={() => setEditando(true)}>Trocar chave</button>
          </>
        ) : !ativo ? <p className="text-sm text-[#5B6770]">Disponível depois da aprovação do cadastro.</p> : (
          <form className="grid gap-3 sm:grid-cols-3" onSubmit={(e) => { e.preventDefault(); salvar.mutate({ tipo, chave, titular }); }}>
            <label className="flex flex-col gap-1 text-sm font-semibold">Tipo
              <select className={CAMPO} value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
                <option value="cpf">CPF</option><option value="cnpj">CNPJ</option><option value="email">E-mail</option><option value="telefone">Telefone</option><option value="aleatoria">Chave aleatória</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm font-semibold">Chave<input required className={CAMPO} value={chave} onChange={(e) => setChave(e.target.value)} /></label>
            <label className="flex flex-col gap-1 text-sm font-semibold">Titular<input required className={CAMPO} value={titular} onChange={(e) => setTitular(e.target.value)} /></label>
            <button type="submit" className={`${BOTAO_CHEIO} sm:col-span-3 sm:justify-self-start`} disabled={salvar.isPending}>Salvar chave</button>
          </form>
        )}
      </section>
      <h2 className="font-semibold">Pedidos</h2>
      <Tabela vazio="Nenhum saque pedido." colunas={["Pedido em", "Valor", "Situação", "Detalhe"]}
        linhas={d.saques.map((s) => ({ id: s.id, celulas: [dataBR(s.pedidoEm), formatarReais(s.valorCents), <Selo status={s.status} />, s.status === "pago" ? `${dataBR(s.pagoEm)} · ${s.comprovante}` : s.motivo ?? ""] }))} />
    </>
  );
}

function Configuracoes({ d }: { d: Painel }) {
  const utils = trpc.useUtils();
  const [whatsapp, setWhatsapp] = useState(d.afiliado.whatsapp);
  const [redes, setRedes] = useState(d.afiliado.redes ?? "");
  const salvar = trpc.afiliados.atualizarContato.useMutation({ onSuccess: () => { toast.success("Dados salvos."); utils.afiliados.painel.invalidate(); }, onError: (e) => toast.error(e.message) });
  return (
    <form className={`${CARTAO} grid max-w-xl gap-4`} onSubmit={(e) => { e.preventDefault(); salvar.mutate({ whatsapp, redes: redes || null }); }}>
      <p className="text-sm text-[#5B6770]">{d.afiliado.nome} · {d.afiliado.email} · documento com final {d.afiliado.documentoFinal}. Para mudar esses dados, fale com o suporte.</p>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">WhatsApp<input className={CAMPO} type="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} /></label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold">Redes sociais<input className={CAMPO} maxLength={500} value={redes} onChange={(e) => setRedes(e.target.value)} /></label>
      <button type="submit" className={`${BOTAO_CHEIO} justify-self-start`} disabled={salvar.isPending}>Salvar</button>
    </form>
  );
}

function Suporte() {
  return (
    <div className={`${CARTAO} max-w-xl space-y-3`}>
      <p>Dúvidas sobre comissões, pagamentos ou divulgação? Fale com a equipe e informe seu código de afiliado.</p>
      <div className="flex flex-wrap gap-2">
        <Link href="/contact" className={BOTAO_CHEIO}>Falar com a equipe</Link>
        <Link href="/afiliados/termos" className={BOTAO_CLARO}>Ler os termos</Link>
      </div>
    </div>
  );
}

/** Presente de cadastro: liberado depois do envio dos documentos (server/cortesias.ts). */
function PresenteCadastro({ d }: { d: Painel }) {
  if (!d.brinde) return null;
  const liberado = d.brinde.aulaId != null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E8C98A] bg-white p-5">
      <p className="max-w-lg text-sm text-[#24303A]">
        {liberado
          ? <>Seu presente está liberado: <span className="font-semibold">{d.brinde.nome}</span>. Ele fica na sua Minha Área, sem prazo para ouvir.</>
          : <>Ao enviar seus documentos, você ganha <span className="font-semibold">{d.brinde.nome}</span>, liberado na sua Minha Área.</>}
      </p>
      {liberado && <Link href={`/lesson/${d.brinde.aulaId}`} className={BOTAO_VERDE}>{d.brinde.botao}</Link>}
    </div>
  );
}
