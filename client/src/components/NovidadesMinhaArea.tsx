import { Card, CardContent } from "@/components/ui/card";
import { AutorizacaoEmail } from "@/components/AutorizacaoEmail";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";

const SITUACAO: Record<string, string> = {
  ativo: "Você recebe as novidades por e-mail.",
  pendente: "Falta confirmar: enviamos um link para o e-mail da sua conta.",
  cancelado: "Você não recebe as novidades por e-mail.",
  nenhum: "Você não recebe as novidades por e-mail.",
};

/**
 * Minha Área (15/12/2026): a pessoa liga ou desliga as novidades por e-mail.
 * Ligar manda o link de confirmação (dupla confirmação); desligar vale na hora.
 */
export function NovidadesMinhaArea() {
  const utils = trpc.useUtils();
  const { data } = trpc.marketing.minhaInscricao.useQuery();
  const alterar = trpc.marketing.alterarMinhaInscricao.useMutation({
    onSuccess: (r, v) => {
      utils.marketing.minhaInscricao.setData(undefined, (old) => (old ? { ...old, situacao: r.situacao } : old));
      toast.success(v.receber ? "Enviamos o link de confirmação para o seu e-mail." : "Pronto, você não recebe mais as novidades.");
    },
    onError: (e) => toast.error(e.message || "Não foi possível salvar agora."),
  });
  if (!data) return null;
  const marcada = data.situacao === "ativo" || data.situacao === "pendente";
  return (
    <Card>
      <CardContent className="space-y-3 py-5 text-sm">
        <AutorizacaoEmail
          id="minhaAreaNovidades"
          marcada={marcada}
          onChange={(v) => { if (!alterar.isPending) alterar.mutate({ receber: v }); }}
        />
        <p className="text-muted-foreground" role="status">{SITUACAO[data.situacao] ?? ""}</p>
      </CardContent>
    </Card>
  );
}
