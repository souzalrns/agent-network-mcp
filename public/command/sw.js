// Service worker restricted to the Command navigation. Intentionally network-only:
// financial records, conversations, authenticated responses and approvals are never cached.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));

const offlineHtml = `<!doctype html><html lang="pt"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>LRNS Command — Sem ligação</title></head><body style="font:16px/1.5 system-ui,sans-serif;background:#f4f6fa;color:#173864;padding:24px;max-width:480px;margin:auto"><h1>Sem ligação à internet</h1><p>O LRNS Command precisa de uma ligação para consultar dados privados e registar decisões. Não foi guardada nenhuma informação empresarial offline.</p><p><a href="/command" style="color:#173864;font-weight:bold">Tentar novamente</a></p></body></html>`;

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !/^\/command\/?$/.test(url.pathname)) return;
  event.respondWith(fetch(request, { cache: "no-store" }).catch(() => new Response(offlineHtml, {
    status: 503,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
    },
  })));
});
