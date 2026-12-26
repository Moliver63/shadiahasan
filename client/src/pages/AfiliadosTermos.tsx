/** /afiliados/termos — regras de participação e uso de dados. MINUTA: precisa de revisão jurídica antes de ligar o programa. */
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { SEOHead } from "@/components/SEOHead";
import { Cabecalho, Carregando, Falha, Fonte, SERIF } from "@/components/afiliados/marca";
import { formatarReais } from "@shared/comercial";
import { dataDaVersao, VERSAO_TERMOS_AFILIADOS } from "@shared/afiliados";
import { DIAS_GUARDA_APOS_DECISAO, DIAS_GUARDA_SEM_DECISAO } from "@shared/afiliadosDocumentos";

export default function AfiliadosTermos() {
  const { data, isLoading, error, refetch } = trpc.afiliados.publico.useQuery();
  const versao = dataDaVersao(VERSAO_TERMOS_AFILIADOS);
  return (
    <div className="min-h-screen bg-[#F5F2EC] text-[#24303A]">
      <Fonte />
      <SEOHead title="Termos do programa de afiliados" description="Regras de participação, comissão, pagamento e uso de dados do programa de afiliados." noindex />
      <Cabecalho><Link href="/afiliados" className="py-2 hover:underline">Voltar ao programa</Link></Cabecalho>
      {isLoading ? <Carregando /> : error || !data ? <Falha aoTentar={() => refetch()} /> : (
        <main className="mx-auto my-10 max-w-3xl space-y-7 rounded-2xl border border-[#E3DDD3] bg-white p-6 leading-relaxed md:p-10">
          <div>
            <h1 className={`${SERIF} text-4xl font-semibold text-[#0B3354]`}>Termos do programa de afiliados</h1>
            <p className="mt-2 text-sm text-[#5B6770]">Versão de {versao}</p>
            {!data.ligado && <p className="mt-3 rounded-xl bg-[#FBF3E4] p-3 text-sm text-[#8A5A12]">Minuta em revisão. O programa ainda não está aberto.</p>}
          </div>
          <Parte titulo="1. Quem pode participar">Pessoas maiores de 18 anos ou empresas, com conta no site e CPF ou CNPJ válido. Cada documento tem um único cadastro. A equipe pode aprovar, recusar, suspender ou bloquear cadastros, informando o motivo.</Parte>
          <Parte titulo="2. Comissão">
            A comissão é de {data.percentual}% sobre o valor efetivamente pago pelo curso, depois de descontos e antes das tarifas de pagamento. Juros e multas não entram. Condições individuais diferentes são informadas no painel. Valem apenas os cursos listados como disponíveis para divulgação; assinaturas e aulas avulsas não geram comissão. Não existe comissão por recrutar afiliados.
          </Parte>
          <Parte titulo="3. Como a indicação é atribuída">
            Vale o último link de afiliado clicado nos {data.janelaDias} dias anteriores à criação da cobrança. A indicação é registrada quando a cobrança é criada e não muda depois. Sem aceite dos cookies de análise, ela vale somente durante a visita. Trocar de aparelho ou navegador, limpar os dados ou recarregar a página sem consentimento pode impedir a identificação.
          </Parte>
          <Parte titulo="4. Compras que não geram comissão">Compras do próprio afiliado (mesma conta, e-mail ou documento), vendas não pagas, canceladas, estornadas, contestadas ou obtidas em desacordo com estes termos.</Parte>
          <Parte titulo="5. Liberação, reembolso e contestação">
            A comissão nasce quando o pagamento é confirmado pelo processador. Fica disponível {data.diasLiberacao} dias depois e, no cartão, somente após o recebimento do valor. Reembolso ou contestação cancela a comissão; no reembolso parcial ela é reduzida. Se já tiver sido paga, o valor é descontado das próximas comissões.
          </Parte>
          <Parte titulo="6. Pagamento">
            O pagamento é feito por Pix, até o dia {data.diaPagamento} de cada mês, para pedidos feitos no painel com saldo mínimo de {formatarReais(data.saqueMinimoCents)}. A chave Pix precisa estar no CPF do próprio afiliado, o mesmo dos documentos enviados. Se a chave for o CPF, o sistema confere se é igual; se for outra chave (e-mail, telefone ou aleatória), a equipe confirma o titular antes de pagar. A conta pode ser aprovada sem documentos e a comissão acumula normalmente, mas, para receber, é obrigatório ter enviado e aprovados CNH ou RG, CPF e comprovante de endereço (cláusula 9). Enquanto faltar documento aprovado ou a chave Pix não estiver no seu CPF, o pagamento fica retido e o saldo é mantido para o ciclo seguinte, sem perda. Cada pessoa é responsável pelos tributos sobre o que recebe, e documento fiscal pode ser exigido conforme a legislação.
          </Parte>
          <Parte titulo="7. Divulgação responsável">
            Identifique o conteúdo como publicidade. É proibido: prometer cura, tratamento ou resultado terapêutico ou financeiro; apresentar os cursos como substitutos de psicoterapia; usar depoimentos inventados; enviar spam; comprar anúncios de busca com o nome Shadia Hasan ou o nome dos cursos; se passar pela Shadia ou por sua equipe; usar cupons ou materiais não autorizados.
          </Parte>
          <Parte titulo="8. Mudanças e encerramento">O percentual da comissão, o prazo de liberação, o dia de pagamento e o valor mínimo para saque podem mudar, para todos os afiliados, antigos e novos. A mudança vale somente para vendas feitas a partir da data e da hora em que ela entra em vigor, informadas em aviso no seu painel. Cada venda segue as regras válidas quando a cobrança foi criada, e comissões de vendas anteriores não mudam. Você pode sair do programa quando quiser; comissões já disponíveis e regulares continuam devidas.</Parte>
          <Parte titulo="9. Documentos para receber comissão">
            Para pagar comissões exigimos documento com foto (CNH ou RG), CPF, comprovante de endereço recente e data de nascimento, para confirmar a identidade informada, a maioridade e prevenir fraude. O envio depende da sua autorização. Os arquivos são guardados cifrados, abertos somente pela equipe, com registro de cada acesso. Uma inteligência artificial operada pela empresa Groq pode ler os dados dos arquivos, inclusive fora do Brasil, para apontar o que a equipe deve conferir; segundo os termos da Groq, o conteúdo não é usado para treinar modelos sem permissão e pode ficar registrado por até 30 dias para investigar falhas ou abusos. A análise automática não aprova nem recusa ninguém e não faz reconhecimento facial. Arquivos, data de nascimento e apontamentos são apagados {DIAS_GUARDA_APOS_DECISAO} dias após a decisão (ou {DIAS_GUARDA_SEM_DECISAO} dias após o envio, se não houver decisão); fica registrado apenas o resultado. Cópias de segurança do banco expiram no prazo do provedor de hospedagem. Você pode pedir a exclusão antes disso ou revogar a autorização pela página de contato; sem os documentos aprovados, a conta pode ser aprovada, mas as comissões não são pagas e ficam retidas no saldo.
          </Parte>
          <Parte titulo="10. Seus dados">
            Usamos nome, e-mail, WhatsApp, CPF ou CNPJ, redes sociais e chave Pix para administrar o programa, pagar comissões, prevenir fraude e cumprir obrigações legais. Documento e chave Pix são guardados cifrados. Dos cliques guardamos um identificador diário derivado do endereço de rede e do navegador, sem o endereço em si, e campanhas de origem, por até 90 dias. Registros de vendas e pagamentos são mantidos pelos prazos legais. Afiliados não recebem dados de quem comprou. Para acessar, corrigir ou excluir seus dados, use a <Link href="/contact" className="underline">página de contato</Link>. Veja também a <Link href="/privacy" className="underline">política de privacidade</Link>.
          </Parte>
        </main>
      )}
    </div>
  );
}

function Parte({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className={`${SERIF} mb-2 text-2xl font-semibold text-[#0B3354]`}>{titulo}</h2>
      <p>{children}</p>
    </section>
  );
}
