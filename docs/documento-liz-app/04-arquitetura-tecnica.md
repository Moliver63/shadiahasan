# Arquitetura técnica sugerida

A proposta reaproveita a mesma base do site da Shadia (React, Node, tRPC, Drizzle, PostgreSQL no Render), para a equipe não manter duas stacks diferentes.

## Visão geral

```text
App (PWA React, depois loja via Capacitor ou Expo)
   │  tRPC sobre HTTPS, sessão por JWT
   ▼
API Node + Express + tRPC
   ├── Módulo Jornada (áreas, diagnóstico, cenário ideal, crenças, fases)
   ├── Módulo Missões (missões diárias, sequência, XP, conquistas)
   ├── Módulo Conversa IA (roteiros, chamadas ao LLM, checagem de risco)
   ├── Módulo Conteúdo (roteiros, fases, dicas, áudios, editáveis no admin)
   ├── Módulo Notificações (push, e-mail)
   └── Módulo Assinatura (Asaas e Stripe, como no site)
   ▼
PostgreSQL (Render)      Armazenamento de áudio/vídeo (Cloudflare Stream ou R2)
   ▼
Provedor de LLM (Groq já usado no site, ou outro com política de não treinar com os dados)
```

## App

- **Fase 1: PWA** (site instalável no celular). Mais rápido de lançar e permite notificação push no Android e no iPhone com o app adicionado à tela inicial.
- **Fase 2: lojas** (Play Store e App Store) empacotando o mesmo código com Capacitor, ou reescrevendo em React Native/Expo se precisar de recursos nativos.
- Telas principais: Hoje (missões do dia), Jornada (fases por área), Conversa (IA), Roda da vida (progresso), Diário, Perfil.

## Backend

- Mesma estrutura de routers tRPC do site (`server/routers/*`).
- Tarefas agendadas: lembrete diário, abertura da revisão semanal, fechamento de fase.
- Painel admin para a Liz e a equipe editarem áreas, fases, missões, roteiros e dicas sem deploy.

## Modelo de dados (resumo)

| Tabela | Campos principais | Observação |
|---|---|---|
| `users` | id, nome, e-mail, data de nascimento, aceite de termos (data e versão) | Bloquear menores de 18 |
| `consents` | userId, tipo (dados sensíveis, IA, notificações), versão, data, revogado em | Prova de consentimento LGPD |
| `life_areas` | id, slug, nome, ordem, ativa | Cadastro, não campo fixo |
| `area_aspects` | areaId, nome | Aspectos avaliados de 0 a 10 |
| `assessments` | userId, areaId, tipo (atual ou revisão), notas por aspecto, resumo, data | Retrato do cenário atual |
| `ideal_scenarios` | userId, areaId, texto, horizonte (1 ou 5 anos), metas, versão | Histórico de versões |
| `beliefs` | userId, areaId, frase original, frase reescrita, confirmada pelo usuário, origem (IA ou manual) | Só grava com confirmação |
| `gates` / `steps` | portão (1 a 4) / passo (1 a 12), nome, objetivo, critério de conclusão, seção do e-book | Rota Matemática, conteúdo editável |
| `scenario_films` | userId, texto do dia típico e da semana típica, mídias (fotos, vídeos, música), versão | Filme do cenário (2.5) |
| `scenario_symbols` | userId, areaId, símbolo, o que representa | Símbolos de referência (2.3) |
| `swot_maps` | userId, forças, fraquezas, oportunidades, ameaças, gap, versão | Mapa da realidade atual (6.5) |
| `projects` | userId, nome, início, fim, causa ligada, status | Projetos (6.6) |
| `cause_lists` | userId, 3 causas de manutenção, 3 de projeto, versão | Lista de causas (8.1) |
| `decision_confirmations` | userId, data, texto curto, energia do dia (apatia, bem-estar, ansiedade) | Confirmação diária (7.1, 1.15) |
| `persona` / `persona_boards` | userId, nome do personagem / faceta, imagens | Autoimagem (9.1, 9.2) |
| `body_checkins` | userId, data, sono, respiração, hidratação, alimentação, ativação (escala simples) | Cinco variáveis (10.7), sem peso nem medidas |
| `mission_templates` | stepId, areaId, tipo (mente, ação, decisão), texto, duração | Conteúdo editável |
| `user_progress` | userId, volta, stepId, início, fim, status | Onde a pessoa está na espiral (12.4) |
| `daily_missions` | userId, missionTemplateId, data, feita em, resposta | Missões do dia |
| `streaks` | userId, atual, recorde, folgas usadas na semana | Sequência gentil |
| `achievements` / `user_achievements` | código, nome / userId, data | Conquistas |
| `conversations` / `messages` | userId, etapa, roteiro / papel, texto, sinal de risco | Texto criptografado |
| `risk_events` | userId, tipo de sinal, data, ação tomada | Sem guardar o texto da mensagem |
| `journal_entries` | userId, data, texto | Criptografado |

## Uso de LLM

- **Prompt de sistema fixo** com o papel da IA, os limites (sem diagnóstico, sem promessa, sem causa de doença) e o protocolo de crise. A Liz edita roteiros, não o prompt de segurança.
- **Roteiro da etapa** entra como contexto, junto com o resumo do que a pessoa já confirmou (não o histórico inteiro, para reduzir custo e exposição de dados).
- **Saídas estruturadas** (JSON com esquema validado) para crenças sugeridas, resumo do diagnóstico e missões. Se o JSON vier inválido, a IA tenta de novo uma vez e depois cai em pergunta manual.
- **Checagem de risco em duas camadas:** lista de palavras e expressões (rápida, local) e classificação pelo modelo. Qualquer uma que acender dispara o protocolo de cuidado.
- **Provedor:** escolher um com contrato que não usa os dados para treino e, se possível, com processamento que atenda à LGPD. Registrar no contrato e na política de privacidade.
- **Custo:** limitar mensagens por dia no plano gratuito; cache dos textos fixos.

## Privacidade e LGPD

As respostas do app falam de saúde, emoções, finanças e vida íntima. Pela LGPD, dado de saúde e de vida sexual é **dado pessoal sensível**, e o app deve tratar tudo o que a pessoa escreve com esse nível de cuidado.

- **Base legal:** consentimento específico e destacado para o tratamento de dados sensíveis e para o uso de IA, separado do aceite dos termos.
- **Minimização:** perguntar só o necessário. Nada de CPF se não houver cobrança; data de nascimento só para checar maioridade.
- **Criptografia:** HTTPS em tudo; textos livres (conversas, diário, crenças) criptografados no banco com chave fora do banco.
- **Acesso interno:** a equipe não lê conversas. Suporte vê só dados de conta. Acesso excepcional registrado em log.
- **Direitos do titular:** tela para baixar todos os dados e para apagar a conta e tudo o que foi escrito.
- **Retenção:** conversas brutas apagadas depois de um prazo (ex.: 12 meses), mantendo só os resumos que a pessoa confirmou.
- **Analytics:** eventos sem conteúdo (ex.: "missão concluída"), nunca o texto. Pixels de anúncio fora das telas internas do app.
- **Encarregado (DPO)** nomeado e política de privacidade em linguagem simples.
- **Revisão jurídica** antes do lançamento, como foi feito com o programa de afiliados.

## Fases de construção sugeridas

| Etapa | Entrega |
|---|---|
| MVP | Portão 1 completo (passos 1 a 3) nas quatro áreas: diagnóstico, teste da crença, filme do cenário, símbolos, choque de abundância sem gasto; confirmação diária e sequência; conversa IA com protocolo de crise; PWA |
| V2 | Portões 2 e 3 (SWOT, projetos, lista de causas, personagem), revisão semanal, roda da vida, conquistas, áudios da Liz, painel admin completo |
| V3 | Portão 4 e espiral (novas voltas), lojas de aplicativo, assinatura, notificações nativas, comunidade (se fizer sentido e com moderação) |
