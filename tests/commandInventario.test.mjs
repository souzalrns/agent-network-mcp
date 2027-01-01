import test from "node:test";
import assert from "node:assert/strict";
import { CORRESPONDENCIAS, lerTudo, montarInventario, PAGINA, TIPOS } from "../lib/commandInventory.mjs";
import { portfolioGroups } from "../app/command/portfolio.mjs";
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
test("negócios, aplicações e infraestrutura batem certo com o portfólio publicado", () => {
  const tipo = { business: "negocio", products: "produto", core: "infraestrutura" };
  const esperado = portfolioGroups.flatMap(g => g.items.map(i => [i.operationalId ?? i.id, tipo[g.id]]));
  const inv = montarInventario(esperado.map(([id]) => ({ id })), []);
  assert.deepEqual(inv.itens.map(i => [i.id, i.tipo]).sort(), esperado.sort());
  // Coordenar aplicações não é ser uma aplicação.
  assert.equal(montarInventario([{ id: "apps-produto" }], []).itens[0].tipo, "agente");
});
test("uma aplicação «app-…» da base de dados é aplicação; a palavra parecida não chega", () => {
  const inv = montarInventario([{ id: "app-exemplo" }, { id: "aplicacao-estranha" }, { id: "o-bode" }], []);
  assert.deepEqual(Object.fromEntries(inv.itens.map(i => [i.id, i.tipo])), { "app-exemplo": "produto", "aplicacao-estranha": "por_classificar", "o-bode": "negocio" });
});
test("cada correspondência de área tem prova na ficha do projeto ou no portfólio", () => {
  for (const [area, { projeto, prova }] of Object.entries(CORRESPONDENCIAS)) {
    const ficha = JSON.stringify(AGENTS[projeto] ?? portfolioGroups.flatMap(g => g.items).find(i => i.id === projeto) ?? "").replace(/\\n\s*/g, " ");
    assert.ok(ficha.includes(prova), `${area} → ${projeto} sem prova`);
  }
});
test("sem prova, a área não é atribuída; um projeto com o mesmo ID ganha à correspondência", () => {
  const areas = ["infraestrutura", "ferramentas-scripts", "ideias-produtos-pcu", null, "constructor"];
  const inv = montarInventario([{ id: "lrnsdigital" }, { id: "apps-produto" }, { id: "termobuild" }, { id: "construtora" }],
    [...areas.map((a, i) => pend(String(i), a)), pend("t", "termobuild")]);
  assert.deepEqual(new Set(inv.semProjeto.map(p => p.area)), new Set(areas));
  assert.deepEqual(inv.itens.filter(i => i.abertas).map(i => i.id), ["termobuild"]);
});
test("cada projeto traz as suas pendências com o estado real, sem contar fechadas como abertas", () => {
  const [i] = montarInventario([{ id: "sst" }], [
    pend("1", "sst", { status: "cancelado" }), pend("2", "sst", { status: "concluido" }), pend("3", "sst"),
    pend("4", "sst", { status: "estado-novo" }), pend("5", "sst", { status: null }),
  ]).itens;
  assert.deepEqual(i.porEstado, { cancelado: 1, concluido: 1, pendente: 1, "estado-novo": 1, "por confirmar": 1 });
  assert.equal(i.abertas, 3);
  assert.equal(i.pendencias.length, 5);
  assert.deepEqual(i.pendencias.map(p => p.aberta), [true, true, true, false, false]);
});
test("próxima ação: bloqueio externo fica atrás e uma nota informativa nunca é ação", () => {
  const montar = l => montarInventario([{ id: "sst" }], l).itens[0];
  const i = montar([pend("1", "sst", { tipo: "bloqueio_externo", prioridade: "alta" }), pend("2", "sst", { tipo: "info", prioridade: "alta" }), pend("3", "sst", { tipo: "autorizacao" })]);
  assert.equal(i.proximaAcao.id, "3");
  assert.deepEqual([i.abertas, i.bloqueadas, i.decisoesHumanas], [3, 1, 1]);
  assert.equal(montar([pend("2", "sst", { tipo: "info" })]).proximaAcao, null);
});
test("a Vianna Gestão nunca aparece, escrita de que forma for", () => {
  const nomes = ["vianna-gestao", " VIANNA-GESTAO ", "vianna_gestao", "Vianna Gestão", "vianna-gestao-app"];
  const inv = montarInventario(nomes.map(id => ({ id })), nomes.map((a, i) => pend(String(i), a)));
  assert.deepEqual([inv.itens, inv.semProjeto], [[], []]);
});
test("a leitura que para no limite diz que está incompleta", async () => {
  let n = 0;
  const consulta = () => { const q = { order: () => q, limit: () => q, gt: () => q, then: f => f({ data: [{ id: String(++n) }] }) }; return q; };
  const r = await lerTudo(consulta, 3);
  assert.deepEqual([r.completo, r.linhas.length], [false, 3]);
  const inv = montarInventario([], [], { projects: true, pendencias_negocio: false });
  assert.deepEqual([inv.completo, inv.completoPorFonte.pendencias_negocio], [false, false]);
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
test("detalhe: acompanha as pendências do projeto e fica de fora nas que não têm projeto", () => {
  const linha = (id, area_slug, status, detalhe) => ({ id, titulo: id, area_slug, status, detalhe });
  const { itens: [item], semProjeto } = montarInventario([{ id: "o-bode", name: "O Bode" }],
    [linha("1", "o-bode", "pendente", "Passos fictícios"), linha("2", "o-bode", "cancelado", ""), linha("3", "area-inventada", "pendente", "Não mostrar")]);
  assert.deepEqual(item.pendencias.map(p => [p.id, p.aberta, p.detalhe]), [["1", true, "Passos fictícios"], ["2", false, null]]);
  assert.equal(item.abertas, 1, "uma pendência cancelada não conta como aberta");
  assert.equal("detalhe" in semProjeto[0], false);
});
