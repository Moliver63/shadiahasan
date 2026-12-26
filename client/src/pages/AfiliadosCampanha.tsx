/** /afiliados/campanha — regulamento da campanha de 12 meses. MINUTA: precisa de revisão jurídica antes de abrir a campanha. */
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { SEOHead } from "@/components/SEOHead";
import { Cabecalho, Carregando, dataBR, Falha, Fonte, SERIF } from "@/components/afiliados/marca";
import { CONFIG_CAMPANHA_PADRAO, CRITERIOS_EQUIPE, VERSAO_REGULAMENTO_CAMPANHA } from "@shared/campanhaAfiliados";

export default function AfiliadosCampanha() {
  const { data, isLoading, error, refetch } = trpc.afiliados.publico.useQuery();
  const c = data?.campanha;
  const aberta = !!c && c.ligada;
  const metaIphone = aberta ? c.metas.iphone : CONFIG_CAMPANHA_PADRAO.metaIphone;
  const metaDubai = aberta ? c.metas.dubai : CONFIG_CAMPANHA_PADRAO.metaDubai;
  const vagas = aberta ? c.vagasEquipe : CONFIG_CAMPANHA_PADRAO.vagasEquipe;
  const prazo = aberta ? c.prazoEntregaDias : CONFIG_CAMPANHA_PADRAO.prazoEntregaDias;
  const modelo = aberta && c.modeloIphone ? c.modeloIphone : "[modelo exato, definido no início da campanha]";
  const fim = aberta ? dataBR(c.fim) : "[12 meses depois da abertura]";
  const versao = VERSAO_REGULAMENTO_CAMPANHA.replace("-rascunho", "").split("-").reverse().join("/");

  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#24303A]">
      <Fonte />
      <SEOHead title="Regulamento da campanha de afiliados" description="Regras da campanha nacional de 12 meses para afiliados: metas, prêmios, ranking e vagas na equipe." noindex />
      <Cabecalho><Link href="/afiliados" className="py-2 hover:underline">Voltar ao programa</Link></Cabecalho>
      {isLoading ? <Carregando /> : error || !data ? <Falha aoTentar={() => refetch()} /> : (
        <main className="mx-auto my-10 max-w-3xl space-y-7 rounded-2xl border border-[#E3DDD3] bg-white p-6 leading-relaxed md:p-10">
          <div>
            <h1 className={`${SERIF} text-4xl font-semibold text-[#0B3354]`}>Regulamento da campanha nacional de afiliados</h1>
            <p className="mt-2 text-sm text-[#5B6770]">Versão de {versao}</p>
            {!aberta && <p className="mt-3 rounded-xl bg-[#FBF3E4] p-3 text-sm text-[#8A5A12]">Minuta em revisão. A campanha ainda não está aberta e o texto pode mudar até a abertura.</p>}
          </div>
          <Parte titulo="1. Quem realiza">Shadia Hasan [razão social, CNPJ e endereço da organizadora: preencher antes de abrir]. Esta campanha vale junto com os <Link href="/afiliados/termos" className="font-semibold text-[#23686C] underline">termos do programa de afiliados</Link>. Se houver conflito, vale este regulamento no que for sobre a campanha.</Parte>
          <Parte titulo="2. Quem pode participar">Afiliados maiores de 18 anos, residentes no Brasil, com cadastro ativo e documentos aceitos pela equipe. Participar é gratuito e não exige comprar nenhum curso. A conta pode ser aprovada sem documentos, mas, para receber comissão, é obrigatório ter enviado e aprovados CNH ou RG, CPF e comprovante de endereço, com a chave Pix no CPF do afiliado. Sem isso o pagamento fica retido e o saldo é mantido para o ciclo seguinte.</Parte>
          <Parte titulo="3. Período">A campanha dura 12 meses corridos, a contar da abertura. Término: {fim}. Só contam vendas pagas dentro desse período.</Parte>
          <Parte titulo="4. O que conta como venda confirmada">
            Cada pedido pago e confirmado, feito pelo seu link, conta uma vez. Só entra na contagem a venda que já teve a comissão liberada: pagamento confirmado, valor recebido (no cartão) e sem estorno durante o prazo de liberação. Cancelamento, estorno e contestação tiram a venda da contagem, mesmo depois de contada. Compras próprias e vendas fora das regras do programa não contam.
          </Parte>
          <Parte titulo="5. Metas e prêmios">
            Com {metaIphone} vendas confirmadas, o afiliado tem direito a um iPhone novo e lacrado, {modelo}. Com {metaDubai} vendas confirmadas, pode escolher entre o iPhone e uma passagem aérea individual para Dubai, em classe econômica, com ida, volta e conexões incluídas, saindo do aeroporto comercial mais próximo da residência do afiliado. Quem atinge a meta recebe o prêmio correspondente, em qualquer posição do ranking. Os prêmios são pessoais e não podem ser trocados por dinheiro.
          </Parte>
          <Parte titulo="6. Escolha e resgate">
            Cada afiliado resgata um prêmio só. A partir de {metaIphone} vendas, o painel mostra as opções “Escolher o iPhone” e “Continuar para a meta de {"Dubai"}”. A partir de {metaDubai}, mostra “Quero o iPhone” e “Quero a passagem para Dubai”. As regras são exibidas antes da confirmação, e a escolha confirmada não muda. A equipe confere a meta ao fim da campanha. Se estornos baixarem as vendas abaixo da meta, o prêmio não é entregue.
          </Parte>
          <Parte titulo="7. Entrega">
            O iPhone é entregue em até {prazo} dias depois do encerramento da campanha. Para a passagem, a equipe combina as datas com o afiliado. Visto, documentos de viagem, seguro, hospedagem e demais despesas da viagem são por conta do afiliado.
          </Parte>
          <Parte titulo="8. Ranking nacional">
            O ranking ordena os afiliados ativos pelo número de vendas confirmadas. O painel mostra o Top 10 e a posição de cada afiliado, com o primeiro nome e a inicial do sobrenome. Em caso de empate, vence quem completou o total primeiro, pela data e hora em que a última venda contada foi confirmada. Persistindo o empate, vale o cadastro mais antigo.
          </Parte>
          <Parte titulo={`9. ${vagas === 1 ? "Vaga" : `${vagas} vagas`} na equipe da Shadia Hasan`}>
            Ao final dos 12 meses, até {vagas === 3 ? "os três" : `os ${vagas}`} primeiros colocados elegíveis poderão ser selecionados para integrar a equipe, com remuneração de acordo com o desempenho. Para ser elegível:
            <ul className="mt-2 list-disc space-y-1 pl-5">{CRITERIOS_EQUIPE.map((x) => <li key={x}>{x}</li>)}</ul>
            Ser bem colocado dá o direito de ser considerado e não garante a contratação. Cargo, função e condições são combinados por escrito antes de qualquer vínculo.
          </Parte>
          <Parte titulo="10. Fraude e desclassificação">Autoindicação, vendas combinadas, spam, propaganda enganosa ou qualquer burla às regras levam à suspensão do cadastro e à perda de prêmios e vagas, com aviso por escrito e motivo.</Parte>
          <Parte titulo="11. Tributos">[A definir com o contador: incidência e responsável pelo recolhimento de tributos sobre os prêmios.]</Parte>
          <Parte titulo="12. Dados pessoais">Para entregar o prêmio, a equipe pode pedir endereço, documento e aeroporto de saída. Esses dados são usados só para isso e tratados conforme a <Link href="/privacy" className="font-semibold text-[#23686C] underline">política de privacidade</Link>.</Parte>
          <Parte titulo="13. Mudanças e contato">Mudanças no regulamento só valem para o futuro e são avisadas no painel. Dúvidas pela página de <Link href="/contact" className="font-semibold text-[#23686C] underline">contato</Link>.</Parte>
        </main>
      )}
    </div>
  );
}

function Parte({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className={`${SERIF} text-2xl font-semibold text-[#0B3354]`}>{titulo}</h2>
      <div className="mt-1.5 text-[#3C4852]">{children}</div>
    </section>
  );
}
