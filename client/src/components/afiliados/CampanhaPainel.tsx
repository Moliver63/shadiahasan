/** Campanha de 12 meses no painel do afiliado: metas, escolha do prêmio, Top 10 e posição. */
import { useState } from "react";
import { Link } from "wouter";
import { Check, Plane, Smartphone, Trophy } from "lucide-react";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../../server/routers";
import { trpc } from "@/lib/trpc";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BOTAO_CHEIO, BOTAO_CLARO, BOTAO_VERDE, CARTAO, dataBR, SERIF } from "@/components/afiliados/marca";
import { formatarReais } from "@shared/comercial";
import { ROTULO_ACAO, ROTULO_PREMIO, ROTULO_STATUS_ESCOLHA, type AcaoMeta, type TipoPremio } from "@shared/campanhaAfiliados";

type Dados = NonNullable<inferRouterOutputs<AppRouter>["afiliados"]["campanha"]>;
type Ligada = Extract<Dados, { ligada: true }>;

export function campanhaLigada(d: Dados | null | undefined): d is Ligada {
  return !!d && d.ligada === true;
}

const numero = (n: number) => n.toLocaleString("pt-BR");

/** Cartão curto da visão geral, com o progresso e o caminho para a aba da campanha. */
export function CampanhaResumo({ d }: { d: Ligada }) {
  const s = d.situacao;
  return (
    <section className="rounded-2xl bg-[#0B3354] p-5 text-white" aria-label="Campanha de 12 meses">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E8C98A]">Campanha de 12 meses</p>
          <p className={`${SERIF} text-2xl font-semibold`}>{s.titulo}</p>
          <p className="text-sm text-[#DCE6EE]">{s.texto}</p>
        </div>
        <a href="#campanha" className={`${BOTAO_CLARO} min-h-11`}>Ver a campanha</a>
      </div>
      <Progresso d={d} escuro />
    </section>
  );
}

function Progresso({ d, escuro }: { d: Ligada; escuro?: boolean }) {
  const { iphone, dubai } = d.metas;
  const pct = Math.min(100, (d.vendas / dubai) * 100);
  const marcaIphone = (iphone / dubai) * 100;
  return (
    <div className="mt-4">
      <div className="relative h-3 overflow-hidden rounded-full bg-black/15" role="progressbar" aria-valuemin={0} aria-valuemax={dubai} aria-valuenow={Math.min(d.vendas, dubai)} aria-label="Vendas confirmadas até a meta de Dubai">
        <div className={`h-full rounded-full ${escuro ? "bg-[#E8C98A]" : "bg-[#23686C]"}`} style={{ width: `${pct}%` }} />
        <span className="absolute inset-y-0 w-0.5 bg-white/80" style={{ left: `${marcaIphone}%` }} aria-hidden />
      </div>
      <div className={`relative mt-1.5 h-5 text-xs ${escuro ? "text-[#DCE6EE]" : "text-[#5B6770]"}`}>
        <span className="absolute left-0">0</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${marcaIphone}%` }}>{iphone} iPhone</span>
        <span className="absolute right-0">{dubai} Dubai</span>
      </div>
    </div>
  );
}

export function CampanhaPainel({ d }: { d: Dados }) {
  if (!campanhaLigada(d)) return <p className={CARTAO}>A campanha ainda não foi aberta. Quando abrir, as metas e o ranking aparecem aqui.</p>;
  return <Conteudo d={d} />;
}

function Conteudo({ d }: { d: Ligada }) {
  const s = d.situacao;
  const [escolhendo, setEscolhendo] = useState<TipoPremio | null>(null);
  const [continuar, setContinuar] = useState(false);
  const encerrada = d.estado === "encerrada";

  const acao = (a: AcaoMeta) => {
    if (a === "continuar_dubai") return setContinuar(true);
    setEscolhendo(a === "escolher_iphone" ? "iphone" : "dubai");
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-[#0B3354] p-6 text-white">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#E8C98A]">Suas metas</p>
        <h2 className={`${SERIF} mt-1 text-3xl font-semibold`}>{s.titulo}</h2>
        <p className="mt-1 text-[#DCE6EE]">{s.texto}</p>
        <Progresso d={d} escuro />
        <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Dado rotulo="Vendas confirmadas" valor={numero(d.vendas)} />
          <Dado rotulo="Comissão dessas vendas" valor={formatarReais(d.comissaoCents)} />
          <Dado rotulo="Sua posição" valor={d.posicao ? `${d.posicao}º de ${numero(d.totalNoRanking)}` : "Sem vendas ainda"} />
        </dl>
        {s.acoes.length > 0 && !encerrada && d.afiliadoAtivo && (
          <div className="mt-5 flex flex-wrap gap-3">
            {s.acoes.map((a, i) => (
              <button key={a} type="button" onClick={() => acao(a)}
                className={`inline-flex min-h-12 items-center justify-center rounded-full px-6 text-[15px] font-semibold ${i === 0 ? "bg-[#E8C98A] text-[#0B3354] hover:bg-[#f0d6a2]" : "border border-white text-white hover:bg-white/10"}`}>
                {a === "escolher_iphone" && s.fase === "dubai_liberado" ? "Quero o iPhone" : ROTULO_ACAO[a]}
              </button>
            ))}
          </div>
        )}
        {continuar && s.fase === "iphone_garantido" && (
          <p role="status" className="mt-3 text-sm text-[#DCE6EE]">Combinado. Continue vendendo. Você pode escolher o iPhone a qualquer momento, desde que suas vendas confirmadas sigam em {d.metas.iphone} ou mais.</p>
        )}
        {s.acoes.length > 0 && !d.afiliadoAtivo && <p className="mt-4 text-sm text-[#E8C98A]">O resgate fica disponível quando o seu cadastro estiver ativo.</p>}
        {encerrada && !d.escolha && s.acoes.length > 0 && <p className="mt-4 text-sm text-[#E8C98A]">A campanha foi encerrada. Fale com a equipe para o resgate.</p>}
      </section>

      {d.escolha && <Escolha d={d} />}

      <section className={`${CARTAO} space-y-4`}>
        <h2 className={`${SERIF} text-2xl font-semibold text-[#0B3354]`}>Os prêmios</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Premio icone={Smartphone} titulo={`iPhone com ${numero(d.metas.iphone)} vendas`} linhas={[
            d.modeloIphone ? `Modelo: ${d.modeloIphone}, novo e lacrado.` : "Novo e lacrado.",
            `Entrega em até ${d.prazoEntregaDias} dias depois do encerramento da campanha.`,
          ]} />
          <Premio icone={Plane} titulo={`Dubai com ${numero(d.metas.dubai)} vendas`} linhas={[
            "Passagem individual, em classe econômica, com ida, volta e conexões incluídas.",
            "Sai do aeroporto comercial mais próximo da sua residência.",
          ]} />
        </div>
        <p className="text-sm text-[#5B6770]">Cada afiliado resgata um prêmio só. Quem passa de 300 escolhe entre os dois. Estornos e cancelamentos saem da contagem. Termina em {dataBR(d.periodo.fim)}. <Link href="/afiliados/campanha" className="font-semibold text-[#23686C] underline">Ler o regulamento</Link>.</p>
      </section>

      <section className={`${CARTAO} space-y-3`}>
        <h2 className={`${SERIF} flex items-center gap-2 text-2xl font-semibold text-[#0B3354]`}><Trophy className="h-6 w-6 text-[#B88A2A]" aria-hidden />Top 10 do Brasil</h2>
        {d.top10.length === 0 ? (
          <p className="text-sm text-[#5B6770]">Ninguém tem vendas confirmadas ainda. A primeira posição está livre.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b border-[#E3DDD3] text-[#5B6770]"><th scope="col" className="py-2 pr-3 font-medium">Posição</th><th scope="col" className="py-2 pr-3 font-medium">Afiliado</th><th scope="col" className="py-2 text-right font-medium">Vendas confirmadas</th></tr></thead>
              <tbody>
                {d.top10.map((r) => (
                  <tr key={r.posicao} className={`border-b border-[#E3DDD3] last:border-0 ${r.voce ? "bg-[#E6EFEE] font-semibold" : ""}`}>
                    <td className="py-2.5 pr-3">{r.posicao}º</td>
                    <td className="py-2.5 pr-3">{r.nome}{r.voce && " (você)"}</td>
                    <td className="py-2.5 text-right">{numero(r.vendas)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {d.posicao && d.posicao > 10 && <p className="text-sm text-[#5B6770]">Você está em {d.posicao}º lugar, com {numero(d.vendas)} vendas confirmadas.</p>}
        <p className="text-xs text-[#5B6770]">O ranking mostra só o primeiro nome e a inicial do sobrenome. Empate: vence quem completou o total primeiro.</p>
      </section>

      <section className={`${CARTAO} space-y-3`}>
        <h2 className={`${SERIF} text-2xl font-semibold text-[#0B3354]`}>{d.vagasEquipe === 1 ? "Vaga" : `${d.vagasEquipe} vagas`} na equipe da Shadia</h2>
        <p className="text-sm text-[#5B6770]">Ao fim dos 12 meses, os primeiros colocados elegíveis podem ser selecionados para integrar a equipe, com remuneração de acordo com o desempenho. Critérios:</p>
        <ul className="space-y-1.5 text-sm">
          {d.criteriosEquipe.map((c) => <li key={c} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#23686C]" aria-hidden />{c}</li>)}
        </ul>
        <p className="text-sm text-[#5B6770]">Atingir 200 ou 300 vendas garante o prêmio correspondente, em qualquer posição do ranking.</p>
      </section>

      {escolhendo && <Confirmar d={d} tipo={escolhendo} aoFechar={() => setEscolhendo(null)} />}
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="rounded-xl bg-white/10 p-3">
      <dt className="text-xs text-[#DCE6EE]">{rotulo}</dt>
      <dd className={`${SERIF} text-2xl font-bold text-[#E8C98A]`}>{valor}</dd>
    </div>
  );
}

function Premio({ icone: Icone, titulo, linhas }: { icone: typeof Plane; titulo: string; linhas: string[] }) {
  return (
    <div className="rounded-xl border border-[#E3DDD3] p-4">
      <Icone className="h-7 w-7 text-[#23686C]" strokeWidth={1.5} aria-hidden />
      <p className="mt-2 font-semibold">{titulo}</p>
      <ul className="mt-1 space-y-1 text-sm text-[#5B6770]">{linhas.map((l) => <li key={l}>{l}</li>)}</ul>
    </div>
  );
}

function Escolha({ d }: { d: Ligada }) {
  const e = d.escolha!;
  return (
    <section className={`${CARTAO} space-y-2`} role="status">
      <h2 className={`${SERIF} text-2xl font-semibold text-[#0B3354]`}>Seu prêmio: {ROTULO_PREMIO[e.tipo]}</h2>
      <p className="text-sm">Situação: <strong>{ROTULO_STATUS_ESCOLHA[e.status]}</strong>. Escolhido em {dataBR(e.escolhidoEm)}.</p>
      {e.nota && <p className="text-sm text-[#5B6770]">{e.nota}</p>}
      {!e.metaMantida && e.status !== "cancelado" && e.status !== "entregue" && (
        <p className="rounded-xl bg-[#FBF3E4] p-3 text-sm font-medium text-[#8A5A12]">
          Atenção: estornos ou cancelamentos baixaram suas vendas confirmadas para {numero(d.vendas)}, abaixo da meta de {numero(e.tipo === "iphone" ? d.metas.iphone : d.metas.dubai)}. A equipe só confirma o prêmio com a meta batida.
        </p>
      )}
    </section>
  );
}

function Confirmar({ d, tipo, aoFechar }: { d: Ligada; tipo: TipoPremio; aoFechar: () => void }) {
  const utils = trpc.useUtils();
  const [li, setLi] = useState(false);
  const m = trpc.afiliados.escolherPremio.useMutation({
    onSuccess: () => { toast.success("Prêmio registrado."); utils.afiliados.campanha.invalidate(); aoFechar(); },
    onError: (e) => { toast.error(e.message); utils.afiliados.campanha.invalidate(); },
  });
  const nome = tipo === "iphone" ? "o iPhone" : "a passagem para Dubai";
  return (
    <Dialog open onOpenChange={(o) => !o && !m.isPending && aoFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Confirmar: {tipo === "iphone" ? "Quero o iPhone" : "Quero a passagem para Dubai"}</DialogTitle>
          <DialogDescription>Leia as regras antes de confirmar. Depois da confirmação, a escolha não muda.</DialogDescription>
        </DialogHeader>
        <ul className="space-y-2 text-sm">
          {d.regrasDoResgate[tipo].map((r) => <li key={r} className="flex items-start gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-[#23686C]" aria-hidden />{r}</li>)}
        </ul>
        <label className="flex min-h-11 items-start gap-3 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#23686C]" checked={li} onChange={(e) => setLi(e.target.checked)} />
          <span>Li as regras, entendi que resgato um prêmio só e escolho {nome}.</span>
        </label>
        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" className={BOTAO_CLARO} onClick={aoFechar} disabled={m.isPending}>Voltar</button>
          <button type="button" className={tipo === "iphone" ? BOTAO_CHEIO : BOTAO_VERDE} disabled={!li || m.isPending}
            onClick={() => m.mutate({ tipo, confirmou: true, regrasVersao: d.regrasVersao })}>
            {m.isPending ? "Registrando…" : "Confirmar escolha"}
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
