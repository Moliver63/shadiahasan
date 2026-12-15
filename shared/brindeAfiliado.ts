/**
 * Presente de cadastro do programa de afiliados.
 *
 * Quem conclui o cadastro de afiliado e envia os documentos ganha acesso, sem
 * prazo, a um conteúdo de um Programa. Decisão do Michel (15/12/2026): só o
 * áudio de reprogramação da Jornada do Código Interno (Programa 2, primeiro
 * item, a "Semana 1"). Não libera a aula em vídeo.
 *
 * Para trocar o presente, mude só este arquivo: o Programa, quantos itens do
 * começo dele entram e os textos da página. O acesso já dado continua.
 */
export const BRINDE_AFILIADO = {
  /** Desligado: a página não anuncia e ninguém novo recebe. */
  ativo: true,
  /** Programa (`contentCollections.id`) de onde sai o presente. */
  programaId: 2,
  /** Quantos itens do começo do Programa, na ordem da coleção. */
  itens: 1,
  /** Chamada principal na página /afiliados (texto aprovado pelo Michel em 15/12/2026). */
  chamada: "Cansado de viver no automático? Cadastre-se e ganhe o áudio do Código Interno pra começar sua reprogramação hoje.",
  /** Nome curto, usado nas frases. */
  nome: "o áudio de reprogramação da Jornada do Código Interno",
  /** Linha de descrição no cartão da Minha Área. */
  descricao: "Áudio de reprogramação da Jornada do Código Interno",
  /** Botão que leva à compra do curso completo. */
  botaoCompra: "Conhecer o curso completo",
  /** Título do cartão na Minha Área. */
  titulo: "Presente de afiliado",
  /** Rótulo do botão que abre o conteúdo. */
  botao: "Ouvir o áudio",
  /** Origem gravada no acesso, para saber de onde ele veio. */
  origem: "brinde_afiliado",
} as const;
