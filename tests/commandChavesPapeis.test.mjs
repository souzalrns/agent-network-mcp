// Chaves do ecrã Chaves + COMMAND_WORKERS: uma só regra no servidor, com a rota real do worker.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { base, configurar, criar, credencial, estado, ligar, mudar, parecer, pedir, reiniciar, reserva, token } from "./_commandFake.mjs";
import { activeWorkers, projectReady } from "../lib/commandWorkers.js";
const T = "teste-command", sha = t => createHash("sha256").update(t).digest("hex");
const chave = (provider, nome, extra) => ({ provider, token_sha256: sha(token[nome]), projects: [T], revogada_em: null, ...extra });
const db = linhas => ({ from: () => ({ select: async () => ({ data: linhas, error: null }) }) });
const preparar = (chaves, env = []) => { reiniciar(); estado.chaves = chaves; configurar(env); ligar(true, T); };
const em = (quem, corpo) => pedir(quem, { project: T, ...corpo });

test("chave sem papel atribuído: o ping autentica e mais nada; o projeto não fica pronto", async () => {
  const chaves = [chave("outra-ia", "misto"), chave("gemini", "executor")];
  preparar(chaves);
  assert.equal((await em("misto", { type: "ping" })).status, 200);
  assert.equal((await em("misto", { type: "claim" })).status, 403);
  assert.equal((await em("misto", { type: "claim", role: "review" })).status, 403);
  assert.equal(projectReady(await activeWorkers(db(chaves)), T), false);
});
test("o Gemini só executa, e o papel pedido não o amplia", async () => {
  preparar([chave("gemini", "executor"), chave("openai", "fiscal")]);
  const linha = criar({}, T);
  assert.equal((await em("executor", { type: "claim", role: "review" })).status, 403);
  const r = await em("executor", { type: "claim" });
  assert.equal(r.task.id, linha.id);
  assert.equal((await em("executor", { type: "submit", missionId: linha.id, lease: r.task.lease.id, artifact: "Texto" })).status, 200);
  assert.equal((await em("executor", { ...parecer, missionId: linha.id, lease: r.task.lease.id })).status, 403);
  const f = await em("fiscal", { type: "claim" });
  assert.equal((await em("fiscal", { ...parecer, missionId: linha.id, lease: f.task.lease.id })).status, 200);
  assert.equal(linha.mission.status, "validated");
});
test("autorrevisão recusada mesmo a quem pode fiscalizar", async () => {
  preparar([chave("openai", "misto"), chave("anthropic", "fiscal")]);
  const linha = criar({ status: "review", executor: "openai", artifact: "x", lease: reserva("review", "openai") }, T);
  assert.notEqual((await em("misto", { ...parecer, missionId: linha.id, lease: linha.mission.lease.id })).status, 200);
  assert.equal(linha.mission.status, "review");
});
test("as chaves da tabela só valem no projeto de teste, mesmo que a linha diga outro", async () => {
  preparar([chave("gemini", "executor", { projects: [T, "teste"] }), chave("openai", "fiscal", { projects: ["teste"] })]);
  assert.equal((await pedir("executor", { type: "claim" })).status, 403);
  assert.equal((await pedir("fiscal", { type: "claim" })).status, 403);
});
test("parada geral ou do projeto impede reserva e entrega com chaves da tabela", async () => {
  for (const alvo of [undefined, T]) {
    preparar([chave("gemini", "executor"), chave("openai", "fiscal")]);
    const linha = criar({}, T);
    const { task } = await em("executor", { type: "claim" });
    assert.equal((await mudar({ ligada: false, ...(alvo ? { project: alvo } : {}) })).status, 200);
    assert.equal((await em("executor", { type: "claim" })).status, 423);
    assert.equal((await em("executor", { type: "submit", missionId: linha.id, lease: task.lease.id, artifact: "x" })).status, 423);
    assert.equal(linha.mission.status, "running");
  }
});
test("revogada ou trocada, a chave antiga da variável não volta, nem com outro nome", async () => {
  preparar([chave("executor", "executor2", { revogada_em: "2027-01-01" })], base([T]));
  assert.equal((await em("executor", { type: "ping" })).status, 401); // a da variável, da mesma IA
  assert.equal((await em("executor2", { type: "ping" })).status, 401); // a revogada
  preparar([chave("gemini", "executor", { revogada_em: "2027-01-01" })], [...base([T])]); // mesmo segredo, outro nome na variável
  assert.equal((await em("executor", { type: "ping" })).status, 401);
  preparar([chave("executor", "executor2")], base([T])); // rodada
  assert.equal((await em("executor", { type: "ping" })).status, 401);
  assert.equal((await em("executor2", { type: "ping" })).status, 200);
});
test("as duas fontes coexistem; se a tabela falhar, ninguém entra", async () => {
  preparar([chave("gemini", "executor2")], [credencial("fiscal", ["review"], [T]), credencial("executor", ["execute"], ["teste"])]);
  criar({}, T);
  assert.ok((await em("executor2", { type: "claim" })).task);
  estado.falhaChaves = true;
  assert.equal((await em("fiscal", { type: "ping" })).status, 503);
  assert.equal((await em("executor2", { type: "claim" })).status, 503);
});
