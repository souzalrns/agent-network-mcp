import test from "node:test";
import assert from "node:assert/strict";
import { montarInventario, TIPOS } from "../lib/commandInventory.mjs";
import { AGENTS } from "../lib/agents.js";
import { execucaoLigada } from "../lib/commandPausa.js";
import { buildExecutionPrompt, checkClaudeLogin, claudeArgs, claudeEnv, runClaude } from "../lib/commandClaude.mjs";
import { lerFila } from "../scripts/fila-trabalho.mjs";

const pend = (id, area_slug, extra = {}) => ({ id, titulo: `T${id}`, area_slug, prioridade: "media", status: "pendente", bloqueado_por: null, requer_intervencao_humana: false, updated_at: "2026-01-01", ...extra });

test("todos os projetos dos agentes têm tipo definido, menos os excluídos", () => {
  const inv = montarInventario(Object.keys(AGENTS).map(id => ({ id, name: id, status: "aberto" })), []);
  assert.equal(inv.itens.some(i => i.id === "vianna-gestao"), false);
  assert.deepEqual(inv.itens.filter(i => i.tipo === "por_classificar"), []);
  assert.ok(inv.itens.every(i => TIPOS[i.tipo]));
});
test("a próxima ação vem das pendências: desbloqueada e prioritária primeiro", () => {
  const inv = montarInventario([{ id: "sst", name: "SST", status: "aberto" }], [
    pend("1", "sst-portugal", { prioridade: "alta", bloqueado_por: "externo" }), pend("2", "sst-portugal"),
    pend("3", "sst-portugal", { prioridade: "alta", requer_intervencao_humana: true }), pend("4", "sst-portugal", { status: "concluido" }),
  ]);
  const [i] = inv.itens;
  assert.equal(i.proximaAcao.id, "3");
  assert.deepEqual([i.abertas, i.bloqueadas, i.decisoesHumanas, i.estadoComprovado], [3, 1, 1, "por confirmar"]);
});
test("nada é inventado: sem pendências não há próxima ação e áreas desconhecidas ficam à parte", () => {
  const inv = montarInventario([{ id: "novo", name: "Novo" }], [pend("9", "area-estranha"), pend("8", "vianna-gestao")]);
  assert.equal(inv.itens[0].proximaAcao, null);
  assert.equal(inv.itens[0].tipo, "por_classificar");
  assert.deepEqual(inv.semProjeto.map(p => p.id), ["9"]);
});
test("a execução só está ligada com ordem explícita", async () => {
  const db = r => ({ from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => r }) }) }) }) });
  assert.equal(await execucaoLigada(db({ data: null })), false);
  assert.equal(await execucaoLigada(db({ data: { value: { ligada: "true" } } })), false);
  assert.equal(await execucaoLigada(db({ data: { value: { ligada: true } }, error: { message: "x" } })), false);
  assert.equal(await execucaoLigada(db({ data: { value: { ligada: true } } })), true);
});
test("executor corre sem ferramentas e nunca recebe segredos", () => {
  const args = claudeArgs();
  assert.equal(args[args.indexOf("--tools") + 1], "");
  assert.ok(args.includes("--strict-mcp-config"));
  assert.deepEqual(claudeEnv({ PATH: "/bin", COMMAND_WORKER_TOKEN: "s", ANTHROPIC_API_KEY: "k" }), { PATH: "/bin" });
  assert.match(buildExecutionPrompt({ objective: "O", criteria: ["C"], artifact: "A", review: { evidence: ["E"] } }), /revisao_a_corrigir/);
});
test("executor recusa chave paga e sessão não confirmada", async () => {
  const r = output => async () => ({ code: 0, output });
  assert.equal((await checkClaudeLogin({ ANTHROPIC_API_KEY: "k" }, r(""))).ok, false);
  assert.equal((await checkClaudeLogin({}, r('{"loggedIn":true,"authMethod":"api_key"}'))).ok, false);
  assert.equal((await checkClaudeLogin({}, r("sim"))).ok, false);
  assert.equal((await checkClaudeLogin({}, r('{"loggedIn":true,"authMethod":"claude.ai"}'))).ok, true);
  assert.equal((await runClaude("p", {}, { runner: async () => ({ code: 1, output: "usage limit reached" }) })).status, "limite");
  assert.equal((await runClaude("p", {}, { runner: r('{"result":""}') })).status, "erro");
});
test("fila: uma sessão nova retoma na próxima caixa por fazer, por prioridade", () => {
  const md = "### P1 — depois\n- [ ] C\n### P0 — antes\n- [x] A\n- [ ] B\n";
  assert.deepEqual([lerFila(md).proxima.texto, lerFila(md).feitas, lerFila(md).total], ["B", 1, 3]);
  assert.equal(lerFila(md.replace("[ ] B", "[x] B")).proxima.texto, "C");
  assert.equal(lerFila("sem listas").proxima, null);
});
test("nenhuma tool MCP consegue ligar a execução", () => assert.equal(Object.hasOwn(AGENTS, "lrnsdigital"), false));
