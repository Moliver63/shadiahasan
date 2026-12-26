/** Peças visuais das telas do programa de afiliados (cores da marca, fixas nos dois temas). */
import { type ReactNode } from "react";
import { Helmet } from "react-helmet-async";
import { Link } from "wouter";
import { Loader2 } from "lucide-react";

export const SERIF = "font-['Cormorant_Garamond',Georgia,serif]";
export const BOTAO = "inline-flex min-h-12 items-center justify-center rounded-full px-7 text-[15px] font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8C98A] disabled:opacity-60";
export const BOTAO_CHEIO = `${BOTAO} bg-[#0B3354] text-white hover:bg-[#12476f]`;
export const BOTAO_VERDE = `${BOTAO} bg-[#23686C] text-white hover:bg-[#1c5458]`;
export const BOTAO_CLARO = `${BOTAO} border border-[#0B3354] bg-white text-[#0B3354] hover:bg-[#E6EFEE]`;
export const CAMPO = "min-h-12 w-full rounded-xl border border-[#8A939A] bg-white px-3 text-base text-[#24303A] focus-visible:outline-2 focus-visible:outline-[#23686C]";
export const CARTAO = "rounded-2xl border border-[#E3DDD3] bg-white p-5";

export function Fonte() {
  return (
    <Helmet>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600;700&display=swap" />
    </Helmet>
  );
}

export function Cabecalho({ children }: { children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E3DDD3] bg-white px-[6%] py-3">
      <Link href="/" aria-label="Página inicial">
        <img src="/logo-site.png" alt="Shadia Hasan, Psicologia e Desenvolvimento Humano" width={640} height={523} className="h-[clamp(3rem,2.4rem+2.4vw,5rem)] w-auto" />
      </Link>
      <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-[#23686C]">{children}</nav>
    </header>
  );
}

export function Carregando({ texto = "Carregando" }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-[#5B6770]">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {texto}…
    </div>
  );
}

export function Falha({ mensagem, aoTentar }: { mensagem?: string; aoTentar: () => void }) {
  return (
    <div role="alert" className="mx-auto my-10 max-w-md rounded-2xl border border-[#E3DDD3] bg-[#FBF3E4] p-6 text-center text-[#8A5A12]">
      <p className="mb-4">{mensagem || "Não foi possível carregar agora."}</p>
      <button type="button" className={BOTAO_CLARO} onClick={aoTentar}>Tentar de novo</button>
    </div>
  );
}

export function Vazio({ children }: { children: ReactNode }) {
  return <div className="rounded-2xl border border-dashed border-[#C9C1B4] bg-white p-8 text-center text-[#5B6770]">{children}</div>;
}

const CORES: Record<string, string> = {
  pendente: "bg-[#FBF3E4] text-[#8A5A12]", aprovada: "bg-[#E8EEF6] text-[#0B3354]", disponivel: "bg-[#E6EFEE] text-[#1c5458]",
  paga: "bg-[#0B3354] text-white", cancelada: "bg-[#EFEDEA] text-[#5B6770]", estornada: "bg-[#F8E6E3] text-[#8C2F22]",
  ativo: "bg-[#E6EFEE] text-[#1c5458]", suspenso: "bg-[#FBF3E4] text-[#8A5A12]", bloqueado: "bg-[#F8E6E3] text-[#8C2F22]",
  aceito: "bg-[#E6EFEE] text-[#1c5458]", sem_inconsistencias: "bg-[#E6EFEE] text-[#1c5458]", conferir: "bg-[#FBF3E4] text-[#8A5A12]",
  aguardando: "bg-[#E8EEF6] text-[#0B3354]", analisando: "bg-[#E8EEF6] text-[#0B3354]", manual: "bg-[#EFEDEA] text-[#24303A]",
  solicitado: "bg-[#FBF3E4] text-[#8A5A12]", aprovado: "bg-[#E8EEF6] text-[#0B3354]", pago: "bg-[#0B3354] text-white", recusado: "bg-[#F8E6E3] text-[#8C2F22]",
};

export function Selo({ status, rotulo }: { status: string; rotulo?: string }) {
  const r = rotulo ?? status.charAt(0).toUpperCase() + status.slice(1);
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${CORES[status] ?? "bg-[#EFEDEA] text-[#24303A]"}`}>{r}</span>;
}

/** Datas do banco vêm em UTC sem fuso. */
export function dataBR(v: string | null | undefined, comHora = false): string {
  if (!v) return "";
  const d = new Date(/[zZ]|[+-]\d\d(:?\d\d)?$/.test(v) ? v.replace(" ", "T") : `${v.replace(" ", "T")}Z`);
  return d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", ...(comHora ? { hour: "2-digit", minute: "2-digit" } : {}) });
}
