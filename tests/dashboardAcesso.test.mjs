import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
process.env.SUPABASE_SERVICE_ROLE_KEY = "chave-de-teste-com-tamanho-suficiente";
const s = await import("../app/api/dashboard/_lib/session.js");
const sql = readFileSync(new URL("../memory/dashboard-acesso.sql", import.meta.url), "utf8");

// Base de dados mínima em memória: só o que session.js usa.
function fakeDb({ falha = false } = {}) {
  const linhas = [];
  const erro = falha ? { message: "indisponível" } : null;
  return { linhas, from: () => ({
    insert: async linha => { if (!erro) linhas.push(linha); return { error: erro }; },
    delete: () => ({
      lt: async (_, limite) => { for (let i = linhas.length; i--;) if (linhas[i].expira_em < limite) linhas.splice(i, 1); return { error: erro }; },
      eq: async (_, hash) => { const i = linhas.findIndex(l => l.token_hash === hash); if (i >= 0) linhas.splice(i, 1); return { error: erro }; },
    }),
    select: () => ({ eq: (_, hash) => ({ maybeSingle: async () => ({ data: linhas.find(l => l.token_hash === hash) ?? null, error: erro }) }) }),
  }) };
}
const pedido = headers => new Request("https://app.test/api", { headers });

test("sessão é aleatória, guardada só como hash e revogável", async () => {
  const db = fakeDb();
  const cookie = await s.criarSessao(db);
  assert.match(cookie, /^dash_session=[0-9a-f]{64}; HttpOnly; Secure; SameSite=Lax/);
  const par = cookie.split(";")[0], token = par.split("=")[1];
  assert.notEqual(db.linhas[0].token_hash, token);
  assert.equal(await s.sessaoValida(par, db), true);
  assert.equal(await s.sessaoValida(`outro=1; ${par}`, db), true);
  assert.match(await s.terminarSessao(par, db), /Max-Age=0/);
  assert.equal(await s.sessaoValida(par, db), false);
});
test("sessão expirada, ausente ou no formato antigo é recusada", async () => {
  const db = fakeDb(), token = "a".repeat(64);
  db.linhas.push({ token_hash: s.sha256(token), expira_em: new Date(Date.now() - 1000).toISOString() });
  assert.equal(await s.sessaoValida(`dash_session=${token}`, db), false);
  assert.equal(await s.sessaoValida(null, db), false);
  assert.equal(await s.sessaoValida(`dash_session=${Date.now() + 9e6}.${"b".repeat(64)}`, db), false);
});
test("falha da base de dados não é tratada como sessão válida", async () => {
  await assert.rejects(s.sessaoValida(`dash_session=${"a".repeat(64)}`, fakeDb({ falha: true })));
});
test("hash de senha tem sal próprio e o formato que a base de dados exige", () => {
  const a = s.gerarHashPassword("senha de teste longa"), b = s.gerarHashPassword("senha de teste longa");
  assert.match(a, /^[0-9a-f]{32}:[0-9a-f]{128}$/);
  assert.notEqual(a, b);
  assert.equal(s.verificarPassword("senha de teste longa", a), true);
  assert.equal(s.verificarPassword("outra senha qualquer", a), false);
});
test("pedidos de outros sites são recusados", () => {
  assert.equal(s.mesmaOrigem(pedido({ "sec-fetch-site": "same-origin" })), true);
  assert.equal(s.mesmaOrigem(pedido({ "sec-fetch-site": "cross-site", origin: "https://app.test", host: "app.test" })), false);
  assert.equal(s.mesmaOrigem(pedido({ origin: "https://mau.test", host: "app.test" })), false);
  assert.equal(s.mesmaOrigem(pedido({ host: "app.test" })), false);
  assert.equal(s.mesmaOrigem(pedido({ origin: "https://app.test", host: "app.test" })), true);
});
test("o endereço IP nunca é guardado em claro", () => {
  assert.match(s.origemAnonima(new Headers({ "x-real-ip": "203.0.113.7" })), /^[0-9a-f]{64}$/);
});
test("a emissão da ligação está vedada à API e ao servidor", () => {
  assert.match(sql, /revoke all on function public\.command_recuperar_acesso\(\) from public, anon, authenticated, service_role;/);
  assert.doesNotMatch(sql, /grant execute on function public\.command_recuperar_acesso/);
  assert.doesNotMatch(sql, /security definer/i);
});
