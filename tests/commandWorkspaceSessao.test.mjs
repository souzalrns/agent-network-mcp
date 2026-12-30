// Rota real, base simulada: sem sessão válida não há leitura nem gravação.
import test from "node:test";
import assert from "node:assert/strict";
import { SUPABASE_URL } from "./_fakes.mjs";

process.env.SUPABASE_URL = SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = "chave-ficticia-de-teste";
const { GET, POST } = await import("../app/api/command/workspace/route.js");
let sessao, falha, tabelas;
globalThis.fetch = async input => {
  const tabela = new URL(typeof input === "string" ? input : input.url).pathname.split("/").pop();
  if (tabela === "dashboard_sessoes") return falha ? Response.json({ message: "falha" }, { status: 500 })
    : Response.json(sessao ? [{ expira_em: new Date(Date.now() + 60_000).toISOString() }] : []);
  tabelas.push(tabela);
  return Response.json([]);
};
const pedido = (method, cookie) => new Request("http://teste/api/command/workspace", { method, headers: { ...(cookie ? { cookie } : {}), origin: "http://teste", host: "teste", "sec-fetch-site": "same-origin" }, ...(method === "POST" ? { body: JSON.stringify({ type: "direction", project: "a", body: "x" }) } : {}) });
const cookie = `dash_session=${"a".repeat(64)}`;

test("sem sessão, com sessão inválida ou com a verificação em falha, nada é lido nem gravado", async () => {
  for (const [estado, c, status] of [["ok", null, 401], ["ok", cookie, 401], ["falha", cookie, 503]]) {
    sessao = false; falha = estado === "falha"; tabelas = [];
    assert.equal((await GET(pedido("GET", c))).status, status);
    assert.equal((await POST(pedido("POST", c))).status, status);
    assert.deepEqual(tabelas, []);
  }
});
test("com sessão válida a leitura funciona", async () => {
  sessao = true; falha = false; tabelas = [];
  assert.equal((await GET(pedido("GET", cookie))).status, 200);
  assert.ok(tabelas.includes("projects"));
});
