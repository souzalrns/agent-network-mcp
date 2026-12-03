import test from "node:test";
import assert from "node:assert/strict";
import { chavesConfiguradas, identificarChamador } from "../lib/mcpAuth.js";

const K1 = "k".repeat(20), K2 = "g".repeat(20), K3 = "x".repeat(20);

test("chave do Claude continua a funcionar", () => {
  assert.equal(identificarChamador(K1, { MCP_API_KEY: K1 }), "claude");
});
test("cada IA é identificada pelo nome", () => {
  const env = { MCP_API_KEY: K1, MCP_CLIENT_KEYS: `gpt:${K2}, gemini:${K3}` };
  assert.equal(identificarChamador(K2, env), "gpt");
  assert.equal(identificarChamador(K3, env), "gemini");
  assert.equal(identificarChamador(K1, env), "claude");
});
test("chave desconhecida ou revogada é recusada", () => {
  const env = { MCP_API_KEY: K1, MCP_CLIENT_KEYS: `gpt:${K2}` };
  assert.equal(identificarChamador(K3, env), null);
  assert.equal(identificarChamador(K2, { MCP_API_KEY: K1 }), null);
});
test("entradas inválidas são ignoradas (curtas, sem nome, nome 'claude')", () => {
  const env = { MCP_CLIENT_KEYS: `gpt:curta,:${K2},claude:${K3},ok:${K2}` };
  assert.deepEqual(chavesConfiguradas(env).map((c) => c.caller), ["ok"]);
});
test("sem nenhuma chave válida, nada é aceite", () => {
  assert.equal(chavesConfiguradas({}).length, 0);
  assert.equal(identificarChamador("", {}), null);
});
