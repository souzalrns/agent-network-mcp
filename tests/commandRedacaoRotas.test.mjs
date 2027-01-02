// Rotas reais da entrada na redação d'O Bode, com base simulada e bilhetes fictícios.
import test from "node:test";
import assert from "node:assert/strict";
import { SUPABASE_URL } from "./_fakes.mjs";

process.env.SUPABASE_URL = SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = "chave-ficticia-de-teste";
process.env.EDITORIAL_URL = "https://redacao.test";
const entrar = await import("../app/api/command/redacao/route.js");
const validar = await import("../app/api/command/redacao/validar/route.js");

const base = {};
const reiniciar = extra => Object.assign(base, { sessao: true, falha: null, bilhetes: [], ...extra });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url), q = url.searchParams;
  const tabela = url.pathname.split("/").pop();
  if (base.falha === tabela) return Response.json({ message: "falha simulada" }, { status: 500 });
  if (tabela === "dashboard_sessoes") return Response.json(base.sessao ? [{ expira_em: new Date(Date.now() + 60_000).toISOString() }] : []);
  assert.equal(tabela, "command_bilhetes");
  if (init.method === "POST") { base.bilhetes.push(JSON.parse(init.body)); return new Response(null, { status: 201 }); }
  assert.equal(init.method, "DELETE");
  if (!q.has("token_hash")) return new Response(null, { status: 204 });
  const sai = base.bilhetes.filter(b => q.get("token_hash") === `eq.${b.token_hash}` && q.get("destino") === `eq.${b.destino}` && b.expira_em > q.get("expira_em").slice(3));
  base.bilhetes = base.bilhetes.filter(b => !sai.includes(b));
  return Response.json(sai.map(b => ({ destino: b.destino })));
};
const abrir = (para, site = "same-origin") => entrar.POST(new Request("http://teste/api/command/redacao", {
  method: "POST", headers: { cookie: `dash_session=${"a".repeat(64)}`, "sec-fetch-site": site }, body: new URLSearchParams({ para }),
}));
const confirmar = async corpo => { const r = await validar.POST(new Request("http://teste/api/command/redacao/validar", { method: "POST", body: JSON.stringify(corpo) })); return [r.status, (await r.json()).ok]; };

test("redação: com sessão abre a área pedida, e o bilhete só serve uma vez", async () => {
  reiniciar();
  const r = await abrir("/redacao/radar");
  const destino = new URL(r.headers.get("location"));
  assert.deepEqual([r.status, r.headers.get("cache-control"), destino.origin, destino.pathname, destino.searchParams.get("para")], [303, "no-store", "https://redacao.test", "/redacao/entrar/command", "/redacao/radar"]);
  const bilhete = destino.searchParams.get("bilhete");
  assert.deepEqual(await confirmar({ bilhete }), [200, true]);
  assert.deepEqual(await confirmar({ bilhete }), [401, false]);
});
test("redação: sem sessão volta ao login, outro site é recusado, e nenhum cria bilhete", async () => {
  reiniciar({ sessao: false });
  const r = await abrir("/redacao");
  assert.deepEqual([r.status, r.headers.get("location")], [303, "/command"]);
  reiniciar();
  assert.equal((await abrir("/redacao", "cross-site")).status, 403);
  assert.equal(base.bilhetes.length, 0);
});
test("redação: uma base em falha dá 503, nunca uma entrada", async () => {
  for (const falha of ["dashboard_sessoes", "command_bilhetes"]) {
    reiniciar({ falha });
    const r = await abrir("/redacao");
    assert.deepEqual([r.status, r.headers.get("location")], [503, null]);
  }
  assert.deepEqual(await confirmar({ bilhete: "a".repeat(43) }), [503, false]);
  for (const corpo of [null, {}, { bilhete: 1 }]) assert.deepEqual(await confirmar(corpo), [401, false]);
});
