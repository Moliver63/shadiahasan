/** /afiliados — apresentação do programa, simulador e cadastro. */
import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Check, Gift, Link2, Megaphone, Plane, Smartphone, Trophy, UserRound, Wallet } from "lucide-react";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { SEOHead } from "@/components/SEOHead";
import { trackLead } from "@/components/Analytics";
import { atribuicaoAtual } from "@/lib/metaAttribution";
import { BOTAO, BOTAO_CHEIO, BOTAO_CLARO, BOTAO_VERDE, Cabecalho, CAMPO, Carregando, CARTAO, dataBR, Falha, Fonte, SERIF, Vazio } from "@/components/afiliados/marca";
import { formatarReais } from "@shared/comercial";
import { valorDaComissao } from "@shared/afiliados";
import { isValidCpfCnpj, onlyDigits } from "@shared/br-document";
import { BRINDE_AFILIADO } from "@shared/brindeAfiliado";

const H2 = `${SERIF} text-3xl font-semibold text-[#0B3354] md:text-[40px]`;

export default function Afiliados() {
  const { user } = useAuth();
  const { data, isLoading, error, refetch } = trpc.afiliados.publico.useQuery();
  const admin = user?.role === "admin" || user?.role === "superadmin";

  // Chegada por /afiliados#cadastro (volta do login): a seção só existe depois de carregar
  useEffect(() => {
    if (data && window.location.hash) document.querySelector(window.location.hash)?.scrollIntoView();
  }, [data]);

  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#24303A]">
      <Fonte />
      <SEOHead title="Programa de afiliados" description="Para quem cria conteúdo ou já divulga produtos digitais: indique os cursos de autoconhecimento da psicóloga Shadia Hasan e receba 20% por venda válida." noindex={!data?.ligado} />
      <Cabecalho>
        {data && (data.ligado || admin) && (
          <>
            <a href="#como" className="py-2 hover:underline">Como funciona</a>
            <a href="#cursos" className="py-2 hover:underline">Cursos</a>
            <a href="#duvidas" className="py-2 hover:underline">Dúvidas</a>
          </>
        )}
        <Link href={user ? "/afiliados/painel" : "/login?next=%2Fafiliados%2Fpainel"} className={`${BOTAO_CLARO} min-h-11`}>Já sou afiliado</Link>
      </Cabecalho>

      {isLoading ? <Carregando /> : error || !data ? <Falha aoTentar={() => refetch()} /> : !data.ligado && !admin ? (
        <main className="px-[6%] py-24 text-center">
          <h1 className={`${H2} mx-auto max-w-xl`}>O programa de afiliados está em preparação</h1>
          <p className="mx-auto mt-4 max-w-md text-[#5B6770]">As inscrições ainda não foram abertas. Enquanto isso, conheça os cursos.</p>
          <a href="/cursos" className={`${BOTAO_CHEIO} mt-8`}>Ver os cursos</a>
        </main>
      ) : (
        <Conteudo data={data} />
      )}

      <footer className="flex flex-wrap justify-center gap-x-6 gap-y-2 px-[6%] py-8 text-sm text-[#5B6770]">
        <span>Shadia Hasan, psicóloga CRP 12/27052</span>
        <Link href="/afiliados/termos" className="underline">Termos do programa</Link>
        <Link href="/privacy" className="underline">Privacidade</Link>
        <Link href="/contact" className="underline">Contato</Link>
      </footer>
    </div>
  );
}

type Publico = inferRouterOutputs<AppRouter>["afiliados"]["publico"];

type CampanhaAberta = Extract<Publico["campanha"], { ligada: true }>;

const POR_EXTENSO = ["zero", "uma", "duas", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez"];
const numeroPorExtenso = (n: number) => POR_EXTENSO[n] ?? String(n);

function Conteudo({ data }: { data: Publico }) {
  const camp = data.campanha.ligada ? data.campanha : null;
  const pct = data.percentual;
  const minimo = formatarReais(data.saqueMinimoCents);
  const passos = [
    { icone: UserRound, titulo: "Cadastro e aprovação", texto: data.aprovacao === "manual" ? "O cadastro é gratuito. A equipe confere seus dados e, se estiver tudo certo, libera o seu link. Você não precisa enviar documentos para ser aprovado." : "Faça o cadastro gratuito. Com o e-mail confirmado, o link é liberado na hora." },
    { icone: Link2, titulo: "Link individual", texto: "Você recebe um link só seu, que identifica as vendas indicadas por você." },
    { icone: Megaphone, titulo: "Divulgação", texto: "Indique os cursos para o seu público, com textos próprios, identificando o conteúdo como publicidade." },
    { icone: Wallet, titulo: "Comissão por venda válida", texto: `Você recebe ${pct}% do valor pago em cada venda válida. A comissão é liberada ${data.diasLiberacao} dias após o pagamento e o saque sai por Pix a partir de ${minimo}. Para receber, envie CNH ou RG, CPF e comprovante de endereço e deixe a chave Pix no seu CPF. Sem isso o pagamento fica retido e o saldo segue guardado para o ciclo seguinte.` },
  ];
  // Exemplo com o curso de menor preço da lista, no preço e na comissão que o servidor já devolve
  const exemplo = data.cursos.reduce<Publico["cursos"][number] | undefined>((menor, c) => (!menor || c.priceCents < menor.priceCents ? c : menor), undefined);
  // Vendas desse curso para chegar ao saque mínimo (R$ 11,40 e R$ 50 → 5 vendas)
  const vendasParaSaque = exemplo && exemplo.comissaoCents > 0 ? Math.ceil(data.saqueMinimoCents / exemplo.comissaoCents) : 0;
  const beneficios = ["Cadastro gratuito", `Comissão de ${pct}% por venda`, "Links exclusivos e rastreáveis", "Acompanhamento de resultados", "Divulgação nas suas redes, com textos próprios", "Transparência nas comissões e pagamentos"];
  const duvidas: Array<[string, string]> = [
    ["Como faço o cadastro?", `É gratuito. Entre com sua conta do site (ou crie uma), informe nome, WhatsApp e CPF ou CNPJ e aceite os termos. ${data.aprovacao === "manual" ? "A equipe analisa e avisa por e-mail quando o link for liberado. Os documentos não são necessários para a aprovação, mas são obrigatórios para receber a comissão." : "Com o e-mail confirmado, os links são liberados na hora."}`],
    ["Como recebo a comissão?", `A comissão acumula desde a primeira venda válida, mas só é paga depois que você enviar CNH ou RG, CPF e comprovante de endereço e a equipe aprovar os documentos. A chave Pix precisa estar no seu CPF. Se for outra chave, a equipe confirma que ela é sua antes de pagar. Enquanto faltar algo, o pagamento fica retido e o saldo é mantido para o ciclo seguinte. Nada se perde. O painel mostra o status de cada documento.`],
    ["Como posso divulgar?", "Nas suas redes, com textos próprios. Identifique o conteúdo como publicidade. Não é permitido prometer resultado terapêutico, anunciar em busca usando o nome da Shadia ou enviar mensagens não solicitadas."],
    ["Quanto posso ganhar?", `Depende de quantas vendas válidas saírem do seu link. Você recebe ${pct}% do valor pago em cada uma e não há limite de comissão, então o total acompanha o número de vendas. Não garantimos ganhos. Descontos, cancelamentos e reembolsos alteram ou cancelam a comissão.`],
    ["Como a venda é identificada?", `Pelo seu link. Vale o último link de afiliado clicado nos ${data.janelaDias} dias anteriores à compra, no mesmo navegador. Se a pessoa não aceitar os cookies de análise, a indicação vale apenas durante a visita.`],
    ["Quando a comissão é liberada?", `${data.diasLiberacao} dias depois da confirmação do pagamento. No cartão, também é preciso que o valor já tenha sido recebido.`],
    ["E se houver cancelamento ou reembolso?", "A comissão é cancelada. Se já tiver sido paga, o valor é descontado das próximas. No reembolso parcial, a comissão diminui na mesma proporção."],
    ["Como recebo?", `Por Pix, até o dia ${data.diaPagamento} de cada mês, quando você tiver pelo menos ${minimo} liberados. Você pede o saque no painel e informa a chave Pix nesse momento.${exemplo && vendasParaSaque > 1 ? ` Exemplo: no curso ${exemplo.title}, ${vendasParaSaque} vendas válidas somam ${formatarReais(exemplo.comissaoCents * vendasParaSaque)}.` : ""}`],
    ...(camp ? ([
      ["Como conta a venda para a meta?", "Cada pedido pago e confirmado pelo seu link conta uma vez, depois que a comissão é liberada. Cancelamento e estorno tiram a venda da contagem."],
      ["Posso ganhar o iPhone e a viagem?", "Não. Cada afiliado resgata um prêmio só. Com 300 vendas você escolhe entre o iPhone e a passagem para Dubai."],
      ["E se eu chegar a 200 e quiser continuar?", "Você pode seguir vendendo para a meta de Dubai sem escolher agora. Enquanto você não resgatar outro prêmio, o iPhone continua disponível, desde que suas vendas confirmadas sigam em 200 ou mais."],
      ["Quem entra nas vagas da equipe?", "Os primeiros colocados elegíveis ao fim dos 12 meses podem ser selecionados. Os critérios e o desempate estão no regulamento."],
    ] as Array<[string, string]>) : []),
    ["Quais são as regras?", "Não há comissão por indicar outros afiliados nem por compras próprias. Cadastros podem ser suspensos em caso de fraude ou divulgação irregular."],
  ];
  return (
    <main>
      {!data.ligado && (
        <p className="bg-[#FBF3E4] px-[6%] py-3 text-center text-sm font-medium text-[#8A5A12]">Prévia visível só para a equipe. O programa está desligado.</p>
      )}
      <section className="grid bg-[#0B3354] text-white lg:grid-cols-[1.1fr_1fr]">
        <div className="flex min-w-0 flex-col justify-center gap-6 px-[6%] py-14 md:py-20">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E8C98A]">{camp ? "Campanha nacional de 12 meses" : "Programa de afiliados"}</p>
          {camp ? (
            <>
              <h1 className={`${SERIF} text-balance text-4xl font-semibold leading-[1.1] md:text-[54px]`}>Venda os cursos da Shadia Hasan, ganhe {pct}% de comissão e concorra a {camp.vagasEquipe === 1 ? "a vaga" : `uma das ${numeroPorExtenso(camp.vagasEquipe)} vagas`} na equipe.</h1>
              <p className="max-w-xl text-lg text-[#DCE6EE]">Com {camp.metas.iphone} vendas confirmadas, você garante o iPhone do ano. Com {camp.metas.dubai}, pode escolher entre o iPhone e uma passagem de ida e volta para Dubai.</p>
              <p className="max-w-xl text-sm text-[#DCE6EE]">Cadastro gratuito{data.aprovacao === "manual" ? ", com análise antes da liberação do link" : ""}. Os ganhos dependem das suas vendas. <Link href="/afiliados/campanha" className="font-semibold text-[#E8C98A] underline">Ler o regulamento</Link>.</p>
            </>
          ) : (
            <>
              <h1 className={`${SERIF} text-balance text-4xl font-semibold leading-[1.1] md:text-[54px]`}>Indique cursos de autoconhecimento para quem já acompanha você</h1>
              <p className="max-w-xl text-lg text-[#DCE6EE]">Para quem cria conteúdo ou já divulga produtos digitais para um público interessado em autoconhecimento e desenvolvimento pessoal. Você indica os {data.cursos.length > 0 ? `${data.cursos.length} ` : ""}cursos online da psicóloga Shadia Hasan com o seu link e recebe {pct}% do valor pago em cada venda válida.</p>
              <p className="max-w-xl text-sm text-[#DCE6EE]">Cadastro gratuito{data.aprovacao === "manual" ? ", com análise antes da liberação do link" : ""}. Saque por Pix a partir de {minimo}. Os ganhos dependem das suas vendas.</p>
            </>
          )}
          <Presente />
          <div className="flex flex-wrap gap-3">
            <a href="#cadastro" className={`${BOTAO} bg-[#E8C98A] font-bold text-[#0B3354] hover:bg-[#f0d6a2]`}>Quero ser afiliado</a>
            <Link href="/afiliados/painel" className={`${BOTAO} border border-white text-white hover:bg-white/10`}>Já sou afiliado</Link>
          </div>
          <div className="flex flex-wrap items-center gap-5 border-t border-[#3A5B78] pt-5">
            <span className={`${SERIF} text-7xl font-bold leading-none text-[#E8C98A]`}>{pct}%</span>
            <span className="max-w-[18rem] text-[#DCE6EE]">de comissão sobre o valor pago em cada venda válida.</span>
          </div>
        </div>
        <img src="/midia/cursos/topo.jpg" alt="Shadia Hasan" className="max-h-[680px] min-h-full w-full min-w-0 object-cover object-[60%_15%]" />
      </section>

      {camp && <Campanha camp={camp} />}

      <section id="como" className="flex flex-col gap-8 px-[6%] py-16">
        <h2 className={H2}>Como funciona</h2>
        <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {passos.map((p, i) => (
            <li key={p.texto} className={`${CARTAO} flex flex-col gap-3`}>
              <p.icone className="h-8 w-8 text-[#23686C]" strokeWidth={1.5} aria-hidden />
              <strong>{i + 1}. {p.titulo}</strong>
              <span className="text-sm text-[#5B6770]">{p.texto}</span>
            </li>
          ))}
        </ol>
        {exemplo && (
          <p className="rounded-2xl border border-[#23686C]/30 bg-white px-6 py-4">
            <strong>Exemplo:</strong> {exemplo.title} custa {formatarReais(exemplo.priceCents)}. Cada venda válida paga sem desconto gera {formatarReais(exemplo.comissaoCents)} de comissão ({pct}%).{vendasParaSaque > 1 && <> Com {vendasParaSaque} vendas você soma {formatarReais(exemplo.comissaoCents * vendasParaSaque)} e passa do saque mínimo de {minimo}.</>} Descontos, cancelamentos e reembolsos mudam ou cancelam o valor.
          </p>
        )}
        <ul className="grid gap-x-6 gap-y-3 rounded-2xl bg-[#E6EFEE] p-6 sm:grid-cols-2 lg:grid-cols-3">
          {beneficios.map((b) => (
            <li key={b} className="flex items-start gap-2"><Check className="mt-1 h-4 w-4 shrink-0 text-[#23686C]" aria-hidden />{b}.</li>
          ))}
        </ul>
      </section>

      <section id="cursos" className="flex flex-col gap-8 bg-white px-[6%] py-16">
        <h2 className={H2}>Cursos para divulgar</h2>
        {data.cursos.length === 0 ? <Vazio>Nenhum curso disponível para divulgação no momento.</Vazio> : (
          <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {data.cursos.map((c) => (
              <article key={c.id} className="flex flex-col overflow-hidden rounded-2xl border border-[#E3DDD3]">
                {c.coverUrl && <img src={c.coverUrl} alt={`Capa do curso ${c.title}`} loading="lazy" className="aspect-square w-full bg-[#F5F2EC] object-contain" />}
                <div className="flex flex-1 flex-col gap-3 p-5">
                  <h3 className={`${SERIF} text-2xl font-semibold leading-tight text-[#0B3354]`}>{c.title}</h3>
                  <p className="line-clamp-4 flex-1 text-sm text-[#5B6770]">{c.headline || c.description}</p>
                  <p className="flex justify-between text-sm"><span>Preço do curso</span><strong>{formatarReais(c.priceCents)}</strong></p>
                  <p className="flex items-center justify-between rounded-xl bg-[#E6EFEE] px-3 py-2.5 text-sm"><span>Sua comissão</span><strong className="text-lg text-[#0B3354]">{formatarReais(c.comissaoCents)}</strong></p>
                  <a href="#cadastro" className={BOTAO_CHEIO}>Começar a divulgar</a>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {data.cursos.length > 0 && <Simulador cursos={data.cursos} pct={pct} />}

      <section id="duvidas" className="bg-white px-[6%] py-16">
        <h2 className={`${H2} mb-4`}>Perguntas frequentes</h2>
        <div className="max-w-3xl">
          {duvidas.map(([p, r]) => (
            <details key={p} className="border-b border-[#E3DDD3]">
              <summary className="flex min-h-12 cursor-pointer items-center py-3 font-semibold">{p}</summary>
              <p className="pb-4 text-[#5B6770]">{r}</p>
            </details>
          ))}
        </div>
      </section>

      <Cadastro ligado={data.ligado} />
    </main>
  );
}

function Campanha({ camp }: { camp: CampanhaAberta }) {
  const cartoes = [
    { icone: Smartphone, titulo: `${camp.metas.iphone} vendas`, destaque: "iPhone do ano", texto: `Novo e lacrado${camp.modeloIphone ? `, ${camp.modeloIphone}` : ""}. Entrega em até ${camp.prazoEntregaDias} dias depois do encerramento da campanha.` },
    { icone: Plane, titulo: `${camp.metas.dubai} vendas`, destaque: "iPhone ou Dubai", texto: "Passagem individual, em classe econômica, com ida, volta e conexões incluídas, saindo do aeroporto comercial mais próximo da sua casa. Você escolhe um prêmio só." },
    { icone: Trophy, titulo: "Top do Brasil", destaque: `${camp.vagasEquipe === 1 ? "1 vaga" : `${camp.vagasEquipe} vagas`} na equipe`, texto: "Ao fim dos 12 meses, os primeiros colocados elegíveis podem ser selecionados para integrar a equipe, com remuneração de acordo com o desempenho." },
  ];
  return (
    <section id="campanha" className="flex flex-col gap-8 bg-[#F5F2EC] px-[6%] py-16">
      <h2 className={H2}>Como ganhar na campanha</h2>
      <div className="grid gap-5 md:grid-cols-3">
        {cartoes.map((c) => (
          <article key={c.titulo} className={`${CARTAO} flex flex-col gap-2`}>
            <c.icone className="h-9 w-9 text-[#23686C]" strokeWidth={1.5} aria-hidden />
            <p className="text-sm font-semibold text-[#5B6770]">{c.titulo}</p>
            <h3 className={`${SERIF} text-3xl font-semibold leading-tight text-[#0B3354]`}>{c.destaque}</h3>
            <p className="text-sm text-[#5B6770]">{c.texto}</p>
          </article>
        ))}
      </div>
      <ul className="grid gap-x-6 gap-y-3 rounded-2xl bg-[#E6EFEE] p-6 sm:grid-cols-2">
        {[
          "Conta cada pedido pago e confirmado, uma vez. Estornos e cancelamentos saem da conta.",
          "Quem chega a 200 ou 300 vendas recebe o prêmio em qualquer posição do ranking.",
          `A campanha termina em ${dataBR(camp.fim)}. O painel mostra suas vendas, sua comissão e o Top 10.`,
          "Empate no ranking: vence quem completou o total primeiro.",
        ].map((t) => <li key={t} className="flex items-start gap-2"><Check className="mt-1 h-4 w-4 shrink-0 text-[#23686C]" aria-hidden />{t}</li>)}
      </ul>
      <p className="text-sm text-[#5B6770]">Os prêmios são pessoais e não são trocados por dinheiro. Leia o <Link href="/afiliados/campanha" className="font-semibold text-[#23686C] underline">regulamento completo</Link>.</p>
    </section>
  );
}

function Simulador({ cursos, pct }: { cursos: Publico["cursos"]; pct: number }) {
  const [id, setId] = useState(cursos[0].id);
  const [qtd, setQtd] = useState("5");
  const c = cursos.find((x) => x.id === id) ?? cursos[0];
  const n = Math.min(1000, Math.max(0, Math.floor(Number(qtd) || 0)));
  const unidade = valorDaComissao(c.priceCents, pct);
  return (
    <section className="flex flex-wrap gap-10 bg-[#E6EFEE] px-[6%] py-16">
      <div className="flex flex-[1_1_300px] flex-col gap-3">
        <h2 className={H2}>Simulador de comissão</h2>
        <p>Escolha um curso e informe quantas vendas você imagina fazer. A comissão não tem limite e cresce a cada venda válida.</p>
        <label className="font-semibold" htmlFor="sim-curso">Curso</label>
        <select id="sim-curso" className={CAMPO} value={id} onChange={(e) => setId(Number(e.target.value))}>
          {cursos.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
        </select>
        <label className="font-semibold" htmlFor="sim-qtd">Quantidade estimada de vendas</label>
        <input id="sim-qtd" className={CAMPO} type="number" inputMode="numeric" min={0} max={1000} value={qtd} onChange={(e) => setQtd(e.target.value)} />
      </div>
      <div className="flex flex-[1_1_300px] flex-col justify-center gap-2 rounded-3xl bg-[#0B3354] p-8 text-white">
        <p className="text-[#DCE6EE]">Comissão simulada</p>
        <p aria-live="polite" className={`${SERIF} text-5xl font-bold text-[#E8C98A] md:text-6xl`}>{formatarReais(unidade * n)}</p>
        <p className="text-[#DCE6EE]">{n} {n === 1 ? "venda" : "vendas"} × {formatarReais(unidade)} ({pct}% de {formatarReais(c.priceCents)})</p>
        <p className="mt-3 text-sm text-[#DCE6EE]">Isto é uma simulação e não garante ganhos. Descontos mudam o valor pago, e cancelamentos ou reembolsos não geram comissão.</p>
      </div>
    </section>
  );
}

function Cadastro({ ligado }: { ligado: boolean }) {
  const { user, loading } = useAuth();
  const utils = trpc.useUtils();
  const eu = trpc.afiliados.eu.useQuery(undefined, { enabled: !!user });
  const cadastrar = trpc.afiliados.cadastrar.useMutation({
    onSuccess: () => {
      trackLead("afiliado-cadastro");
      utils.afiliados.eu.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });
  const [nome, setNome] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [documento, setDocumento] = useState("");
  const [redes, setRedes] = useState("");
  const [aceito, setAceito] = useState(false);
  const [erro, setErro] = useState("");
  useEffect(() => { if (user?.name) setNome((n) => n || user.name || ""); }, [user?.name]);

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const d = onlyDigits(documento);
    if (nome.trim().split(/\s+/).length < 2) return setErro("Digite nome e sobrenome.");
    if (onlyDigits(whatsapp).length < 10) return setErro("Informe o WhatsApp com DDD.");
    if (!isValidCpfCnpj(d)) return setErro("CPF/CNPJ inválido. Confira os números.");
    if (!aceito) return setErro("É preciso aceitar os termos e a política de privacidade.");
    setErro("");
    const { utmSource, utmMedium, utmCampaign, utmContent } = atribuicaoAtual();
    const origem = [utmSource, utmMedium, utmCampaign, utmContent].filter(Boolean).join(" / ").slice(0, 191) || undefined;
    cadastrar.mutate({ nome, whatsapp, documento: d, redes: redes || undefined, aceitouTermos: true, origem });
  };

  const caixa = "flex-[2_1_360px] rounded-3xl bg-white p-6 text-[#24303A] md:p-8";
  return (
    <section id="cadastro" className="flex flex-wrap gap-10 bg-[#0B3354] px-[6%] py-16 text-white">
      <div className="flex flex-[1_1_280px] flex-col gap-4">
        <img src="/logo-site-white.png" alt="" width={640} height={523} className="w-32 sm:w-40" />
        <h2 className={`${SERIF} text-3xl font-semibold leading-tight md:text-[40px]`}>Faça seu cadastro de afiliado</h2>
        <p className="text-[#DCE6EE]">O cadastro usa a sua conta do site. Para receber comissão, o painel pede depois CNH ou RG, CPF e comprovante de endereço, e a chave Pix no seu CPF. Eles não são necessários para a aprovação do cadastro.</p>
        <Presente />
      </div>
      {loading || (user && eu.isLoading) ? (
        <div className={caixa}><Carregando /></div>
      ) : !user ? (
        <div className={`${caixa} flex flex-col justify-center gap-4`}>
          <p className="text-lg font-semibold">Primeiro, entre na sua conta.</p>
          <div className="flex flex-wrap gap-3">
            <Link href="/login?next=%2Fafiliados%23cadastro" className={BOTAO_VERDE}>Já tenho conta</Link>
            <Link href="/signup" className={BOTAO_CLARO}>Criar conta gratuita</Link>
          </div>
          <p className="text-sm text-[#5B6770]">Criou a conta agora? Confirme o e-mail, entre e volte a esta página.</p>
        </div>
      ) : eu.error ? (
        <div className={caixa}><Falha aoTentar={() => eu.refetch()} /></div>
      ) : eu.data ? (
        <div className={`${caixa} flex flex-col justify-center gap-4`} role="status">
          <p className="text-lg font-semibold">
            {eu.data.status === "pendente" ? `Cadastro recebido. Você será avisado por e-mail quando for aprovado. Para receber comissão, envie seus documentos pelo painel.${BRINDE_AFILIADO.ativo ? " Seu presente é liberado assim que os documentos chegam." : ""}` : eu.data.status === "ativo" ? "Seu cadastro está ativo." : "Seu cadastro não está ativo no momento."}
          </p>
          <div className="flex flex-wrap gap-3">
            {eu.data.status === "pendente" && <Link href="/afiliados/painel#documentos" className={BOTAO_VERDE}>Enviar documentos</Link>}
            <Link href="/afiliados/painel" className={eu.data.status === "pendente" ? BOTAO_CLARO : BOTAO_VERDE}>Abrir meu painel</Link>
          </div>
        </div>
      ) : (
        <form onSubmit={enviar} noValidate className={`${caixa} grid content-start gap-4 sm:grid-cols-2`}>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">Nome completo<input className={CAMPO} autoComplete="name" value={nome} onChange={(e) => setNome(e.target.value)} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">E-mail da conta<input className={`${CAMPO} bg-[#F5F2EC]`} value={user.email ?? ""} readOnly /></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">WhatsApp com DDD<input className={CAMPO} type="tel" autoComplete="tel" value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">CPF ou CNPJ<input className={CAMPO} inputMode="numeric" value={documento} onChange={(e) => setDocumento(e.target.value)} /></label>
          <label className="flex flex-col gap-1.5 text-sm font-semibold sm:col-span-2">Redes sociais onde pretende divulgar (opcional)<input className={CAMPO} maxLength={500} value={redes} onChange={(e) => setRedes(e.target.value)} /></label>
          <label className="flex min-h-11 items-start gap-3 text-sm sm:col-span-2">
            <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[#23686C]" checked={aceito} onChange={(e) => setAceito(e.target.checked)} />
            <span>Li e aceito os <Link href="/afiliados/termos" className="font-semibold text-[#23686C] underline">termos do programa de afiliados</Link> e a <Link href="/privacy" className="font-semibold text-[#23686C] underline">política de privacidade</Link>.</span>
          </label>
          {erro && <p role="alert" className="text-sm font-medium text-[#8C2F22] sm:col-span-2">{erro}</p>}
          <button type="submit" className={`${BOTAO_VERDE} sm:col-span-2`} disabled={cadastrar.isPending || !ligado}>
            {cadastrar.isPending ? "Enviando…" : ligado ? "Enviar cadastro" : "Inscrições fechadas"}
          </button>
        </form>
      )}
    </section>
  );
}

/** Presente de cadastro (shared/brindeAfiliado.ts). Aparece no topo e ao lado do formulário. */
function Presente() {
  if (!BRINDE_AFILIADO.ativo) return null;
  return (
    <div className="flex max-w-xl items-start gap-3 rounded-2xl border border-[#E8C98A]/60 bg-[#E8C98A]/10 p-4 text-[#F5ECD9]">
      <Gift className="mt-0.5 h-5 w-5 shrink-0 text-[#E8C98A]" aria-hidden="true" />
      <div className="flex flex-col gap-1">
        <p className="font-semibold leading-snug text-[#E8C98A]">{BRINDE_AFILIADO.chamada}</p>
        <p className="text-sm leading-relaxed">É de graça. O áudio fica liberado na sua Minha Área assim que você concluir o cadastro e enviar seus documentos.</p>
      </div>
    </div>
  );
}
