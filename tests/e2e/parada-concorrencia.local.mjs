// Corridas entre parar, reservar, entregar e religar, com as rotas reais e Postgres/PostgREST reais.
// Nenhuma IA é chamada e os dados são fictícios. Recusa-se a correr fora desta máquina.
// Uso: POSTGREST_URL=http://127.0.0.1:3999 node tests/e2e/parada-concorrencia.local.mjs [voltas]
// A base precisa de memory/schema.sql, memory/command.sql e das tabelas `projects` e `dashboard_sessoes`.
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as esperar } from "node:timers/promises";

const alvo = new URL(process.env.POSTGREST_URL ?? "http://127.0.0.1:3999");
if (!["127.0.0.1", "localhost"].includes(alvo.hostname)) throw new Error("Só corre contra um PostgREST local.");
process.env.SUPABASE_URL = "http://supabase.test";
process.env.SUPABASE_SERVICE_ROLE_KEY = "chave-ficticia-de-teste";
const fetchReal = globalThis.fetch;
const rest = (caminho, init = {}) => {
  const headers = new Headers(init.headers);
  headers.delete("authorization"); headers.delete("apikey");
  if (init.body) headers.set("content-type", "application/json");
  return fetchReal(new URL(caminho, alvo), { ...init, headers });
};
globalThis.fetch = (input, init) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  if (url.origin !== process.env.SUPABASE_URL) throw new Error(`Pedido inesperado: ${url.origin}`);
  return rest(url.pathname.replace("/rest/v1", "") + url.search, init);
};
const ok = async r => { if (!r.ok) throw new Error(`${r.status} ${await r.text()}`); return r; };
const gravar = (tabela, linhas) => rest(`/${tabela}`, { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify(linhas) }).then(ok);
const missoes = async () => (await ok(await rest("/command_missions?select=id,mission&order=id"))).json();

const token = { executor: "e".repeat(40), fiscal: "f".repeat(40) };
const sha = t => createHash("sha256").update(t).digest("hex");
process.env.COMMAND_WORKERS = JSON.stringify([["executor", "execute"], ["fiscal", "review"]]
  .map(([provider, role]) => ({ provider, tokenSha256: sha(token[provider]), projects: ["teste"], roles: [role] })));
const sessao = "a".repeat(64);
const { POST: worker } = await import("../../app/api/command/worker/route.js");
const { POST: pausa } = await import("../../app/api/command/pausa/route.js");
const pedir = async (quem, corpo) => {
  const r = await worker(new Request("http://teste/w", { method: "POST", headers: { Authorization: `Bearer ${token[quem]}` }, body: JSON.stringify({ project: "teste", ...corpo }) }));
  return { s: r.status, d: await r.json() };
};
const mudar = async corpo => {
  const r = await pausa(new Request("http://teste/p", { method: "POST", headers: { cookie: `dash_session=${sessao}`, "sec-fetch-site": "same-origin" }, body: JSON.stringify(corpo) }));
  return { s: r.status, d: await r.json() };
};
const mudarOk = async corpo => {
  const r = await mudar(corpo);
  if (r.s !== 200) throw new Error(`pausa ${r.s}: ${JSON.stringify(r.d)}`);
};

await gravar("projects", [{ id: "teste", name: "Teste" }, { id: "lrnsdigital", name: "Interno" }]);
await gravar("dashboard_sessoes", [{ token_hash: sha(sessao), expira_em: new Date(Date.now() + 3_600_000).toISOString() }]);

const voltas = Number(process.argv[2] ?? 60);
const total = { gravadas: 0, recusadas: 0, violacoes: 0 };
for (let v = 0; v < voltas; v++) {
  await ok(await rest("/command_missions?id=not.is.null", { method: "DELETE" }));
  await mudarOk({ ligada: true });
  await mudarOk({ ligada: true, project: "teste" });
  const contrato = { objective: "Resumo fictício", criteria: ["Indicar a fonte"], additionalBudget: 0 };
  const entregas = Array.from({ length: 8 }, () => ({ id: randomUUID(), lease: randomUUID() }));
  await gravar("command_missions", [
    ...Array.from({ length: 8 }, () => ({ project_id: "teste", mission: { ...contrato, status: "queued" } })),
  ]);
  await gravar("command_missions", entregas.map(e => ({ id: e.id, project_id: "teste", mission: { ...contrato, status: "running", executor: "executor",
    lease: { id: e.lease, role: "execution", provider: "executor", expiresAt: Date.now() + 300_000 } } })));

  const pedidos = [
    ...entregas.map(e => () => pedir("executor", { type: "submit", missionId: e.id, lease: e.lease, artifact: "Texto" })),
    ...Array.from({ length: 6 }, () => () => pedir("executor", { type: "claim" })),
    ...Array.from({ length: 4 }, () => () => pedir("fiscal", { type: "claim" })),
  ].map(async f => { await esperar(Math.random() * 25); return f(); });
  await esperar(Math.random() * 25);
  await mudarOk(v % 2 ? { ligada: false } : { ligada: false, project: "teste" });
  // A partir daqui a parada está confirmada: nada mais pode mudar.
  const confirmado = JSON.stringify(await missoes());
  const respostas = await Promise.all(pedidos);
  if (JSON.stringify(await missoes()) !== confirmado) total.violacoes++;
  for (const { s, d } of respostas) {
    if (![200, 409, 423].includes(s)) throw new Error(`resposta inesperada ${s}`);
    if (s === 200 && (d.status || d.task)) total.gravadas++; else total.recusadas++;
  }
}
console.log(JSON.stringify({ voltas, ...total }));
if (!total.gravadas || !total.recusadas) throw new Error("O teste não chegou a cruzar a parada com os pedidos.");

// Parar e religar ao mesmo tempo, no mesmo âmbito. Uma parada com 200 nunca pode trazer o
// interruptor ligado, e um 409 só pode aparecer porque o religar entrou depois dela.
const religar = { confirmadas: 0, conflitos: 0, falsas: 0 };
for (let v = 0; v < voltas; v++) {
  const ambito = v % 2 ? {} : { project: "teste" };
  await mudarOk({ ligada: true });
  await mudarOk({ ligada: true, project: "teste" });
  const [parar, ligar] = await Promise.all([
    mudar({ ligada: false, ...ambito }),
    esperar(Math.random() * 25).then(() => mudar({ ligada: true, ...ambito })),
  ]);
  if (ligar.s !== 200 || ![200, 409].includes(parar.s)) throw new Error(`resposta inesperada ${parar.s}/${ligar.s}`);
  if (parar.s === 409) religar.conflitos++;
  else if (parar.d.ligada !== false || parar.d.projeto === true) religar.falsas++;
  else religar.confirmadas++;
}
console.log(JSON.stringify({ religar }));
if (!religar.conflitos || !religar.confirmadas) throw new Error("O teste não chegou a cruzar a parada com o religar.");
process.exitCode = total.violacoes || religar.falsas ? 1 : 0;
