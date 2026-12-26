# Referência gerada do sistema

> GERADO AUTOMATICAMENTE por `scripts/docs/gerar-referencia.mjs` a cada push no `main`. **Não edite à mão**: a próxima execução apaga a edição.
> Lê só o código (nomes de variáveis, tabelas, rotas e testes), nunca valores. O contexto e as decisões estão em `memory_system.md`.

## Variáveis de ambiente lidas no código

| Variável | Arquivos que leem | Está no `.env.example` |
|---|---|---|
| `AFILIADOS_IA_MODELO` | `server/afiliados/documentosIA.ts` | sim |
| `AFILIADOS_SEGREDO` | `server/afiliados/base.ts` | sim |
| `APPLE_CALLBACK_URL` | `server/auth/passport.ts` | sim |
| `APPLE_CLIENT_ID` | `server/auth/passport.ts` | sim |
| `APPLE_KEY_ID` | `server/auth/passport.ts` | sim |
| `APPLE_PRIVATE_KEY` | `server/auth/passport.ts` | sim |
| `APPLE_TEAM_ID` | `server/auth/passport.ts` | sim |
| `ASAAS_API_KEY` | `server/asaas.ts` | **não** |
| `ASAAS_BASE_URL` | `server/asaas.ts`, `server/routers/comercial.ts` | **não** |
| `ASAAS_WEBHOOK_TOKEN` | `server/asaas.ts`, `server/routers/comercial.ts` | **não** |
| `BUILT_IN_FORGE_API_KEY` | `server/_core/env.ts` | sim |
| `BUILT_IN_FORGE_API_URL` | `server/_core/env.ts` | sim |
| `CLOUDFLARE_ACCOUNT_ID` | `server/cloudflare-stream.ts`, `server/routers.ts` | sim |
| `CLOUDFLARE_API_TOKEN` | `server/cloudflare-stream.ts`, `server/routers.ts` | sim |
| `CLOUDFLARE_SIGNING_KEY_ID` | `server/cloudflare-stream.ts` | **não** |
| `CLOUDFLARE_SIGNING_KEY_PEM` | `server/cloudflare-stream.ts` | **não** |
| `DATABASE_URL` | `server/_core/env.ts`, `server/db.ts` e mais 2 | sim |
| `EMAIL_AVISOS_ADMIN` | `server/_core/email.ts`, `server/caixaEmail.ts` e mais 1 | **não** |
| `EMAIL_CAIXA_DOMINIO` | `server/caixaEmail.ts` | **não** |
| `EMAIL_CONTATO` | `server/_core/emailLayout.ts`, `server/caixaEmail.ts` e mais 1 | **não** |
| `EMAIL_CONTATO_REMETENTE` | `server/_core/email.ts` | **não** |
| `EMAIL_FINANCEIRO` | `server/_core/emailLayout.ts` | **não** |
| `FROM_EMAIL` | `server/_core/email.ts` | sim |
| `GOOGLE_CALLBACK_URL` | `server/_core/bootstrap.ts`, `server/auth/passport.ts` | sim |
| `GOOGLE_CLIENT_ID` | `server/_core/bootstrap.ts`, `server/auth/passport.ts` | sim |
| `GOOGLE_CLIENT_SECRET` | `server/_core/bootstrap.ts`, `server/auth/passport.ts` | sim |
| `GROQ_API_KEY_SH` | `server/afiliados/documentosIA.ts`, `server/routers/materials.ts` | sim |
| `JWT_SECRET` | `server/_core/auth.ts`, `server/_core/env.ts` | sim |
| `META_CAPI_ACCESS_TOKEN` | `server/metaCapi.ts` | **não** |
| `META_CAPI_API_VERSION` | `server/metaCapi.ts` | **não** |
| `META_CAPI_TEST_EVENT_CODE` | `server/metaCapi.ts` | **não** |
| `META_PIXEL_ID` | `server/metaCapi.ts` | **não** |
| `NODE_ENV` | `server/_core/auth.ts`, `server/_core/bootstrap.ts` e mais 2 | sim |
| `NTFY_TOPIC` | `server/avisoVenda.ts` | sim |
| `NTFY_URL` | `server/avisoVenda.ts` | sim |
| `OAUTH_SERVER_URL` | `server/_core/env.ts` | sim |
| `OWNER_OPEN_ID` | `server/_core/env.ts` | sim |
| `PORT` | `server/_core/index.ts` | sim |
| `RESEND_API_KEY` | `server/_core/email.ts`, `server/routers/caixaEmail.ts` | sim |
| `RESEND_WEBHOOK_SECRET` | `server/routers/caixaEmail.ts`, `server/routes/resend-webhook.ts` | **não** |
| `RESUMO_DIARIO_DESLIGADO` | `server/relatorioVendas.ts` | **não** |
| `SITE_URL` | `server/_core/emailLayout.ts` | sim |
| `STRIPE_PRICE_BASICO` | `shared/stripe-config.ts` | sim |
| `STRIPE_PRICE_PREMIUM` | `shared/stripe-config.ts` | sim |
| `STRIPE_PRICE_VIP` | `shared/stripe-config.ts` | sim |
| `STRIPE_PROD_BASICO` | `shared/stripe-config.ts` | sim |
| `STRIPE_PROD_PREMIUM` | `shared/stripe-config.ts` | sim |
| `STRIPE_PROD_VIP` | `shared/stripe-config.ts` | sim |
| `STRIPE_SECRET_KEY` | `server/routes/stripe-webhook.ts`, `server/stripe.ts` | sim |
| `STRIPE_WEBHOOK_SECRET` | `server/_core/stripe-webhook.ts`, `server/routes/stripe-webhook.ts` | sim |
| `TIKTOK_EVENTS_ACCESS_TOKEN` | `server/tiktokEvents.ts` | **não** |
| `TIKTOK_EVENTS_TEST_CODE` | `server/tiktokEvents.ts` | **não** |
| `TIKTOK_PIXEL_ID` | `server/tiktokEvents.ts` | **não** |
| `VITE_ANALYTICS_ENDPOINT` | `client/src/main.tsx` | **não** |
| `VITE_ANALYTICS_WEBSITE_ID` | `client/src/main.tsx` | **não** |
| `VITE_APP_ID` | `server/_core/env.ts` | sim |
| `VITE_CLARITY_ID` | `client/src/components/Analytics.tsx`, `client/src/components/analytics/PainelMarketing.tsx` e mais 1 | **não** |
| `VITE_FRONTEND_FORGE_API_KEY` | `client/src/components/Map.tsx` | sim |
| `VITE_FRONTEND_FORGE_API_URL` | `client/src/components/Map.tsx` | sim |
| `VITE_GA4_ID` | `client/src/components/Analytics.tsx`, `client/src/components/analytics/PainelMarketing.tsx` e mais 1 | **não** |
| `VITE_META_PIXEL_ID` | `client/src/components/Analytics.tsx`, `client/src/components/analytics/PainelMarketing.tsx` e mais 1 | **não** |
| `VITE_TIKTOK_PIXEL_ID` | `client/src/lib/tiktokPixel.ts` | **não** |

62 variáveis; 25 sem entrada no `.env.example`. Variáveis do Render que não estão no código (ou o contrário) aparecem aqui como diferença a investigar.

## Tabelas criadas em tempo de execução

Criadas por `CREATE TABLE IF NOT EXISTS` na primeira chamada (fora do `drizzle/schema.ts`). Ao subir uma coluna nova, ela entra por `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` no mesmo arquivo.

| Tabela | Criada em |
|---|---|
| `acessoPrazo` | `server/programaVenda.ts` |
| `acessosCortesia` | `server/cortesias.ts` |
| `afiliadoAtribuicoes` | `server/afiliados/base.ts` |
| `afiliadoAuditoria` | `server/afiliados/base.ts` |
| `afiliadoCampanhaEscolhas` | `server/afiliados/base.ts` |
| `afiliadoCliques` | `server/afiliados/base.ts` |
| `afiliadoComissoes` | `server/afiliados/base.ts` |
| `afiliadoDadosPagamento` | `server/afiliados/base.ts` |
| `afiliadoDocumentos` | `server/afiliados/base.ts` |
| `afiliadoExtrato` | `server/afiliados/base.ts` |
| `afiliadoMateriais` | `server/afiliados/base.ts` |
| `afiliados` | `server/afiliados/base.ts` |
| `afiliadoSaques` | `server/afiliados/base.ts` |
| `afiliadoVerificacoes` | `server/afiliados/base.ts` |
| `analyticsClaritySnapshots` | `server/acessos.ts` |
| `asaasAccounts` | `server/asaas.ts` |
| `asaasWebhookEvents` | `server/asaas.ts` |
| `aulaAssistida` | `server/assistido.ts` |
| `aulaPerguntas` | `server/requisitos.ts` |
| `aulaRespostas` | `server/requisitos.ts` |
| `certificadosEmitidos` | `server/certificados.ts` |
| `contentCollectionHistory` | `server/routers/collections.ts` |
| `contentCollectionItems` | `server/routers/collections.ts` |
| `contentCollections` | `server/routers/collections.ts` |
| `courseGroupLessons` | `server/routers/groups.ts` |
| `courseGroups` | `server/routers/groups.ts` |
| `desistenciasCompra` | `server/relatorioVendas.ts` |
| `diarioCartas` | `server/programaVenda.ts` |
| `diarioRespostas` | `server/programaVenda.ts` |
| `emailAvisosEnviados` | `server/emailAvisos.ts` |
| `emailCaixas` | `server/caixaEmail.ts` |
| `emailEnviados` | `server/caixaEmail.ts` |
| `emailModelos` | `server/caixaEmailExtras.ts` |
| `emailRascunhos` | `server/caixaEmailExtras.ts` |
| `emailRecebidos` | `server/caixaEmail.ts` |
| `leads` | `server/routers.ts` |
| `linksDeAcesso` | `server/linkDeAcesso.ts` |
| `marketingCampanhas` | `server/marketing.ts` |
| `marketingContatos` | `server/marketing.ts` |
| `marketingEnvios` | `server/marketing.ts` |
| `marketingInteresses` | `server/marketing.ts` |
| `marketingSequenciaEnvios` | `server/marketingSequencia.ts` |
| `marketingSequenciaPassos` | `server/marketingSequencia.ts` |
| `marketingSequencias` | `server/marketingSequencia.ts` |
| `programaCompras` | `server/programaVenda.ts` |
| `programaConvidados` | `server/programaVenda.ts` |
| `siteSettings` | `server/programaVenda.ts` |
| `siteSettingsHistory` | `server/programaVenda.ts` |
| `stripeWebhookEvents` | `server/db.ts` |
| `superAvaliacoes` | `server/superAvaliacao.ts` |
| `termosAlunoAceites` | `server/programaVenda.ts` |
| `tiktokPurchases` | `server/tiktokEvents.ts` |
| `trialEntryLessons` | `server/trial.ts` |
| `trialGuestCheckouts` | `server/trialGuest.ts` |
| `trialPasses` | `server/trial.ts` |

## Routers tRPC (`server/routers.ts`)

`acessos`, `admin`, `adminManagement`, `afiliados`, `ai`, `appointments`, `areaAluno`, `auth`, `badges`, `caixaEmail`, `certificados`, `certificates`, `collections`, `comercial`, `community`, `conversoes`, `courseGroups`, `courses`, `desistencia`, `ebooks`, `enrollments`, `leads`, `lessons`, `marketing`, `materials`, `messaging`, `plans`, `profile`, `profiles`, `reviews`, `subscriptionManagement`, `subscriptions`, `system`, `testimonials`, `trial`, `videos`

## Rotas HTTP do servidor (Express)

| Método | Caminho | Arquivo |
|---|---|---|
| GET | `/api/avaliacao/:token` | `server/routes/diarioOnline.ts` |
| GET | `/api/avaliacao/config` | `server/routes/diarioOnline.ts` |
| POST | `/api/avaliacao` | `server/routes/diarioOnline.ts` |
| POST | `/api/diario/mapa` | `server/routes/diarioOnline.ts` |
| GET | `/api/presentes/9/carta` | `server/routes/diarioOnline.ts` |
| POST | `/api/presentes/9/carta` | `server/routes/diarioOnline.ts` |
| GET | `/api/presentes/9/diario` | `server/routes/diarioOnline.ts` |
| PUT | `/api/presentes/9/diario` | `server/routes/diarioOnline.ts` |
| POST | `/apple/callback` | `server/auth/routes.ts` |
| GET | `/apple` | `server/auth/routes.ts` |
| GET | `/avaliacao/:token` | `server/routes/diarioOnline.ts` |
| GET | `/certificados/:arquivo` | `server/routes/certificados.ts` |
| GET | `/cursos/:slug` | `server/routes/cursosPagina.ts` |
| GET | `/cursos` | `server/routes/cursosPagina.ts` |
| GET | `/diario` | `server/routes/diarioOnline.ts` |
| POST | `/enviar-link` | `server/auth/routes.ts` |
| GET | `/google/callback` | `server/auth/routes.ts` |
| GET | `/google` | `server/auth/routes.ts` |
| GET | `/handoff` | `server/auth/routes.ts` |
| GET | `/link` | `server/auth/routes.ts` |
| POST | `/link` | `server/auth/routes.ts` |
| POST | `/logout` | `server/auth/routes.ts` |
| GET | `/marketing/confirmar` | `server/routes/marketing.ts` |
| POST | `/marketing/confirmar` | `server/routes/marketing.ts` |
| GET | `/marketing/sair` | `server/routes/marketing.ts` |
| POST | `/marketing/sair` | `server/routes/marketing.ts` |
| GET | `/me` | `server/auth/routes.ts` |
| GET | `/neuroplasticidade` | `server/routes/neuroplasticidadePagina.ts` |
| GET | `/presentes/:collectionId/:arquivo` | `server/routes/presentes.ts` |
| GET | `/presentes/diario` | `server/routes/diarioOnline.ts` |
| POST | `/stripe/webhook` | `server/routes/stripe-webhook.ts` |
| POST | `/webhooks/asaas` | `server/routes/asaas-webhook.ts` |
| POST | `/webhooks/resend` | `server/routes/resend-webhook.ts` |

Os prefixos (`/api`, `/api/auth`) vêm de `server/_core/index.ts`.

## Telas (`client/src/App.tsx`)

| Caminho | Componente | Acesso |
|---|---|---|
| `/` | `Home` | público |
| `/404` | `NotFound` | público |
| `/about` | `About` | público |
| `/admin` | `AdminDashboard` | admin |
| `/admin/accept-invite` | `AcceptAdminInvite` | público |
| `/admin/account-settings` | `AdminAccountSettings` | admin |
| `/admin/afiliados` | `AdminAfiliados` | admin |
| `/admin/analytics` | `AdminAnalytics` | admin |
| `/admin/appointments` | `AdminAppointments` | admin |
| `/admin/campanhas` | `AdminCampanhas` | admin |
| `/admin/collections` | `AdminCollections` | admin |
| `/admin/comercial` | `AdminComercial` | admin |
| `/admin/courses` | `AdminCourses` | admin |
| `/admin/courses/:id/groups` | `AdminCourseGroups` | admin |
| `/admin/courses/:id/lessons` | `AdminCourseLessons` | admin |
| `/admin/emails` | `AdminEmails` | admin |
| `/admin/financeiro` | `AdminFinanceiro` | admin |
| `/admin/lessons` | `AdminLessons` | admin |
| `/admin/lessons/:id/materials` | `AdminLessonMaterials` | admin |
| `/admin/manage-admins` | `AdminManageAdmins` | admin |
| `/admin/manage-subscriptions` | `AdminManageSubscriptions` | admin |
| `/admin/management` | `AdminManagement` | admin |
| `/admin/moderation` | `AdminModeration` | admin |
| `/admin/perguntas` | `AdminPerguntas` | admin |
| `/admin/plans` | `AdminPlans` | admin |
| `/admin/programs` | `AdminPrograms` | admin |
| `/admin/settings` | `AdminSettings` | admin |
| `/admin/students` | `AdminStudents` | admin |
| `/admin/testimonials` | `AdminTestimonials` | admin |
| `/admin/users` | `AdminUsers` | admin |
| `/afiliados` | `Afiliados` | público |
| `/afiliados/campanha` | `AfiliadosCampanha` | público |
| `/afiliados/painel` | `AfiliadoPainel` | público |
| `/afiliados/termos` | `AfiliadosTermos` | público |
| `/autoavaliacao` | `Autoavaliacao` | público |
| `/avaliacao/:token` | `PaginaDoServidor` | público |
| `/certificado/:numero` | `CertificadoVerificar` | público |
| `/certificates` | `MyCertificates` | logado |
| `/checkout/success` | `CheckoutSuccess` | público |
| `/community/connections` | `CommunityConnections` | logado |
| `/community/explore` | `CommunityExplore` | logado |
| `/compra/aguardando` | `CompraAguardando` | público |
| `/compra/programa` | `CompraAguardando` | público |
| `/contact` | `Contact` | público |
| `/courses` | `Courses` | público |
| `/courses/:slug` | `CourseDetail` | público |
| `/cursos` | `PaginaDoServidor` | público |
| `/dashboard` | `AdminDashboard` | admin |
| `/diario` | `PaginaDoServidor` | público |
| `/ebook/:id` | `EbookReader` | logado |
| `/ebooks` | `Ebooks` | público |
| `/edit-profile` | `EditProfile` | logado |
| `/faq` | `FAQ` | público |
| `/forgot-password` | `ForgotPassword` | público |
| `/lesson/:id` | `LessonView` | logado |
| `/login` | `Login` | público |
| `/messages` | `Messages` | logado |
| `/minha-area` | `MinhaArea` | logado |
| `/my-courses` | `MyCourses` | logado |
| `/my-subscription` | `MySubscription` | logado |
| `/neuroplasticidade` | `PaginaDoServidor` | público |
| `/presentes/diario` | `PaginaDoServidor` | público |
| `/pricing` | `Pricing` | público |
| `/privacy` | `Privacy` | público |
| `/profile` | `Profile` | logado |
| `/reset-password` | `ResetPassword` | público |
| `/signup` | `Signup` | público |
| `/terms` | `Terms` | público |
| `/verify-email` | `VerifyEmail` | público |

## Testes

68 arquivos de teste, 566 casos declarados (`it`/`test`). Para o resultado real, rode `pnpm test`.
