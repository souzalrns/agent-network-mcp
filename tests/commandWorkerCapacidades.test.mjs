// Capacidades por credencial, testadas na rota real de /api/command/worker.
// O Supabase é simulado em memória (fetch); nenhum serviço nem IA é chamado.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { SUPABASE_URL } from "./_fakes.mjs";

process.env.SUPABASE_URL = SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = "ficticia";
const { POST } = await import("../app/api/command/worker/route.js");
const { commandWorkers, projectReady } = await import("../lib/commandWorkers.js");

const token = { executor: "e".repeat(40), fiscal: "f".repeat(40), misto: "m".repeat(40) };
const credencial = (nome, roles, projects = ["teste"]) => ({
  provider: nome, projects, roles, tokenSha256: createHash("sha256").update(token[nome]).digest("hex"),
});
const base = () => [credencial("executor", ["execute"]), credencial("fiscal", ["review"])];
const configurar = workers => { process.env.COMMAND_WORKERS = JSON.stringify(workers); };

let missoes, ligada, acessos;

// Avalia só os operadores que a rota usa no filtro `or` do PostgREST.
function cumpre(m, filtro) {
  if (filtro.startsWith("and(")) return partir(filtro.slice(4, -1)).every(f => cumpre(m, f));
  const [, campo, op, valor] = filtro.match(/^(.+?)\.(eq|neq|is|lte)\.(.+)$/) ?? assert.fail(`filtro não previsto: ${filtro}`);
  const real = { "mission->>status": m.status, "mission->>executor": m.executor, "mission->>lease": m.lease, "mission->lease->expiresAt": m.lease?.expiresAt }[campo];
  if (op === "is") return real == null;
  if (real == null) return false;
  return op === "eq" ? real === valor : op === "neq" ? real !== valor : real <= Number(valor);
}
function partir(texto) {
  const partes = [""];
  let nivel = 0;
  for (const c of texto) {
    if (c === "(") nivel++;
    if (c === ")") nivel--;
    if (c === "," && !nivel) partes.push(""); else partes[partes.length - 1] += c;
  }
  return partes;
}

globalThis.fetch = async (input, init = {}) => {
  acessos++;
  const url = new URL(typeof input === "string" ? input : input.url);
  const q = nome => url.searchParams.get(nome)?.replace(/^eq\./, "");
  if (url.pathname.endsWith("/project_state")) return Response.json(ligada ? [{ value: { ligada: true } }] : []);
  assert.ok(url.pathname.endsWith("/command_missions"), url.pathname);
  let linhas = missoes.filter(l => l.project_id === q("project_id") && (!q("id") || l.id === q("id")));
  if (init.method === "PATCH") {
    linhas = linhas.filter(l => l.revision === Number(q("revision")));
    for (const l of linhas) Object.assign(l, JSON.parse(init.body));
  } else if (url.searchParams.get("or")) {
    const filtros = partir(url.searchParams.get("or").slice(1, -1));
    linhas = linhas.filter(l => filtros.some(f => cumpre(l.mission, f)));
  }
  return Response.json(structuredClone(linhas));
};

const criar = (mission = {}) => {
  const linha = { id: randomUUID(), project_id: "teste", revision: 0, mission: { status: "queued", objective: "Resumo fictício", criteria: ["Indicar a fonte"], additionalBudget: 0, ...mission } };
  missoes.push(linha);
  return linha;
};
const pedir = async (quem, corpo) => {
  const r = await POST(new Request("http://teste/api/command/worker", {
    method: "POST", headers: { Authorization: `Bearer ${token[quem]}` }, body: JSON.stringify({ project: "teste", ...corpo }),
  }));
  return { ...(await r.json()), status: r.status };
};
const reserva = (role, provider, expiresAt = Date.now() + 60_000) => ({ id: randomUUID(), role, provider, expiresAt });
const parecer = { type: "review", conformity: true, quality: true, evidence: ["Fonte indicada"] };

beforeEach(() => { missoes = []; ligada = true; acessos = 0; configurar(base()); });

test("credencial só executora não reserva revisão, com role explícito ou omitido", async () => {
  const linha = criar({ status: "review", executor: "outro", artifact: "Texto" });
  assert.equal((await pedir("executor", { type: "claim", role: "review" })).status, 403);
  assert.equal(acessos, 0, "a recusa acontece antes de tocar na base");
  for (const pedido of [{ type: "claim" }, { type: "claim", role: "execute" }]) {
    assert.deepEqual(await pedir("executor", pedido), { status: 200, task: null });
  }
  assert.equal(linha.revision, 0);
});

test("credencial só executora não envia revisão, mesmo com uma reserva de revisão em seu nome", async () => {
  const lease = reserva("review", "executor");
  const linha = criar({ status: "review", executor: "outro", artifact: "Texto", lease });
  assert.equal((await pedir("executor", { ...parecer, missionId: linha.id, lease: lease.id })).status, 403);
  assert.equal(linha.revision, 0);
});

test("credencial só revisora não reserva execução nem correção, com role explícito ou omitido", async () => {
  const linhas = [criar(), criar({ status: "correction", executor: "fiscal" }),
    criar({ status: "running", executor: "outro", lease: reserva("execution", "outro", 1) })];
  assert.equal((await pedir("fiscal", { type: "claim", role: "execute" })).status, 403);
  for (const pedido of [{ type: "claim" }, { type: "claim", role: "review" }]) {
    assert.deepEqual(await pedir("fiscal", pedido), { status: 200, task: null });
  }
  assert.deepEqual(linhas.map(l => l.revision), [0, 0, 0]);
});

test("credencial só revisora não envia artefacto, mesmo com uma reserva de execução em seu nome", async () => {
  const lease = reserva("execution", "fiscal");
  const linha = criar({ status: "running", executor: "fiscal", lease });
  assert.equal((await pedir("fiscal", { type: "submit", missionId: linha.id, lease: lease.id, artifact: "Texto" })).status, 403);
  assert.equal(linha.revision, 0);
});

test("role desconhecido, ou role num envio, é recusado como pedido inválido", async () => {
  const lease = reserva("review", "executor");
  const linha = criar({ status: "review", executor: "outro", artifact: "Texto", lease });
  assert.equal((await pedir("executor", { type: "claim", role: "admin" })).status, 400);
  assert.equal((await pedir("executor", { type: "claim", roles: ["review"] })).status, 400);
  assert.equal((await pedir("executor", { ...parecer, role: "review", missionId: linha.id, lease: lease.id })).status, 400);
  assert.equal(linha.revision, 0);
});

test("fluxo válido completo: executar, recusar, corrigir e validar, com ou sem role", async () => {
  const linha = criar();
  const passo = async (quem, role, envio) => {
    const { task } = await pedir(quem, { type: "claim", ...(role ? { role } : {}) });
    assert.equal(task.id, linha.id);
    return pedir(quem, { ...envio, missionId: task.id, lease: task.lease.id });
  };
  assert.equal((await passo("executor", "execute", { type: "submit", artifact: "Sem fonte" })).status, 200);
  assert.equal(linha.mission.status, "review");
  assert.equal((await passo("fiscal", "review", { ...parecer, conformity: false })).status, 200);
  assert.equal(linha.mission.status, "correction");
  assert.equal((await passo("executor", null, { type: "submit", artifact: "Fonte: exemplo" })).status, 200);
  assert.equal((await passo("fiscal", null, parecer)).status, 200);
  assert.equal(linha.mission.status, "validated");
  assert.equal(linha.mission.review.provider, "fiscal");
});

test("credencial com as duas capacidades: role restringe e a autorrevisão continua recusada", async () => {
  configurar([...base(), credencial("misto", ["execute", "review"])]);
  const fila = criar();
  assert.equal((await pedir("misto", { type: "claim", role: "review" })).task, null);
  const { task } = await pedir("misto", { type: "claim" });
  assert.equal(task.id, fila.id);
  await pedir("misto", { type: "submit", missionId: task.id, lease: task.lease.id, artifact: "Texto" });
  assert.equal((await pedir("misto", { type: "claim" })).task, null, "não revê a própria entrega");
  const alheia = criar({ status: "review", executor: "executor", artifact: "Texto" });
  assert.equal((await pedir("misto", { type: "claim", role: "execute" })).task, null);
  assert.equal((await pedir("misto", { type: "claim" })).task.id, alheia.id);
});

test("mantém-se a recusa por projeto, credencial, parada e reserva inválida ou expirada", async () => {
  assert.equal((await pedir("executor", { type: "claim", project: "outro" })).status, 403);
  assert.equal((await pedir("executor", { type: "claim", project: "vianna-gestao" })).status, 403);
  assert.equal((await pedir("misto", { type: "claim" })).status, 401);

  const lease = reserva("execution", "executor");
  const linha = criar({ status: "running", executor: "executor", lease });
  const envio = { type: "submit", missionId: linha.id, artifact: "Texto" };
  assert.equal((await pedir("executor", { ...envio, lease: randomUUID() })).status, 409);
  linha.mission.lease.expiresAt = 1;
  assert.equal((await pedir("executor", { ...envio, lease: lease.id })).status, 409);
  assert.equal(linha.revision, 0);
  ligada = false;
  assert.equal((await pedir("executor", { type: "claim" })).status, 423);
});

test("uma reserva expirada continua a ser retomada por quem tem a capacidade", async () => {
  const execucao = criar({ status: "running", executor: "outro", lease: reserva("execution", "outro", 1) });
  assert.equal((await pedir("executor", { type: "claim" })).task.id, execucao.id);
  const revisao = criar({ status: "review", executor: "outro", artifact: "Texto", lease: reserva("review", "outro-fiscal", 1) });
  assert.equal((await pedir("fiscal", { type: "claim" })).task.id, revisao.id);
});

test("configuração sem capacidades, vazia ou desconhecida falha fechada", async () => {
  for (const roles of [undefined, [], ["admin"], "execute"]) {
    configurar([credencial("executor", roles), credencial("fiscal", ["review"])]);
    assert.deepEqual(commandWorkers(), []);
    assert.equal((await pedir("executor", { type: "claim" })).status, 503);
  }
});

test("o projeto precisa de executor e fiscalizador de fornecedores diferentes", async () => {
  const pronto = (...workers) => projectReady(workers, "teste");
  assert.equal(pronto(...base()), true);
  assert.equal(pronto(credencial("executor", ["execute"]), credencial("misto", ["execute"])), false);
  assert.equal(pronto(credencial("fiscal", ["review"]), credencial("misto", ["review"])), false);
  assert.equal(pronto(credencial("misto", ["execute", "review"])), false);
  assert.equal(pronto(credencial("misto", ["execute", "review"]), credencial("fiscal", ["review"])), true);
  configurar([credencial("executor", ["execute"]), credencial("misto", ["execute"])]);
  assert.equal((await pedir("executor", { type: "claim" })).status, 503);
});
