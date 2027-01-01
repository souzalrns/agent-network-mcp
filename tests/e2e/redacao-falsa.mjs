// Redação fictícia para painel-integracao.local.mjs: confirma o bilhete no Command, como a verdadeira, e mostra o resultado.
import http from "node:http";
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost:3300");
  const r = await fetch("http://localhost:3200/api/command/redacao/validar", { method: "POST", body: JSON.stringify({ bilhete: url.searchParams.get("bilhete") }) });
  res.writeHead(r.status, { "content-type": "text/html; charset=utf-8" });
  res.end(`<h1>${r.ok ? "Entrada fictícia aceite" : "Entrada fictícia recusada"}</h1><p>${url.searchParams.get("para") === "/redacao/radar" ? "Radar" : "Painel"}</p>`);
}).listen(3300);
