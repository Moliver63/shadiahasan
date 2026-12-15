import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, type Plugin, type ViteDevServer } from "vite";
import { VitePWA } from "vite-plugin-pwa";
import { vitePluginManusRuntime } from "vite-plugin-manus-runtime";

// =============================================================================
// Manus Debug Collector - Vite Plugin
// Writes browser logs directly to files, trimmed when exceeding size limit
// =============================================================================

const PROJECT_ROOT = import.meta.dirname;
const LOG_DIR = path.join(PROJECT_ROOT, ".manus-logs");
const MAX_LOG_SIZE_BYTES = 1 * 1024 * 1024; // 1MB per log file
const TRIM_TARGET_BYTES = Math.floor(MAX_LOG_SIZE_BYTES * 0.6); // Trim to 60% to avoid constant re-trimming

type LogSource = "browserConsole" | "networkRequests" | "sessionReplay";

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function trimLogFile(logPath: string, maxSize: number) {
  try {
    if (!fs.existsSync(logPath) || fs.statSync(logPath).size <= maxSize) {
      return;
    }

    const lines = fs.readFileSync(logPath, "utf-8").split("\n");
    const keptLines: string[] = [];
    let keptBytes = 0;

    // Keep newest lines (from end) that fit within 60% of maxSize
    const targetSize = TRIM_TARGET_BYTES;
    for (let i = lines.length - 1; i >= 0; i--) {
      const lineBytes = Buffer.byteLength(`${lines[i]}\n`, "utf-8");
      if (keptBytes + lineBytes > targetSize) break;
      keptLines.unshift(lines[i]);
      keptBytes += lineBytes;
    }

    fs.writeFileSync(logPath, keptLines.join("\n"), "utf-8");
  } catch {
    /* ignore trim errors */
  }
}

function writeToLogFile(source: LogSource, entries: unknown[]) {
  if (entries.length === 0) return;

  ensureLogDir();
  const logPath = path.join(LOG_DIR, `${source}.log`);

  // Format entries with timestamps
  const lines = entries.map((entry) => {
    const ts = new Date().toISOString();
    return `[${ts}] ${JSON.stringify(entry)}`;
  });

  // Append to log file
  fs.appendFileSync(logPath, `${lines.join("\n")}\n`, "utf-8");

  // Trim if exceeds max size
  trimLogFile(logPath, MAX_LOG_SIZE_BYTES);
}

/**
 * Vite plugin to collect browser debug logs
 * - POST /__manus__/logs: Browser sends logs, written directly to files
 * - Files: browserConsole.log, networkRequests.log, sessionReplay.log
 * - Auto-trimmed when exceeding 1MB (keeps newest entries)
 */
function vitePluginManusDebugCollector(): Plugin {
  return {
    name: "manus-debug-collector",

    transformIndexHtml(html) {
      if (process.env.NODE_ENV === "production") {
        return html;
      }
      return {
        html,
        tags: [
          {
            tag: "script",
            attrs: {
              src: "/__manus__/debug-collector.js",
              defer: true,
            },
            injectTo: "head",
          },
        ],
      };
    },

    configureServer(server: ViteDevServer) {
      // POST /__manus__/logs: Browser sends logs (written directly to files)
      server.middlewares.use("/__manus__/logs", (req, res, next) => {
        if (req.method !== "POST") {
          return next();
        }

        const handlePayload = (payload: any) => {
          // Write logs directly to files
          if (payload.consoleLogs?.length > 0) {
            writeToLogFile("browserConsole", payload.consoleLogs);
          }
          if (payload.networkRequests?.length > 0) {
            writeToLogFile("networkRequests", payload.networkRequests);
          }
          if (payload.sessionEvents?.length > 0) {
            writeToLogFile("sessionReplay", payload.sessionEvents);
          }

          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true }));
        };

        const reqBody = (req as { body?: unknown }).body;
        if (reqBody && typeof reqBody === "object") {
          try {
            handlePayload(reqBody);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
          return;
        }

        let body = "";
        req.on("data", (chunk) => {
          body += chunk.toString();
        });

        req.on("end", () => {
          try {
            const payload = JSON.parse(body);
            handlePayload(payload);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
        });
      });
    },
  };
}

/**
 * Decodificadores que o pdf.js carrega à parte (imagens JBIG2 e JPEG 2000 de
 * PDFs escaneados). Saem da própria dependência, sem CDN.
 */
function vitePluginPdfWasm(): Plugin {
  const dir = path.join(PROJECT_ROOT, "node_modules/pdfjs-dist/wasm");
  const nomes = ["jbig2.wasm", "openjpeg.wasm", "openjpeg_nowasm_fallback.js", "qcms_bg.wasm"];
  return {
    name: "pdfjs-wasm",
    generateBundle() {
      for (const n of nomes) this.emitFile({ type: "asset", fileName: `pdfjs/wasm/${n}`, source: fs.readFileSync(path.join(dir, n)) });
    },
    configureServer(server: ViteDevServer) {
      server.middlewares.use("/pdfjs/wasm", (req, res, next) => {
        const n = nomes.find((x) => req.url?.split("?")[0] === `/${x}`);
        if (!n) return next();
        res.setHeader("Content-Type", n.endsWith(".wasm") ? "application/wasm" : "text/javascript");
        res.end(fs.readFileSync(path.join(dir, n)));
      });
    },
  };
}

const plugins = [
  vitePluginPdfWasm(),
  react(),
  tailwindcss(),
  jsxLocPlugin(),
  /**
   * Runtime da Manus só no servidor de desenvolvimento.
   *
   * Lido no fonte do plugin (`node_modules/vite-plugin-manus-runtime`): o
   * `transformIndexHtml` injeta sempre, em dev e em build, mudando apenas a
   * flag `window.__MANUS_HOST_DEV__`. No build de produção isso colocava 367
   * kB de JavaScript inline dentro do `index.html` (107 kB comprimidos), com
   * um runtime do React empacotado à parte do bundle da aplicação.
   *
   * O próprio runtime só se ativa quando a flag é verdadeira ou o hostname é
   * localhost, então em shadiahasan.com ele nunca mostra nada — mas é baixado
   * e interpretado antes de a página existir, e isso atrasa o pixel.
   *
   * `apply: "serve"` mantém a ferramenta em desenvolvimento e a tira do
   * artefato publicado. O `manus-debug-collector` já se protegia sozinho por
   * `NODE_ENV`, e fica como está.
   */
  { ...vitePluginManusRuntime(), apply: "serve" } as Plugin,
  vitePluginManusDebugCollector(),
  VitePWA({
    registerType: "autoUpdate",
    injectRegister: "auto",
    includeAssets: [
      "favicon.ico",
      "favicon-16x16.png",
      "favicon-32x32.png",
      "apple-touch-icon.png",
      "favicon-192.png",
      "favicon-512.png",
      "logo.png",
    ],
    manifest: {
      id: "/",
      name: "Shadia Hasan - Jornada de Transformação Interior",
      short_name: "Shadia Hasan",
      description:
        "Jornada de transformação interior com experiências imersivas em realidade virtual e desenvolvimento humano.",
      theme_color: "#7c3aed",
      background_color: "#ffffff",
      display: "standalone",
      orientation: "portrait-primary",
      scope: "/",
      start_url: "/",
      lang: "pt-BR",
      categories: ["education", "health", "lifestyle"],
      icons: [
        {
          src: "/favicon-192.png",
          sizes: "192x192",
          type: "image/png",
          purpose: "any",
        },
        {
          src: "/favicon-512.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "any maskable",
        },
      ],
    },
    workbox: {
      cleanupOutdatedCaches: true,
      clientsClaim: true,
      skipWaiting: true,
      navigateFallback: "/index.html",
      // /diario, /cursos, /neuroplasticidade, /presentes/* e /avaliacao/* são páginas do servidor (diário online, vendas, vídeo, PDF e Super Avaliação), não do app
      navigateFallbackDenylist: [/^\/api\//, /^\/sitemap\.xml$/, /^\/robots\.txt$/, /^\/diario(\/|$)/, /^\/presentes\//, /^\/avaliacao\//, /^\/cursos(\/|$)/, /^\/neuroplasticidade(\/|$)/],
      maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
      globPatterns: ["**/*.{js,css,html,ico,png,svg,webp,woff2}"],
      globIgnores: ["pdfjs/**", "**/pdfParaImagem-*.js"],
      runtimeCaching: [
        {
          urlPattern: /^https:\/\/fonts\.(?:gstatic|googleapis)\.com\/.*/i,
          handler: "CacheFirst",
          options: {
            cacheName: "google-fonts",
            expiration: {
              maxEntries: 10,
              maxAgeSeconds: 60 * 60 * 24 * 365,
            },
          },
        },
      ],
    },
    devOptions: {
      enabled: false,
    },
  }),
];

export default defineConfig({
  plugins,
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    host: true,
    allowedHosts: [
      ".manuspre.computer",
      ".manus.computer",
      ".manus-asia.computer",
      ".manuscomputer.ai",
      ".manusvm.computer",
      "localhost",
      "127.0.0.1",
    ],
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
});
