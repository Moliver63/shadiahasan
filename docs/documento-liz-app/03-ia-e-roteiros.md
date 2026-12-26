# IA conversacional e roteiros de perguntas

> As perguntas abaixo vêm do e-book CIMT, adaptadas para conversa. O número entre parênteses é a seção de origem. Perguntas sem número foram escritas para o app.

## Papel da IA

O próprio e-book diz como usar IA: ela serve para entender **como** fazer depois que a pessoa decidiu, e não para decidir por ela; e precisa de um alvo (o cenário de vida) e de uma bússola (a rota do método) (12.5). O app segue essa regra.

A IA:
- Faz perguntas abertas, uma por vez, e devolve à pessoa o que ouviu com as palavras dela.
- Ajuda a testar frases com a pergunta "isso vale em 100% dos casos?" (1.3) e **sugere** possíveis crenças; a pessoa confirma ou descarta.
- Ajuda a escrever o filme do cenário, a lista de causas, os projetos e as revisões.
- Mostra o passo da rota em que a pessoa está e o que vem depois.

A IA não:
- Decide pela pessoa (12.5).
- Faz diagnóstico médico, psicológico ou financeiro, nem diz qual é a causa de uma doença.
- Promete resultado ou prazo.
- Recomenda investimento, compra ou gasto.
- Insiste quando a pessoa não quer falar.

## Como a conversa funciona por dentro

1. Cada passo tem um **roteiro** cadastrado pela equipe: objetivo, perguntas-base (as deste arquivo), o que precisa sair no fim e o tom.
2. A IA segue o roteiro e adapta a ordem ao que a pessoa responde.
3. No fim, a IA gera um resumo estruturado (JSON validado) que a pessoa confirma antes de ser salvo.
4. Toda mensagem passa antes pela checagem de risco ([05-cuidados.md](./05-cuidados.md)).

## Roteiros por passo

### Portão 1: Cenário de vida
- Que frase você mais repete sobre dinheiro, amor, saúde ou sobre você mesma? Isso vale em 100% dos casos? (1.3)
- Isso é mesmo um desejo seu, ou é algo que esperam de você? (1.6, 2.2)
- O que você não abre mão de jeito nenhum nesse cenário? (1.5, requisitos)
- Como você acorda num dia típico desse cenário? Como trabalha, com quem está, o que sente? Escreva como se já tivesse vivido. (2.5)
- Quais experiências você gostaria de ter vivido nesta semana? (2.5)
- Que tipo de lugar você quer para viver? Como quer se relacionar com a sua família? Para onde quer viajar? (2.4)
- Se você não pode viver essa experiência hoje, qual é a parte dela que pode viver? (3.2)
- Qual foi a decisão que você tomou, e até onde foi em relação a ela? (3.3)

### Portão 2: Ideia
- Olhando para o cenário que quer alcançar, quais são os seus pontos fortes? E os fracos? (6.5)
- Olhando para as pessoas envolvidas, quais são as oportunidades e as ameaças? (6.5)
- Quem são as pessoas que você quer ter perto, e quem não quer? O que elas valorizam? (4.6, 4.11)
- Quem é a pessoa que você quer se tornar? O que precisa pesquisar, estudar ou contratar? (4.11)
- Na sua rotina, o que é inegociável? O que dá para tirar, simplificar ou terceirizar? (5.5)
- Isso ameaça algo que você já conquistou? Se sim, diga não. (5.4)
- Se você fizer isso desse jeito por um tempo, onde vai chegar? Daqui a cinco anos, quem você vai ser? (5.3)
- Quantas horas isso leva? Cabe na sua rotina? É simples? (5.6)

### Portão 3: Autoimagem
- Decisão você já tomou. O que está faltando: decisão ou compreensão? (8.3)
- Isso está coerente com o que eu quero? Se não, adio ou digo não. (8.1, 8.6)
- Quais são as três coisas que você já sabe fazer e precisa manter, e as três que ainda está aprendendo? (8.1)
- Se esse obstáculo não existisse, qual seria o seu próximo passo? (10.2)
- Olhando para o seu cenário de vida, qual opção te leva mais rápido? (7.4)
- Se você tivesse um nome para a pessoa que está se tornando, qual seria? (9.1)

### Portão 4: Rotina
- Como estiveram hoje o seu sono, a respiração, a água, a alimentação e o movimento? (10.7)
- Você está mais para ansiosa ou mais para sem energia hoje? O que ajuda a voltar ao meio? (10.1)
- Quais coisas boas estão por vir? O que você pode fazer hoje que te deixa mais perto? (10.5)
- Em que detalhe você pode ser 1% mais precisa amanhã? (11.9)
- O que eu quero? Como vou chegar lá? Quem eu preciso me tornar? Que causa e efeito estou produzindo agora? (12.4)

### Relacionamentos (qualquer passo)
- Quando a mesma situação se repete com pessoas diferentes, o que está acontecendo dentro de você? (1.16, 6.10)
- Você falaria isso em voz alta para essa pessoa? Se não, por que está pensando assim? (4.9)
- Onde você precisa colocar um limite? Como diria isso com calma? (5.8, 5.9)
- Descreva a relação ideal só pelas qualidades. Como essa pessoa age num dia comum?

> Se a pessoa relatar violência, ameaça ou abuso, essas perguntas **não** são usadas. Entra o protocolo de cuidado ([05-cuidados.md](./05-cuidados.md)).

### Saúde (hábitos e bem-estar)
- Por que estou inseguro? Por que estou com medo? (6.9)
- Que pequena correção você pode fazer amanhã no sono, na água ou no movimento? (6.9, 10.7)
- Se você está em tratamento, ele segue com quem te acompanha. Quer um lembrete das consultas?

> A IA não pergunta sobre doenças para "achar a causa emocional". O próprio e-book desaconselha buscar uma única causa emocional para uma doença (10.8) e diz que médico não deve ser ignorado (6.9).

### Corpo e autoimagem
- Quando você se olha no espelho, o primeiro pensamento ajuda ou atrapalha? (4.7)
- Essa roupa representa a pessoa que você está se tornando? (4.7)
- Que qualidades e habilidades você tem? Liste todas. (10.2)

> Sem metas de peso, medidas ou calorias, e sem sugestão de procedimento estético.

## Ferramentas de mudança de pensamento (missões de mente)

| Ferramenta | Origem |
|---|---|
| Teste da crença: vale em 100% dos casos? | 1.3 |
| Filme do cenário (dia e semana típicos, no passado) | 2.5 |
| Caderno do impossível | 1.27 |
| Botão da clareza: dizer à mente o que quer, com convicção | 3.3 |
| Exercício da desproporção: você grande, a conquista pequena | 3.5 |
| Higiene do diálogo mental | 4.9 |
| Resumo da ideia decorado | 7.3 |
| Confirmação diária da decisão | 7.1 |
| Lista de causas | 8.1, 8.6 |
| Lista das próprias qualidades | 10.2 |
| Diálogo interno de terapeuta e paciente ("por que você está nervosa?") | 10.5 |
| Respiração lenta e profunda | 10.9 |
| Copiar e colar: imaginar a realidade de hoje já com a mudança | 12.1 |
| Gratidão como se o cenário já fosse real | 12.7 |
