/*
 * Rastreamento da pagina estatica /cursos. Mesma regra do restante do site:
 * nada carrega antes do aceite dos cookies de analise, e a escolha vale para o
 * site inteiro (localStorage "cookie-consent"). Os IDs chegam do servidor em
 * window.__rastreio.
 */
(function () {
  "use strict";
  var ids = window.__rastreio || {};
  var CHAVE = "cookie-consent";
  var carregado = false;

  function escolha() {
    try { return JSON.parse(localStorage.getItem(CHAVE) || "null"); } catch (e) { return null; }
  }
  function aceitou() { var c = escolha(); return !!c && c.analytics === true; }

  function script(src) {
    var s = document.createElement("script");
    s.async = true;
    s.src = src;
    document.head.appendChild(s);
  }

  function ga4() {
    if (!ids.ga4) return;
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag("consent", "default", { analytics_storage: "granted", ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" });
    window.gtag("js", new Date());
    window.gtag("config", ids.ga4);
    script("https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(ids.ga4));
  }

  function meta() {
    if (!ids.meta || window.fbq) return;
    var f = function () { f.callMethod ? f.callMethod.apply(f, arguments) : f.queue.push(arguments); };
    f.push = f; f.loaded = true; f.version = "2.0"; f.queue = [];
    window.fbq = window._fbq = f;
    script("https://connect.facebook.net/en_US/fbevents.js");
    f("init", ids.meta);
    f("track", "PageView");
  }

  function tiktok() {
    if (!ids.tiktok || window.ttq) return;
    window.TiktokAnalyticsObject = "ttq";
    var q = (window.ttq = []);
    ["page", "track", "identify", "instances", "debug", "on", "off", "once", "ready", "alias", "group", "enableCookie", "disableCookie", "holdConsent", "revokeConsent", "grantConsent"].forEach(function (m) {
      q[m] = function () { q.push([m].concat(Array.prototype.slice.call(arguments))); };
    });
    var url = "https://analytics.tiktok.com/i18n/pixel/events.js";
    q._i = {}; q._i[ids.tiktok] = []; q._i[ids.tiktok]._u = url;
    q._t = {}; q._t[ids.tiktok] = Date.now();
    q._o = {}; q._o[ids.tiktok] = {};
    script(url + "?sdkid=" + encodeURIComponent(ids.tiktok) + "&lib=ttq");
    q.page();
  }

  function clarity() {
    if (!ids.clarity || window.clarity) return;
    window.clarity = function () { (window.clarity.q = window.clarity.q || []).push(arguments); };
    script("https://www.clarity.ms/tag/" + encodeURIComponent(ids.clarity));
    window.clarity("consentv2", { ad_Storage: "denied", analytics_Storage: "granted" });
  }

  function carregar() {
    if (carregado || !aceitou()) return;
    carregado = true;
    ga4(); meta(); tiktok(); clarity();
    medidas();
  }

  // Eventos da pagina (curso visto, pagamento aberto, video). Ficam na memoria
  // ate o aceite; quem recusa nao envia nada.
  var vistos = {};
  function verCurso(p) {
    if (vistos[p.id]) return;
    vistos[p.id] = true;
    if (window.gtag) window.gtag("event", "view_item", { currency: "BRL", value: p.valor, items: [{ item_id: p.id, item_name: p.nome }] });
    if (window.fbq) window.fbq("track", "ViewContent", { content_ids: [p.id], content_type: "product", content_name: p.nome, value: p.valor, currency: "BRL" });
    if (window.ttq) window.ttq.track("ViewContent", { content_type: "product", contents: [{ content_id: p.id, content_type: "product", content_name: p.nome }], value: p.valor, currency: "BRL" });
  }
  // Abrir o pagamento e o InitiateCheckout. Antes de 15/12/2026 ele so saia
  // depois de nome, e-mail e CPF, e o Gerenciador de Eventos mostrava zero:
  // nao dava para saber se a pessoa nem abria o pagamento ou se travava no
  // formulario. Agora a abertura e o InitiateCheckout, e o envio dos dados e o
  // AddPaymentInfo.
  function eventId(prefixo) { return prefixo + "." + Date.now() + "." + Math.random().toString(36).slice(2); }
  function itens(p) { return { content_ids: [p.id], content_type: "product", content_name: p.nome, value: p.valor, currency: "BRL" }; }
  function itensTikTok(p) { return { content_type: "product", contents: [{ content_id: p.id, content_type: "product", content_name: p.nome }], value: p.valor, currency: "BRL" }; }
  function iniciarCompra(p) {
    verCurso(p);
    var id = eventId("ic");
    if (window.gtag) {
      window.gtag("event", "begin_checkout", { currency: "BRL", value: p.valor, items: [{ item_id: p.id, item_name: p.nome }] });
      window.gtag("event", "cursos_modal_aberto", { item_id: p.id, item_name: p.nome });
    }
    if (window.fbq) window.fbq("track", "InitiateCheckout", itens(p), { eventID: id });
    if (window.ttq) window.ttq.track("InitiateCheckout", itensTikTok(p), { event_id: id });
  }
  function dadosPagamento(p) {
    var id = eventId("api");
    if (window.gtag) window.gtag("event", "add_payment_info", { currency: "BRL", value: p.valor, items: [{ item_id: p.id, item_name: p.nome }] });
    if (window.fbq) window.fbq("track", "AddPaymentInfo", itens(p), { eventID: id });
    if (window.ttq) window.ttq.track("AddPaymentInfo", itensTikTok(p), { event_id: id });
  }
  function medidas() {
    if (!carregado || !window.__medidas) return;
    var fila = window.__medidas.splice(0);
    fila.forEach(function (m) {
      if (m.tipo === "ver_curso") return verCurso(m.dados);
      if (m.tipo === "abrir_pagamento") return iniciarCompra(m.dados);
      if (m.tipo === "dados_pagamento") return dadosPagamento(m.dados);
      if (window.gtag) window.gtag("event", m.tipo, m.dados);
    });
  }
  window.addEventListener("cursos-medida", medidas);

  // Cliques que levam a compra (so GA4)
  document.addEventListener("click", function (e) {
    var a = e.target && e.target.closest && e.target.closest('a[href^="/collections/"], a[href*="comprar="]');
    if (!a || !aceitou() || !window.gtag) return;
    var u = new URL(a.getAttribute("href"), location.origin);
    window.gtag("event", "cursos_clique_comprar", { destino: u.pathname, tipo: u.searchParams.has("comprar") ? "aula_teste" : "curso_completo" });
  }, true);

  function aviso() {
    var estilo = document.createElement("style");
    estilo.textContent =
      "#aviso-cookies{position:fixed;left:0;right:0;bottom:0;z-index:70;background:#1b151f;border-top:1px solid rgba(255,255,255,.14);box-shadow:0 -12px 40px rgba(0,0,0,.5);padding:14px 16px calc(14px + env(safe-area-inset-bottom,0px));max-height:70vh;overflow:auto;color:#f5efe8}" +
      "#aviso-cookies div.caixa{max-width:1180px;margin:0 auto;display:flex;flex-wrap:wrap;gap:12px;align-items:center}" +
      "#aviso-cookies p{flex:1 1 420px;margin:0;font:13px/1.5 Inter,system-ui,sans-serif;color:#d8ccd4}" +
      "#aviso-cookies strong{display:block;color:#f5efe8;font-size:14px;margin-bottom:2px}" +
      "#aviso-cookies a{color:#f0a26a}" +
      "#aviso-cookies .acoes{display:flex;gap:10px;flex:1 0 260px;justify-content:flex-end}" +
      "#aviso-cookies button{flex:1;max-width:180px;min-height:44px;border-radius:6px;font:600 14px Inter,system-ui,sans-serif;cursor:pointer;border:1px solid rgba(255,255,255,.28);background:transparent;color:#f5efe8}" +
      "#aviso-cookies button.sim{border:0;background:linear-gradient(135deg,#f2b67f 0%,#e0703a 55%,#b9471f 100%);color:#fff}";
    document.head.appendChild(estilo);

    var caixa = document.createElement("div");
    caixa.id = "aviso-cookies";
    caixa.setAttribute("role", "region");
    caixa.setAttribute("aria-label", "Aviso de cookies");
    caixa.innerHTML =
      '<div class="caixa"><p><strong>Este site usa cookies</strong>Os cookies de análise ajudam a entender o uso do site por meio do Google Analytics 4, Meta Pixel, TikTok Pixel e Microsoft Clarity. Eles só são ativados se você aceitar. <a href="/privacy">Política de Privacidade</a>.</p>' +
      '<div class="acoes"><button type="button" class="nao">Recusar</button><button type="button" class="sim">Aceitar</button></div></div>';
    document.body.appendChild(caixa);
    // Espaco no fim da pagina para o aviso nao esconder o ultimo botao
    document.body.style.paddingBottom = caixa.offsetHeight + "px";

    function responder(sim) {
      try { localStorage.setItem(CHAVE, JSON.stringify({ essential: true, functional: sim, analytics: sim })); } catch (e) {}
      caixa.remove();
      document.body.style.paddingBottom = "";
      window.dispatchEvent(new Event("cookie-consent-updated"));
      if (sim) {
        // Se o navegador bloquear o armazenamento, o aceite vale para esta visita.
        if (!carregado) { carregado = true; ga4(); meta(); tiktok(); clarity(); medidas(); }
      }
    }
    caixa.querySelector(".sim").addEventListener("click", function () { responder(true); });
    caixa.querySelector(".nao").addEventListener("click", function () { responder(false); });
  }

  if (escolha()) carregar();
  else aviso();
})();
