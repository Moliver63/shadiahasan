/**
 * index.ts — Entry point do servidor Express
 * Localização: server/_core/index.ts
 */

import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import passport from '../auth/passport.js';
import cookieParser from 'cookie-parser';
import oauthRoutes from '../auth/routes.js';
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { apiLimiter } from "./rateLimit";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);

  if (process.env.NODE_ENV === 'production') {
    app.set('trust proxy', 1);
    console.log('[Express] Trust proxy enabled for production');
  }

  // Cabeçalhos básicos de segurança em todas as respostas. Ver segurancaHeaders.ts.
  const { cabecalhosDeSeguranca } = await import('./segurancaHeaders');
  app.use(cabecalhosDeSeguranca());

  // Stripe webhook: precisa do corpo CRU para validar a assinatura, então
  // tem que ser montado ANTES do express.json() (a rota aplica express.raw sozinha).
  // Domínio técnico do Render → shadiahasan.com (páginas), e desinstala o
  // service worker velho que servia versão antiga lá. Ver canonicalHost.ts.
  const { middlewareDominioCanonico } = await import('./canonicalHost');
  app.use(middlewareDominioCanonico());

  // robots.txt e sitemap.xml gerados na hora (cursos e programas entram sozinhos).
  // Vêm antes do serveStatic, então não dependem de arquivo em client/public.
  const { rotasSeo } = await import('./seo');
  app.use(rotasSeo());

  const stripeWebhook = await import('../routes/stripe-webhook');
  app.use('/api', stripeWebhook.default);

  // E-mail recebido em contato@ (Resend). Também precisa do corpo cru para
  // validar a assinatura: fica antes do express.json(). Ver resend-webhook.ts.
  const resendWebhook = await import('../routes/resend-webhook');
  app.use('/api', resendWebhook.default);

  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  app.use(cookieParser());
  app.use(passport.initialize());

  // Rotas OAuth legadas (/api/oauth/callback)
  registerOAuthRoutes(app);

  // Rotas Google/Apple OAuth (/api/auth/google, /api/auth/apple)
  app.use('/api/auth', oauthRoutes);

  // Asaas webhook (PIX/boleto/cartão)
  const asaasWebhook = await import('../routes/asaas-webhook');
  app.use('/api', asaasWebhook.default);

  // Confirmar e cancelar inscrição de e-mail marketing (páginas públicas com botão)
  const marketingPublico = await import('../routes/marketing');
  app.use('/api', marketingPublico.default);

  // PDF do certificado do aluno (exige sessão)
  const certificadosPdf = await import('../routes/certificados');
  app.use('/api', certificadosPdf.default);
  // Diário da Transformação online: /diario (grátis), /presentes/diario (presente) e APIs das
  // respostas, da carta e do mapa. Vem ANTES de presentes: o GET /api/presentes/:id/:arquivo
  // de lá engoliria /api/presentes/9/diario e /api/presentes/9/carta.
  const diarioOnline = await import('../routes/diarioOnline');
  app.use(diarioOnline.default);
  // Link rastreável do afiliado (/cursos/<curso>?ref=AF12345). Vem antes da página /cursos.
  const afiliadosLink = await import('../routes/afiliadosLink');
  app.use(afiliadosLink.default);
  // Página de vendas dos cursos (pública)
  const cursosPagina = await import('../routes/cursosPagina');
  app.use(cursosPagina.default);
  const neuroplasticidadePagina = await import('../routes/neuroplasticidadePagina');
  app.use(neuroplasticidadePagina.default);
  // Presente do Programa (PDF do Diário), só para quem tem o programa
  const presentes = await import('../routes/presentes');
  app.use('/api', presentes.default);

  // tRPC API com rate limiting
  app.use(
    "/api/trpc",
    apiLimiter,
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );

  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    await serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Porta ${preferredPort} ocupada, usando porta ${port}`);
  }

  server.listen(port, () => {
    console.log(`\nServidor rodando em http://localhost:${port}/`);
    console.log(`Google OAuth: http://localhost:${port}/api/auth/google`);
    console.log(`Auth status:  http://localhost:${port}/api/auth/me\n`);

    // Preço e textos pedidos para os Programas que ainda não têm preço; nunca sobrescreve
    setTimeout(() => {
      import('../programaVenda').then((m) => m.aplicarCatalogoInicial()).catch(() => undefined);
    }, 20_000);

    // Diz no log se a Super Avaliação do Diário está à venda e, se não, o que falta
    setTimeout(() => {
      import('../superAvaliacao').then((m) => m.registrarDisponibilidadeNoLog()).catch(() => undefined);
    }, 10_000);

    // Corrige acentos quebrados nos planos ("BÃ¡sico" → "Básico"); idempotente
    setTimeout(() => {
      import('../textoCorrigido').then((m) => m.consertarPlanosNoBanco()).catch(() => undefined);
    }, 15_000);

    // Reprocessa eventos do Asaas que ficaram pendentes (não bloqueia a subida)
    setTimeout(() => {
      import('../asaas').then((m) => m.recoverAsaasEvents()).catch(() => undefined);
    }, 20_000);

    // Tabela da pergunta de desistência da /cursos (antes só nascia na 1ª resposta) e resumo diário às 8h
    import('../relatorioVendas').then((m) => { void m.garantirTabelaDesistencias(); m.iniciarResumoDiario(); }).catch(() => undefined);

    // Sequência de e-mails de boas-vindas (a cada 5 min; só envia entre 8h e 20h e só se estiver ativa)
    import('../marketingSequencia').then((m) => m.iniciarAgendadorSequencia()).catch(() => undefined);

    // Rotina de cobrança: carência no atraso, fim do período cancelado e lembretes de pagamento
    setTimeout(() => {
      const run = () => { import('../asaas').then((m) => m.runBillingMaintenance()).catch(() => undefined); };
      run();
      setInterval(run, 10 * 60_000).unref();
      // Documentos de afiliado: retoma análises paradas e apaga o que passou do prazo
      const documentos = () => { import('../afiliados/documentos').then((m) => m.rotinaDocumentos()).catch(() => undefined); };
      documentos();
      setInterval(documentos, 10 * 60_000).unref();
    }, 60_000);

    // Clarity só informa as últimas 24 h: guarda um número por dia para o gráfico de acessos (sem token, não faz nada)
    setTimeout(() => {
      const run = () => { import('../acessos').then((m) => m.manterClarityEmDia()).catch(() => undefined); };
      run();
      setInterval(run, 3 * 60 * 60_000).unref();
    }, 90_000);
  });
}

startServer().catch((err) => {
  console.error("[FATAL] startServer failed:", err);
  process.exit(1);
});

process.on("uncaughtException", (err) => {
  console.error("[FATAL] uncaughtException:", err);
  process.exit(1);
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("[FATAL] unhandledRejection at:", promise, "reason:", reason);
  process.exit(1);
});
