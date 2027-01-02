import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { IAS, novaChave } from "../lib/commandChaves.mjs";
const { activeWorkers, authenticateWorker } = await import("../lib/commandWorkers.js");
const ler = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");
const db = (data, error = null) => ({ from: () => ({ select: async () => ({ data, error }) }) });
const h = "a".repeat(64), h2 = "b".repeat(64);

test("a chave é aleatória e o resumo é o SHA-256 que o servidor confere", async () => {
  const { chave, resumo } = await novaChave();
  assert.match(chave, /^[0-9a-f]{64}$/);
  assert.equal(resumo, createHash("sha256").update(chave).digest("hex"));
  assert.notEqual((await novaChave()).chave, chave);
  const ws = await activeWorkers(db([{ provider: "gemini", token_sha256: resumo, projects: ["teste-command"] }]));
  assert.equal(authenticateWorker(ws, `Bearer ${chave}`).provider, "gemini");
  assert.equal(authenticateWorker(ws, `Bearer ${resumo}`), null); // o resumo não serve para entrar
});
test("a chave do Command substitui a antiga da mesma IA e mantém as outras; falha da base não abre a porta", async () => {
  process.env.COMMAND_WORKERS = JSON.stringify([{ provider: "openai", tokenSha256: h, projects: ["x"], roles: ["execute"] }, { provider: "anthropic", tokenSha256: h2, projects: ["x"], roles: ["review"] }]);
  const ws = await activeWorkers(db([{ provider: "openai", token_sha256: "c".repeat(64), projects: ["x"] }]));
  assert.deepEqual(ws.map(w => [w.provider, w.tokenSha256[0]]), [["anthropic", "b"], ["openai", "c"]]);
  const revogada = await activeWorkers(db([{ provider: "openai", token_sha256: "c".repeat(64), projects: ["x"], revogada_em: "2027-01-01" }]));
  assert.deepEqual(revogada.map(w => w.provider), ["anthropic"]); // a antiga não volta
  await assert.rejects(activeWorkers(db(null, { message: "x" })));
  delete process.env.COMMAND_WORKERS;
});
test("o servidor só aceita o resumo; a página não guarda nem regista a chave", () => {
  const rota = ler("app/api/command/chaves/route.js"), pagina = ler("app/command/chaves.js");
  assert.match(rota, /tokenSha256: z\.string\(\)\.regex\(\/\^\[0-9a-f\]\{64\}\$\/\) \}\)\.strict\(\)/);
  assert.match(pagina, /api\("POST", \{ provider: ia\.id, tokenSha256: resumo \}\)/);
  assert.doesNotMatch(pagina, /localStorage|sessionStorage|console\./);
  assert.ok(IAS.some(ia => ia.id === "gemini"));
});
