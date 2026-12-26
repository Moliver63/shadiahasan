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

1. **Home (item 1):** escolher título e descrição entre as 2 opções apresentadas e autorizar a gravação em `client/index.html`, `client/src/lib/seo-meta-tags.ts` (rota `/` e texto padrão) e Open Graph/Twitter estáticos. As outras entradas de `seo-meta-tags.ts` (sobre, contato, cursos, FAQ) ainda falam de realidade virtual: mesmo ajuste, se aprovado.
2. **Formação da Shadia:** preencher `FORMACAO_SHADIA` em `shared/credenciais.ts` (curso, instituição, ano, como ela quer). Sem o dado, o bloco não aparece.
3. **CRP:** `12/27052` já estava publicado no site (rodapé, Termos, Privacidade, página do Programa) e foi usado. Confirmar que é o número a divulgar também em dados estruturados.
4. **Depoimentos:** não há nenhum no código novo. Enviar depoimentos reais, com autorização, para entrarem na página de curso (e como `Review` só se forem de fato avaliações verificáveis).
5. **Texto da seção "Quem conduz" de `/cursos`:** diz "Realidade virtual no método. A experiência em VR faz parte da jornada." A Home já trata o modo imersivo como opcional (Meta Quest). Confirmar qual vale.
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
