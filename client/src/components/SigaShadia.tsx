import { Instagram, Linkedin, type LucideIcon } from "lucide-react";
import { REDES_SOCIAIS, type RedeId } from "@/lib/redes";

const ICONES: Record<RedeId, LucideIcon> = {
  instagram: Instagram,
  linkedin: Linkedin,
};

/**
 * Cartão "Siga a Shadia" com as redes sociais dela. Pensado para o rodapé: pode ser reaproveitado
 * em outras páginas (hoje só na home). A lista vem de lib/redes.ts, que só usa endereços de lib/site.ts.
 */
export default function SigaShadia({ className = "" }: { className?: string }) {
  return (
    <section
      aria-labelledby="siga-shadia-titulo"
      className={`rounded-xl border bg-muted/40 p-5 sm:p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between ${className}`}
    >
      <div>
        <h3 id="siga-shadia-titulo" className="font-bold text-lg">
          Siga a Shadia
        </h3>
        <p className="text-sm text-muted-foreground mt-1">Acompanhe a Shadia nas redes.</p>
      </div>
      <ul className="flex flex-col gap-3 sm:flex-row sm:gap-3">
        {REDES_SOCIAIS.map((rede) => {
          const Icone = ICONES[rede.id];
          return (
            <li key={rede.id}>
              <a
                href={rede.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={rede.rotulo}
                className="inline-flex w-full sm:w-auto min-h-12 items-center justify-center gap-2.5 rounded-lg border bg-background px-5 text-sm font-medium text-foreground transition-colors hover:border-primary/50 hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
              >
                <Icone className="h-5 w-5 shrink-0" aria-hidden="true" />
                {rede.nome}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
