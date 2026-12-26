# SEO e GEO do site da Shadia (26/12/2026)

> Ramo `seo-geo-dez26`. Registro do que mudou, do que falta e do checklist usado, para repetir nos sites da Zyviah, do Propósito Hub e da MecProAI.
> GEO = ser encontrado e citado por IAs (ChatGPT, Claude, Perplexity, Google AI). Os robôs de IA em geral **não executam JavaScript**: o que não está no HTML entregue pelo servidor não existe para eles.

## Origem

Auditoria de 26/12/2026 (leitura pública, sem login). Achados que viraram trabalho:

1. Título e descrição da home ainda falavam de realidade virtual e Meta Quest.
2. `/cursos` tinha título de 21 caracteres e descrição curta. A lista dos quatro cursos era montada por JavaScript, então robôs sem JavaScript não viam nenhum nome.
3. Não havia página por curso nem dados estruturados de Person/Course/FAQ.
4. Faltava lugar para CRP e formação.

## O que mudou (por arquivo)

| Arquivo | Mudança |
|---|---|
| `server/cursosSeo.ts` (novo) | Dados dos quatro cursos (nome, resumo, aulas, duração, capa; vêm do código existente) + leitura **somente SELECT** de `contentCollections` (título, textos de venda, preço). Monta o HTML de `/cursos` e de `/cursos/<slug>`, `<head>` com canonical, Open Graph, Twitter e JSON-LD (Person, ItemList de Course, FAQPage, BreadcrumbList; Course com Offer só quando há preço no banco). |
| `server/routes/cursosPagina.ts` | `/cursos` passa a sair com a lista renderizada no servidor; nova rota `GET /cursos/:slug` (404 com `noindex` se não existir; 301 para o slug canônico se vier o slug antigo). |
| `server/routes/afiliadosLink.ts` | **Uma linha**: `/cursos/<curso>` sem `?ref=` deixa de redirecionar e segue para a página do curso. Com `?ref=` o link do afiliado funciona como antes (clique, UTMs, redirecionamento para `/collections/<id>`). |
| `server/assets/paginas/cursos.html` | Marcadores `<!--FAQ_CURSOS-->` e `<!--CREDENCIAIS-->`, links `/cursos/<slug>` nos títulos e "Ver detalhes do curso", estilo do FAQ e das credenciais, atribuição (fbclid/utm) também nos links `/cursos/`. |
| `server/_core/seo.ts` | Sitemap inclui `/afiliados` (divulgação; o painel `/afiliados/painel` segue bloqueado). `robots.txt` com grupo próprio para Googlebot, Bingbot, GPTBot, ClaudeBot e PerplexityBot (cada grupo repete os bloqueios), mais `/presentes/` e `/afiliados/painel` bloqueados; sitemap com `/cursos` e as quatro páginas de curso (saem mesmo sem banco). |
| `shared/credenciais.ts` (novo) | Um lugar para CRP e formação. Campo vazio não aparece. |
| `client/src/lib/jsonld.ts` | `pessoaSchema()` (Person, com CRP quando existe); Organization sem texto de VR e com `founder` apontando para a Person. |
| `client/index.html` | JSON-LD estático da home: Organization + Person + WebSite (o teste garante que bate com as funções). |
| `client/src/pages/Home.tsx`, `CollectionDetail.tsx` | CRP vem de `shared/credenciais.ts`; linha de formação pronta (só aparece com valor). |
| `client/src/pages/Ebooks.tsx`, `Login.tsx`, `Signup.tsx`, `NotFound.tsx` | `SEOHead` (Open Graph, Twitter, og:image). Login, cadastro e 404 com `noindex`. |
| `server/cursosSeo.test.ts` (novo), `client/src/lib/jsonld.test.ts` | 15 + 1 testes: nomes no HTML, limites de título (60) e descrição (155), JSON-LD válido, sem preço inventado, escape de HTML, robots e sitemap. |

Não foram tocados: pagamento (Asaas/Stripe), login, banco (nenhum INSERT/UPDATE/ALTER), variáveis de ambiente.

## Decisões e limites

- Os "quatro cursos" são **Programas** (`contentCollections` 9, 1, 2 e 8). O preço vem do banco; sem preço no banco a página não mostra valor nem emite `Offer`.
- A compra continua em `/collections/<id>` (checkout existente). A página de curso nova só informa e leva até lá.
- `og:image` de todas as páginas novas é `/og-image.jpg` (1200x630). Imagem própria por curso ficou como TODO.
- `/collections/<id>` e `/cursos/<slug>` descrevem o mesmo produto. Cada uma tem canonical para si; se aparecer duplicidade no Search Console, apontar o canonical de `/collections/<id>` para `/cursos/<slug>`.
- O SPA (React) continua sem renderização no servidor: WhatsApp/Facebook mostram as tags estáticas da home ao compartilhar páginas do app. As páginas `/cursos` e `/cursos/<slug>` não têm esse problema.
- `programaSchema()` (`client/src/lib/jsonld.ts`, usado em `/collections/<id>`) grava `courseWorkload: "PT1H"` fixo para todos os Programas. Valor genérico, não é a duração real. Não alterado aqui.

## TODOs que dependem do Michel e da Shadia

1. ~~Home e demais metadados~~ **Feito em 26/12 (opção A):** título "Shadia Hasan | Psicóloga e cursos de autoconhecimento"; Sobre, Contato, Cursos e FAQ sem realidade virtual.
2. ~~Formação da Shadia~~ **Entrou em 26/12 (ramo `formacao-dez26`)**, só com o que foi informado; faltas listadas na seção "Formação e criações" abaixo.
3. ~~CRP~~ `12/27052` confirmado pelo Michel (26/12) para os dados estruturados.
4. **Depoimentos:** não há nenhum no código novo. Enviar depoimentos reais, com autorização, para entrarem na página de curso (e como `Review` só se forem de fato avaliações verificáveis).
5. ~~Frase de VR em /cursos~~ removida em 26/12 a pedido do Michel.
6. **Imagem Open Graph por curso** (1200x630) para os quatro cursos.
7. **Preços de `/cursos/<slug>`:** conferir em produção que os quatro Programas têm `priceCents` (se não, a página sai sem valor).
8. **Search Console:** após o deploy, reenviar `https://shadiahasan.com/sitemap.xml` e pedir inspeção de `/cursos` e de uma página de curso.
9. **Texto "R$ 19,90":** continua escrito à mão nas páginas (como já era em `/cursos`). Se `TRIAL_PRICE_CENTS` mudar no Render, ajustar `server/cursosSeo.ts` e `cursos.html`.

## Checklist de SEO e GEO (reaproveitável)

**Descobrir e indexar**
- [ ] `robots.txt` existe, libera as páginas públicas e **não** tem `Disallow: /` global. Grupos explícitos para Googlebot, Bingbot, GPTBot, ClaudeBot e PerplexityBot (cada grupo repete os bloqueios, porque o robô segue só o grupo mais específico).
- [ ] Bloquear só admin, áreas logadas, checkout e API.
- [ ] `sitemap.xml` com todas as páginas públicas (e só elas), domínio canônico, apontado no `robots.txt` e enviado no Search Console.
- [ ] Um domínio canônico; domínio técnico (`onrender.com`) redireciona com 301.
- [ ] Cada página com `canonical` próprio. Páginas de login, cadastro, 404 e resultados com `noindex`.

**Conteúdo que o robô enxerga (GEO)**
- [ ] O HTML que o servidor entrega já tem nomes, descrições, preços e perguntas. Teste: `curl` na URL e procurar o nome do produto (ou "desativar JavaScript" no navegador).
- [ ] Uma página por produto/curso/serviço, com URL legível, `h1` único, descrição, preço (só se real), botão de ação e link a partir da lista.
- [ ] Quem está por trás: nome, registro profissional, formação, foto, contato. IAs e Google pesam autoria e credencial (E-E-A-T) em saúde e finanças.
- [ ] FAQ em perguntas e respostas reais (`h3` ou `details/summary`), com as mesmas respostas no JSON-LD.
- [ ] Nada inventado: depoimento, nota, preço, número de alunos, credencial. Sem dado, o bloco some.
- [ ] Para saúde/finanças: aviso de que o conteúdo não substitui profissional, e publicidade conforme o conselho da categoria.

**Metadados**
- [ ] `title` entre ~30 e 60 caracteres, diferente em cada página, com o assunto antes da marca.
- [ ] `meta description` própria, até 155 caracteres, sem promessa que a página não cumpre.
- [ ] Open Graph (`og:title`, `og:description`, `og:url`, `og:type`, `og:image` 1200x630) e Twitter Card (`summary_large_image`) em **todas** as páginas públicas.
- [ ] Remover texto antigo (produto que mudou de posicionamento) de título, descrição, palavras-chave e JSON-LD.

**Dados estruturados (JSON-LD, validar o JSON)**
- [ ] Organization (home) + WebSite; Person quando há uma pessoa/autora; `@id` ligando as entidades.
- [ ] Course (com Offer em BRL só com preço real, duração real) ou Product/Service conforme o site; FAQPage onde há FAQ; BreadcrumbList.
- [ ] Gerar o JSON a partir da mesma fonte que gera o HTML (um teste compara). Escapar `<` ao embutir no `<script>`.

**Técnico**
- [ ] Imagens com `alt`, `width` e `height`. Um `h1` por página. Links internos em texto (não só âncora `#`).
- [ ] Páginas rápidas no celular; sem rolagem lateral.
- [ ] Rastreio (GA4, Meta, TikTok) só com consentimento, também nas páginas novas.

**Como validar depois do deploy**
1. `curl -s https://<site>/robots.txt` e `/sitemap.xml`.
2. `curl -s https://<site>/<pagina> | grep -E "<title>|og:image|ld\+json"` (sem JavaScript).
3. Rich Results Test e Schema Markup Validator com a URL.
4. Search Console: inspeção de URL, cobertura, enviar sitemap.
5. Perguntar a 2 ou 3 IAs "quem é <nome> / que cursos ela tem" duas semanas depois e comparar.

**Adaptação por site**
- *Zyviah (e-commerce):* `Product` + `Offer` + `AggregateRating` só com avaliações reais; domínio próprio (hoje `onrender.com`); política de troca e CNPJ no rodapé.
- *Propósito Hub (finanças):* primeiro conferir `robots.txt` (a leitura pública da auditoria foi barrada); `FinancialService`/`Organization` com registro e responsáveis; avisos regulatórios; FAQ de crédito/câmbio/consórcio.
- *MecProAI (SaaS):* `SoftwareApplication` + `Offer` por plano; páginas por recurso e por caso de uso; docs públicas; `FAQPage`; autoria do fundador (Person).


## Formação e criações (26/12/2026, ramo `formacao-dez26`)

Dados enviados pelo Michel (já filtrados). Fonte única: `shared/formacao.ts`; a linha curta da home e das páginas de curso vem de `FORMACAO_SHADIA` em `shared/credenciais.ts`.

| Arquivo | Mudança |
|---|---|
| `shared/formacao.ts` (novo) | Graduações (Psicologia/Univali, Naturologia, Educação Física (Desenvolvimento Global Humano), Direito), pós (Psicologia Transpessoal; Neurociências/PUCRS, em andamento, com tema de pesquisa), temas de estudo, quatro criações principais, outras criações e a linha da carreira artística. |
| `client/src/pages/About.tsx` | Blocos "Formação" e "Criações" (principais em cartões, outras em lista) e, no fim, a linha da carreira artística. |
| `client/src/pages/Home.tsx` | Uma linha de credencial no topo (psicóloga, CRP, pós) e uma linha com as quatro criações principais. Nada da carreira artística. |
| `client/src/lib/jsonld.ts`, `client/index.html` | Person: `hasCredential` (CRP, quatro graduações, pós em Psicologia Transpessoal), `alumniOf` (Univali), `knowsAbout` (temas). Neurociências, por estar em andamento, não entra como credencial obtida. |
| `shared/credenciais.ts` | `FORMACAO_SHADIA` preenchida com a linha curta. |
| `server/formacao.test.ts` (novo), `jsonld.test.ts`, `cursosSeo.test.ts` | Frases das criações são trechos do texto de venda que já existe (`shared/catalogoSugerido.ts`); sem anos; sem formações complementares nem realidade virtual; JSON-LD estático igual ao gerado. |

**Fora do site por decisão do Michel:** ThetaHealing, Barras de Access, Reiki, terapia floral, aromaterapia, auriculoterapia, ventosaterapia, terapias holísticas, PNL, Confronto, PMRR, Imersão PMR, formação de palestrantes, realidade virtual.

**TODOs (dependem do Michel/Shadia):**
1. Instituição e ano de Naturologia, Educação Física, Direito e da pós em Psicologia Transpessoal.
2. Ano de conclusão da Psicologia (Univali) e quando termina Neurociências (PUCRS). Ao concluir: tirar `emAndamento` e a pós passa a entrar como credencial no JSON-LD.
3. Frase de apresentação do Método Shadia Hasan, da Filosofia V.A.M.O.S., da Mentoria Wake Me Up, de Terapia por Palavras, Profetizando Sobre Sua Vida, Confraria F.L.O.R. e Terapeutiando com Shadia (não há texto no site).
4. Nome completo "Universidade do Vale do Itajaí" não foi usado: o dado diz "Univali".
5. Texto antigo da página Sobre ainda fala de "realidade virtual" e "tecnologia imersiva" (biografia e card "Inovação e Tecnologia"); não foi alterado neste ramo.

**Regra de linguagem:** as criações aparecem como metodologias autorais da Shadia, sem promessa de resultado ou cura e sem sugerir reconhecimento pelo Conselho de Psicologia.

## LinkedIn da Shadia (26/12/2026, ramo `linkedin-dez26`)

URL única em `client/src/lib/site.ts` (`LINKEDIN_URL`), ao lado de `INSTAGRAM_URL`: `https://www.linkedin.com/in/shadia-hasan-886a72458/`.

| Onde entrou | Como |
|---|---|
| Home (seção Sobre) | Botão "LinkedIn" ao lado de "Siga no Instagram" |
| Sobre (rodapé) | Link "LinkedIn" ao lado de "Instagram" |
| Contato | Cartão "LinkedIn" depois do cartão do Instagram |
| Preços (rodapé) | Link "LinkedIn" depois de "Instagram" |
| Páginas de curso (`/cursos/<slug>`, rodapé do servidor) | Link "LinkedIn" depois de "Instagram" |
| JSON-LD (Person e Organization), em `jsonld.ts` e no `client/index.html` | `sameAs` = Instagram + LinkedIn |

Não entrou: cabeçalho (não tem ícones sociais, nem de Instagram), rodapé da home e `/cursos` (não têm Instagram), e-mails (`server/_core/emailLayout.ts`, fora do escopo). Teste: `jsonld.test.ts` confere o `sameAs` das duas entidades.

## Cartão "Siga a Shadia" no rodapé da home (26/12/2026, ramo `redes-home-dez26`)

| Arquivo | Mudança |
|---|---|
| `client/src/lib/redes.ts` (novo) | Lista das redes do cartão (`REDES_SOCIAIS`): nome, endereço e rótulo de acessibilidade ("Instagram da Shadia Hasan"). Os endereços vêm só de `lib/site.ts`. |
| `client/src/components/SigaShadia.tsx` (novo) | Cartão reaproveitável: título, uma linha de apoio e um link por rede (ícone 20px + nome, altura mínima de 48px, `aria-label`, nova aba com `rel="noopener noreferrer"`, foco visível). Lado a lado no computador, um embaixo do outro no celular. |
| `client/src/pages/Home.tsx` | O cartão entra no rodapé, entre as três colunas e a linha de direitos. Só na home por enquanto. |
| `client/src/lib/redes.test.ts` (novo) | Endereços iguais aos de `site.ts`, todos em https, rótulo = "<rede> da Shadia Hasan", sem rede repetida. |

**Para usar em outra página:** `import SigaShadia from "@/components/SigaShadia"` e `<SigaShadia className="mt-8" />` dentro do rodapé.
**Nova rede:** criar a constante em `site.ts`, acrescentar em `redes.ts` e o ícone em `SigaShadia.tsx`. Hoje só existem Instagram e LinkedIn.

Pendência fora do escopo: a coluna "Sobre" do rodapé da home ainda diz "experiência educacional em VR".


## Correção 2 (26/12/2026, ramo `correcao2-dez26`)

- Páginas públicas pré-renderizadas (`server/paginasPublicas.ts`): `/`, `/about`, `/faq`, `/contact`, `/pricing`, `/courses`, `/ebooks`, `/autoavaliacao`, `/afiliados*`, `/terms`, `/privacy` saem com um H1, título, descrição e canonical próprios e texto no HTML. O React troca o conteúdo ao montar.
- 404 real: rota fora da tabela (`ROTAS_DO_APP`) devolve 404 com noindex. Nova rota em `App.tsx` precisa entrar na tabela; o teste `paginasPublicas.test.ts` falha se faltar.
- `/llms.txt` gerado em `server/_core/seo.ts` a partir de `shared/formacao.ts`, `shared/credenciais.ts` e dos cursos.
- Sitemap: saem `/courses` e `/courses/<slug>` e `/collections/<id>`; ficam as páginas fixas, `/cursos` e `/cursos/<slug>`.
- FAQPage nas páginas de curso (visível e JSON-LD) e em `/faq`. `/diario` ganhou meta description e canonical; telas do aluno e da avaliação saem noindex.
- Cabeçalhos: nosniff, Referrer-Policy, X-Frame-Options SAMEORIGIN, frame-ancestors 'self', HSTS em produção. Sem CSP completa, para não quebrar pixels, pagamento e vídeo.
- Pixel Meta: só dispara com consentimento de analytics (regra mantida). Com consentimento, 1 PageView por rota, inclusive na navegação interna.
- Afiliados: aprovação sem documento permitida; auditoria registra "documentação PENDENTE". Comissão: fonte única em `shared/afiliados.ts`.
