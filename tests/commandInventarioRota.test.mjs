// Rota real do inventário, com uma base simulada. Dados fictícios.
import test from "node:test";
import assert from "node:assert/strict";
import { SUPABASE_URL } from "./_fakes.mjs";

process.env.SUPABASE_URL = SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = "chave-ficticia-de-teste";
const { GET } = await import("../app/api/command/inventory/route.js");

const base = {};
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  const tabela = url.pathname.split("/").pop(), q = url.searchParams;
  assert.equal(init.method ?? "GET", "GET", "o inventário só lê");
  if (tabela === "dashboard_sessoes") return Response.json(base.sessao ? [{ expira_em: new Date(Date.now() + 60_000).toISOString() }] : []);
  base.pedidos.push({ tabela, q });
  if (base.falha === tabela) return Response.json({ message: "falha simulada" }, { status: 500 });
  assert.equal(q.get("order"), "id.asc");
  const depois = q.get("gt") ?? q.get("id")?.replace(/^gt\./, "");
  const linhas = base[tabela].filter(l => !depois || l.id > depois).sort((a, b) => a.id < b.id ? -1 : 1);
  return Response.json(linhas.slice(0, Math.min(Number(q.get("limit")), base.maxServidor)));
};
const reiniciar = () => Object.assign(base, { sessao: true, falha: null, maxServidor: 1000, pedidos: [], projects: [{ id: "sst", name: "SST", status: "aberto" }], pendencias_negocio: [] });
const pedir = async () => { const r = await GET(new Request("http://teste/api/command/inventory", { headers: { cookie: `dash_session=${"a".repeat(64)}` } })); return { s: r.status, cache: r.headers.get("cache-control"), d: await r.json() }; };
const muitas = n => Array.from({ length: n }, (_, i) => ({ id: String(i).padStart(6, "0"), titulo: `T${i}`, area_slug: "sst", status: i % 2 ? "concluido" : "pendente", updated_at: "2026-01-01" }));

test("mais de 1.000 pendências: chegam todas, uma só vez", async () => {
  reiniciar();
  base.pendencias_negocio = muitas(2301);
  const { s, d, cache } = await pedir();
  assert.deepEqual([s, cache, d.completo], [200, "no-store", true]);
  assert.equal(new Set(d.itens[0].pendencias.map(p => p.id)).size, 2301);
  assert.deepEqual([d.itens[0].pendencias.length, d.itens[0].abertas, d.itens[0].porEstado], [2301, 1151, { pendente: 1151, concluido: 1150 }]);
});
test("um servidor que devolve páginas mais curtas não esconde o resto", async () => {
  reiniciar();
  base.maxServidor = 100;
  base.pendencias_negocio = muitas(250);
  assert.equal((await pedir()).d.itens[0].pendencias.length, 250);
});
test("a consulta à base já deixa a Vianna Gestão de fora", async () => {
  reiniciar();
  await pedir();
  const pedidos = base.pedidos.filter(p => p.tabela === "pendencias_negocio");
  assert.ok(pedidos.length && pedidos.every(p => p.q.get("or") === "(area_slug.is.null,area_slug.not.ilike.*vianna*gest*)"));
});
test("sem sessão não lê nada; com uma fonte em falha não mostra dados a meio", async () => {
  reiniciar();
  base.sessao = false;
  assert.equal((await pedir()).s, 401);
  assert.equal(base.pedidos.length, 0);
  for (const tabela of ["projects", "pendencias_negocio"]) {
    reiniciar();
    base.falha = tabela;
    const { s, d } = await pedir();
    assert.deepEqual([s, d.itens], [503, undefined]);
  }
});
