# Cuidados de saúde, segurança e ética

Esta seção vale para o produto inteiro: textos, roteiros, IA, marketing e anúncios.

## A premissa da Liz e como apresentá-la

O app nasce de duas ideias da Liz, que também aparecem no e-book CIMT:
- os pensamentos criam 100% da realidade (1.4, 5.7);
- os problemas de saúde têm origem emocional (1.3, 6.9).

São **a visão da Liz**, não fatos comprovados, e o app deve tratá-las assim. Na prática:
- Escrever como abordagem: "Neste app a gente trabalha a ideia de que o jeito como você pensa influencia as suas escolhas e os seus resultados." Pensamento e crença influenciam comportamento, e isso é um bom ponto de partida; dizer que criam 100% da realidade pode fazer a pessoa se culpar por doença, perda, violência ou pobreza que não dependiam dela.
- Nunca dizer ao usuário que ele causou a própria doença ou a própria dificuldade financeira com os pensamentos.
- Em anúncios e na loja de aplicativos, as regras da Meta, do Google e da Apple barram promessas de cura e de ganho financeiro. Seguir a mesma linha no app evita reprovação.

## O app complementa, não substitui

- Não substitui médico, psicólogo, psiquiatra, nutricionista nem consultor financeiro. Isso aparece no cadastro, nos termos e na área de saúde.
- Não faz diagnóstico de nenhum tipo.
- Não sugere parar, trocar ou diminuir remédio ou tratamento. Se a pessoa falar em parar um tratamento, a IA orienta a conversar com quem a acompanha.
- Se o app tiver psicólogos parceiros, deixar claro quando a pessoa está falando com a IA e quando está falando com um profissional.

## Área de saúde

- Fala de **hábitos e bem-estar emocional**: sono, energia, estresse, rotina, autocuidado.
- Não investiga doenças, sintomas ou remédios para "achar a causa emocional".
- Não propõe exercício emocional como tratamento de doença.

## Área de dinheiro

- Não promete ganho, enriquecimento nem data para sair das dívidas.
- Não recomenda investimento, empréstimo, aposta ou produto financeiro.
- O exemplo "de conta negativa a multimilionária" fica como aspiração da pessoa, nunca como resultado esperado do app.
- Se a pessoa relatar dívida grave ou golpe, orientar a buscar ajuda especializada (ex.: Procon, defensoria, serviço de renegociação).

## Corpo e autoimagem

- Sem metas de peso, medidas, calorias ou fotos de antes e depois.
- Sem linguagem que associe valor pessoal a aparência.
- Sinal de transtorno alimentar segue o protocolo de crise abaixo.

## Protocolo para sinais de crise

Gatilhos: ideação suicida, autolesão, transtorno alimentar, violência (sofrida ou ameaçada, inclusive doméstica), abuso, uso de substâncias com risco.

Quando qualquer sinal aparece:
1. O roteiro da etapa para na hora.
2. A IA responde com acolhimento, sem julgamento e sem discutir a crença naquele momento.
3. Mostra ajuda imediata:
   - **CVV: ligar 188** (24 horas, gratuito) ou chat em cvv.org.br.
   - **SAMU: 192** em emergência médica.
   - **Polícia: 190** em perigo imediato.
   - **Central de Atendimento à Mulher: 180** em violência contra a mulher.
   - Sugestão de procurar um profissional de saúde mental ou o CAPS da cidade.
4. Oferece ajudar a pessoa a mandar mensagem para alguém de confiança agora.
5. Não volta para missões e jogo naquela sessão, a menos que a pessoa peça.
6. Registra em `risk_events` só o tipo de sinal e a data, sem o texto.
7. A IA nunca dá informação que possa ser usada para se machucar.

Os roteiros e o prompt de segurança devem ser revisados por um psicólogo antes do lançamento, e o protocolo testado com conversas simuladas.

## Menores de idade

- O app é só para maiores de 18 anos. Data de nascimento no cadastro, bloqueio para menores.
- Se a conversa indicar que a pessoa é menor, a IA encerra o fluxo com gentileza e indica falar com um adulto de confiança ou com o CVV.

## Trechos do e-book que pedem ajuste

O e-book é a base do conteúdo, mas foi escrito para leitura e não para um app que conversa com qualquer pessoa. Estes pontos não entram como estão:

| Tema | O que o e-book diz (seção) | Como o app trata |
|---|---|---|
| Resultado garantido | Efeito "garantido" quando se produz a causa (1.1, 6.1, 11.10); prazos como "milhões em um ou dois meses" (2.1) | Sem promessa e sem prazo. O app fala em prática e constância |
| Gastar o que não tem | Viver a experiência mesmo endividado (3.4); "não custa, paga" (3.12); "não olhar o preço" (9.6) | Choque de abundância só com experiência gratuita ou dentro do orçamento. Usar os contrapontos do próprio e-book (3.1, 3.2) |
| Investimentos | Relatos de ganho com bitcoin e ações (11.2, 7.3); retorno "sempre maior" (9.6) | Nenhuma recomendação de investimento. Relatos de ganho ficam fora |
| Doença como criação | Doença como "feedback dos pensamentos" ou autossabotagem (1.3, 10.2); câncer ligado a crença familiar (6.9) | Não usado. Usar o que o próprio e-book diz em 10.8 (não buscar uma única causa emocional) e 6.9 (médico não deve ser ignorado) |
| Remédios | Críticas a remédios (10.7, 10.9) | Não usado. O app nunca comenta medicação |
| Sono e depressão | Sono tirando alguém da depressão "talvez em uma semana"; dormir menos para ter energia (11.8) | Não usado. Sono entra só como hábito de bem-estar |
| Peso e estética | "A questão do corpo é matemática"; perder 40 ou 50 kg; procedimentos estéticos (9.7, 10.6, 11.4) | Sem metas de peso, sem sugestão de procedimento |
| Violência e abuso | Agressor "validando uma crença" da vítima; "atraí aquela experiência" (1.12, 5.8, 5.10) | Nunca aplicar a lógica de atração a violência. Usar a ressalva do próprio e-book (5.9) e o protocolo de cuidado |
| Influenciar o outro | Atrair uma pessoa específica; diálogos mentais que "chegam" ao outro (2.4, 4.9, 4.10) | O foco fica na própria pessoa. Nada de mirar alguém específico |
| Luto e morte | "Não perdemos nada"; reconexão com quem morreu no sono (1.30) | Fora do app na primeira versão. Luto recebe acolhimento e indicação de apoio |
| Tragédias coletivas | Desastres, pandemias e guerras "não acontecem por acaso" (1.31) | Fora do app |
| Decisões drásticas | Pedir demissão, sair de relacionamento ou cidade de uma vez (11.2) | O app sugere mudanças em etapas, como o próprio e-book propõe em 10.3 |
| IA que "conhece tudo" | 12.5 | O app avisa que a IA erra e não substitui profissionais |

## Transparência

- Deixar claro que a conversa é com uma IA.
- Explicar em linguagem simples o que é guardado, por quanto tempo e como apagar.
- Botão "não quero falar sobre isso" em todas as conversas.
