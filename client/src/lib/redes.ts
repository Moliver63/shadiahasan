import { INSTAGRAM_URL, LINKEDIN_URL, SITE_NOME } from "./site";

/**
 * Redes sociais da Shadia exibidas no cartão "Siga a Shadia".
 * Só entram redes cujo endereço já existe em site.ts. Rede nova: criar a constante lá primeiro
 * e depois acrescentar aqui (nome, endereço e o ícone em components/SigaShadia.tsx).
 */
export type RedeId = "instagram" | "linkedin";

export interface RedeSocial {
  id: RedeId;
  nome: string;
  url: string;
  /** Texto lido por leitor de tela, ex.: "Instagram da Shadia Hasan". */
  rotulo: string;
}

export const REDES_SOCIAIS: RedeSocial[] = [
  { id: "instagram", nome: "Instagram", url: INSTAGRAM_URL, rotulo: `Instagram da ${SITE_NOME}` },
  { id: "linkedin", nome: "LinkedIn", url: LINKEDIN_URL, rotulo: `LinkedIn da ${SITE_NOME}` },
];
