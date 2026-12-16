# Documento Liz App: app Cenário Ideal (ideia da Liz)

> Documento de arquitetura, versão 1, 16/12/2026. Nome do app provisório.
> Esta pasta é só documentação. Nada aqui muda o site da Shadia.
> Base do conteúdo: e-book **CIMT, Mudança de Mentalidade e Expansão de Consciência**, enviado pela Liz. Os números entre parênteses nos documentos, como (2.5), são seções do e-book.

## Índice

1. Visão e público (este arquivo)
2. [Áreas da vida e jornada](./01-areas-e-jornada.md)
3. [Mecânica de jogo](./02-mecanica-de-jogo.md)
4. [IA conversacional e roteiros de perguntas](./03-ia-e-roteiros.md)
5. [Arquitetura técnica](./04-arquitetura-tecnica.md)
6. [Cuidados de saúde, segurança e ética](./05-cuidados.md)
7. [Perguntas abertas para a Liz decidir](./06-perguntas-para-liz.md)
8. [Mapa do método CIMT para o app](./07-mapa-do-metodo-cimt.md)

## A ideia em uma frase

Um app que ajuda a pessoa a enxergar onde ela está hoje, desenhar onde quer chegar e percorrer esse caminho em fases, como um jogo, com conversas guiadas, exercícios para mudar o jeito de pensar e pequenas ações diárias.

## Como a Liz descreveu

- A pessoa projeta o **cenário ideal** de futuro e descreve o **cenário atual**.
- Para a Liz, o que separa um do outro são **crenças limitantes** que travam quatro áreas: dinheiro, relacionamentos, saúde e corpo/autoimagem.
- A premissa dela é que os pensamentos criam a realidade. Exemplo de dinheiro: "nunca sobra dinheiro, vivo com dívidas, quando começo a ganhar algo eu me saboto". É um looping.
- **Passo 1:** conversar e fazer perguntas para identificar essas crenças.
- **Passo 2:** oferecer ferramentas para mudar o pensamento.
- **Rotina:** atividades diárias que fixam prosperidade no lugar de escassez, mais ações e decisões de hoje que constroem o futuro próximo e o de longo prazo.
- **Formato:** um jogo, com fases que vão do cenário atual (ex.: conta negativa) ao desejado (ex.: multimilionária), com dicas e rotinas.
- Nas palavras dela: "uma ferramenta muito completa que vai guiar o usuário a ter sucesso na vida nas diferentes áreas".

A premissa de que os pensamentos criam a realidade é a visão de mundo da Liz e é o que dá personalidade ao produto. O documento [05-cuidados.md](./05-cuidados.md) explica como apresentar essa visão ao usuário sem transformar em promessa ou em conselho de saúde.

## Para quem é

- **Público principal:** adultos (18+) que sentem que repetem o mesmo padrão em alguma área da vida e querem método e constância para mudar. Gente que já consome conteúdo de desenvolvimento pessoal, mas abandona no meio porque falta rotina.
- **Quem não é o público:** menores de idade; pessoas em crise que precisam de atendimento profissional agora (o app encaminha, não atende); quem busca tratamento de doença, terapia ou consultoria financeira.

## O que o app entrega

| Para o usuário | Como aparece no app |
|---|---|
| Clareza de onde está | Diagnóstico do cenário atual por área, com uma nota de 0 a 10 que a própria pessoa dá |
| Clareza de onde quer chegar | Cenário ideal escrito com as palavras dela, revisável |
| Entender o que trava | Lista das crenças que ela mesma reconheceu nas conversas |
| Um caminho | Trilha por fases, com missões diárias curtas |
| Constância | Sequência de dias, lembretes e revisão semanal |
| Sensação de avanço | Progresso visível, fases concluídas, conquistas |

## Relação com a plataforma da Shadia

O site da Shadia já tem login, área do aluno, pagamentos (Asaas e Stripe), e-mails e IA (Groq). O app pode reaproveitar parte disso ou nascer separado. A decisão está nas perguntas para a Liz. A arquitetura proposta funciona nos dois casos.

## Como continuar escrevendo

- Cada arquivo trata de um assunto. Edite direto no arquivo; não precisa mexer nos outros.
- Ao usar algo do e-book, coloque a seção entre parênteses, como (8.1), para qualquer pessoa achar a origem.
- Conteúdo novo de missões e roteiros entra em [03-ia-e-roteiros.md](./03-ia-e-roteiros.md) e no mapa [07-mapa-do-metodo-cimt.md](./07-mapa-do-metodo-cimt.md).
- Antes de colocar um trecho novo do e-book no app, confira a tabela "Trechos do e-book que pedem ajuste" em [05-cuidados.md](./05-cuidados.md).
- Decisões tomadas com a Liz: marque a pergunta como respondida em [06-perguntas-para-liz.md](./06-perguntas-para-liz.md) e registre a data.
- Não copie trechos longos do e-book para cá; resuma e cite a seção.
