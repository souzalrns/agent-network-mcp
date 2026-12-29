// Capacidades por credencial, testadas na rota real de /api/command/worker.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { base, configurar, credencial, criar, estado, ligar, parecer, pedir, reiniciar, reserva } from "./_commandFake.mjs";

const { commandWorkers, projectReady } = await import("../lib/commandWorkers.js");
beforeEach(reiniciar);

test("credencial só executora não reserva revisão, com role explícito ou omitido", async () => {
  const linha = criar({ status: "review", executor: "outro", artifact: "Texto" });
  assert.equal((await pedir("executor", { type: "claim", role: "review" })).status, 403);
  assert.equal(estado.acessos, 0, "a recusa acontece antes de tocar na base");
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
  ligar(false);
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

test("A=[execute,review] e B=[execute]: A não assume execução, porque só A fiscaliza", async () => {
  configurar([credencial("misto", ["execute", "review"]), credencial("executor", ["execute"])]);
  assert.equal(projectReady(commandWorkers(), "teste"), true);
  const linhas = [criar(), criar({ status: "correction", executor: "misto", artifact: "Texto" }),
    criar({ status: "running", executor: "misto", lease: reserva("execution", "misto", 1) }),
    criar({ status: "running", executor: "executor", lease: reserva("execution", "executor", 1) })];
  for (const pedido of [{ type: "claim" }, { type: "claim", role: "execute" }]) {
    assert.deepEqual(await pedir("misto", pedido), { status: 200, task: null });
  }
  assert.deepEqual(linhas.map(l => l.revision), [0, 0, 0, 0], "nova, correção e retomas ficam intactas");

  // B executa e A fiscaliza: o fluxo legítimo continua.
  const { task } = await pedir("executor", { type: "claim" });
  assert.equal(task.id, linhas[0].id);
  await pedir("executor", { type: "submit", missionId: task.id, lease: task.lease.id, artifact: "Texto" });
  assert.equal((await pedir("executor", { type: "claim", role: "review" })).status, 403);
  const revisao = (await pedir("misto", { type: "claim" })).task;
  assert.equal(revisao.id, task.id);
  assert.equal((await pedir("misto", { ...parecer, missionId: task.id, lease: revisao.lease.id })).status, 200);
  assert.equal(linhas[0].mission.status, "validated");
});

test("um fiscalizador de outro projeto não conta como parceiro", async () => {
  configurar([credencial("misto", ["execute", "review"]), credencial("executor", ["execute"]), credencial("fiscal", ["review"], ["vizinho"])]);
  criar();
  assert.equal((await pedir("misto", { type: "claim" })).task, null);
  configurar([credencial("misto", ["execute", "review"]), credencial("executor", ["execute"]), credencial("fiscal", ["review"])]);
  assert.notEqual((await pedir("misto", { type: "claim" })).task, null);
});
