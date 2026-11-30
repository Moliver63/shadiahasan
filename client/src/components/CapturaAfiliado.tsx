/** Registra no servidor a chegada por ?ref=AF... em qualquer página. Não desenha nada. */
import { useEffect } from "react";
import { trpc } from "@/lib/trpc";
import { guardarReferencia, retirarCodigoPendente } from "@/lib/afiliadoRef";

export default function CapturaAfiliado() {
  const clique = trpc.afiliados.clique.useMutation();
  useEffect(() => {
    const codigo = retirarCodigoPendente();
    if (!codigo) return;
    const p = new URLSearchParams(window.location.search);
    const curso = /^\/collections\/(\d+)/.exec(window.location.pathname)?.[1];
    clique
      .mutateAsync({
        codigo,
        collectionId: curso ? Number(curso) : undefined,
        utmSource: p.get("utm_source")?.slice(0, 128) || undefined,
        utmMedium: p.get("utm_medium")?.slice(0, 128) || undefined,
        utmCampaign: p.get("utm_campaign")?.slice(0, 191) || undefined,
        utmContent: p.get("utm_content")?.slice(0, 191) || undefined,
      })
      .then((r) => r.referencia && guardarReferencia(r.referencia))
      .catch(() => undefined);
    // só na chegada
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
