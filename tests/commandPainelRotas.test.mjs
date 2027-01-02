// Rotas reais que o painel consulta (decisões, projeto e comunicação), com base e GitHub simulados.
import test from "node:test";
import assert from "node:assert/strict";
import { SUPABASE_URL } from "./_fakes.mjs";

process.env.SUPABASE_URL = SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = "chave-ficticia-de-teste";
const decisoes = await import("../app/api/command/decisions/route.js");
const comunicacao = await import("../app/api/command/coordination/route.js");
const command = await import("../app/api/command/route.js");

const base = {};
const reiniciar = extra => Object.assign(base, { sessao: true, falha: null, pedidos: [], github: [], links: {}, projects: [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "vianna-gestao", name: "Privado" }], missoes: [], ...extra });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  const q = url.searchParams;
  if (url.hostname === "api.github.com") {
    base.pedidos.push({ pagina: Number(q.get("page")), auth: init.headers.Authorization });
    const pagina = Number(q.get("page")), total = base.github.length;
    if (base.falha === `github${pagina}`) return Response.json({ message: "rate limit" }, { status: 403 });
    const link = pagina < total ? `<${url}>; rel="next", <https://api.github.com/x?per_page=100&page=${total}>; rel="last"` : "";
    return Response.json(base.github[pagina - 1] ?? [], { headers: { link } });
  }
  const tabela = url.pathname.split("/").pop();
  if (tabela === "dashboard_sessoes") return Response.json(base.sessao ? [{ expira_em: new Date(Date.now() + 60_000).toISOString() }] : []);
  base.pedidos.push({ tabela, q });
  if (base.falha === tabela) return Response.json({ message: "falha simulada" }, { status: 500 });
  if (tabela === "projects") {
    const id = q.get("id");
    return Response.json(base.projects.filter(p => !id || (id.startsWith("gt.") ? p.id > id.slice(3) : id === `eq.${p.id}`)));
  }
  if (tabela === "command_missions") {
    const id = q.get("id"); // Consulta de uma só missão: por ID e por projeto.
    return Response.json(id ? base.missoes.filter(m => id === `eq.${m.id}` && q.get("project_id") === `eq.${m.project_id}`) : base.missoes.slice(0, Number(q.get("limit"))));
  }
  if (tabela === "command_chaves") return Response.json(base.chaves ?? []);
  if (tabela === "command_messages") return Response.json([]);
  if (tabela === "project_state") return Response.json(q.get("key") === "eq.command_links" ? [{ value: base.links }] : []);
  assert.fail(`tabela não prevista: ${tabela}`);
};
const pedir = async (rota, query = "") => {
  const r = await rota.GET(new Request(`http://teste/api${query}`, { headers: { cookie: `dash_session=${"a".repeat(64)}` } }));
  return { s: r.status, cache: r.headers.get("cache-control"), d: await r.json() };
};
const missao = (id, project_id, mission = {}) => ({ id, project_id, revision: 3, created_at: "2026-01-01", mission: { status: "draft", objective: "Fictícia", criteria: ["C"], additionalBudget: 0, ...mission } });
const credencial = (provider, n, projects, roles) => ({ provider, tokenSha256: String(n).repeat(64), projects, roles });

test("decisões: só é possível autorizar com executor e fiscalizador distintos", async () => {
  reiniciar({ missoes: [missao("1", "a"), missao("2", "b")] });
  // Dois fornecedores registados em cada um, mas em B nenhum fiscaliza.
  process.env.COMMAND_WORKERS = JSON.stringify([credencial("x", 1, ["a", "b"], ["execute"]), credencial("y", 2, ["a"], ["review"]), credencial("z", 3, ["b"], ["execute"])]);
  const { s, d, cache } = await pedir(decisoes);
  assert.deepEqual([s, cache, d.partial], [200, "no-store", false]);
  assert.deepEqual(d.decisions.map(x => [x.id, x.executionAvailable]), [["1", true], ["2", false]]);
  const consulta = base.pedidos.find(p => p.tabela === "command_missions").q;
  assert.equal(consulta.get("mission->>status"), "in.(draft,validated)");
  assert.equal(consulta.get("project_id"), "not.ilike.vianna-gestao");
});
test("decisões: entrega validada traz a fiscalização, nunca a reserva, e avisa se for cortada", async () => {
  const review = { provider: "y", conformity: true, quality: true, evidence: ["Prova"] };
  reiniciar({ missoes: [missao("1", "a", { status: "validated", executor: "x", artifact: "t".repeat(5000), review, lease: { id: "segredo" } }), missao("2", "vianna-gestao")] });
  const { d } = await pedir(decisoes);
  assert.equal(d.decisions.length, 1);
  const [x] = d.decisions;
  assert.deepEqual([x.status, x.executor, x.review, x.artifact.length, x.artifactTruncated], ["validated", "x", review, 4000, true]);
  assert.doesNotMatch(JSON.stringify(d), /segredo|vianna-gestao/);
});
test("decisões: sem sessão 401; fonte em falha 503, sem dados a meio", async () => {
  reiniciar({ sessao: false });
  assert.equal((await pedir(decisoes)).s, 401);
  assert.equal(base.pedidos.length, 0);
  for (const falha of ["projects", "command_missions"]) {
    reiniciar({ falha });
    const { s, d } = await pedir(decisoes);
    assert.deepEqual([s, d.decisions], [503, undefined]);
  }
});
test("projeto: com mais de 50 missões, a resposta diz que é parcial", async () => {
  reiniciar({ missoes: Array.from({ length: 60 }, (_, i) => missao(String(i), "a")) });
  let { d } = await pedir(command, "?project=a");
  assert.deepEqual([d.missions.length, d.partial], [50, { missions: true, messages: false }]);
  base.missoes = base.missoes.slice(0, 50);
  ({ d } = await pedir(command, "?project=a"));
  assert.deepEqual([d.missions.length, d.partial.missions], [50, false]);
});

test("catálogo: só saem os endereços dos projetos que a resposta mostra", async () => {
  const link = nome => [{ nome, url: `https://exemplo.test/${nome}` }];
  reiniciar({ links: { a: link("a"), "vianna-gestao": link("privado"), "fora-do-catalogo": link("fora") } });
  const { s, d } = await pedir(command);
  assert.deepEqual([s, d.projects.map(p => p.id), d.links], [200, ["a", "b"], { a: link("a") }]);
});
test("projeto: as pendências têm uma só fonte, o inventário", async () => {
  reiniciar();
  const { d } = await pedir(command, "?project=a");
  assert.equal("pending" in d, false);
  assert.equal(base.pedidos.some(p => p.tabela === "pendencias_negocio"), false);
});

const comentario = (id, body = `Registo ${id}`) => ({ id, body, user: { login: "souzalrns" }, created_at: new Date(Date.UTC(2026, 0, 1) + id * 60_000).toISOString() });
const pagina = (n, tamanho = 100) => Array.from({ length: tamanho }, (_, i) => comentario((n - 1) * 100 + i + 1));
test("projeto: abre por ID uma missão que já não cabe nas 50 mais recentes", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const antiga = missao(id, "a", { status: "validated", executor: "x", lease: { id: "segredo", expiresAt: 5 } });
  reiniciar({ missoes: [...Array.from({ length: 60 }, (_, i) => missao(String(i), "a", { status: "completed" })), antiga] });
  assert.equal((await pedir(command, "?project=a")).d.missions.some(m => m.id === id), false);
  const { s, d, cache } = await pedir(command, `?project=a&mission=${id}`);
  assert.deepEqual([s, cache, Object.keys(d)], [200, "no-store", ["mission"]]);
  assert.deepEqual([d.mission.id, d.mission.revision, d.mission.mission.status, d.mission.mission.lease], [id, 3, "validated", { expiresAt: 5 }]);
});
test("projeto: missão por ID recusa ID inválido, inexistente, de outro projeto, projeto excluído e falha", async () => {
  const id = "11111111-1111-4111-8111-111111111111", outro = "22222222-2222-4222-8222-222222222222";
  reiniciar({ missoes: [missao(id, "b"), missao(outro, "vianna-gestao")] });
  for (const [query, esperado] of [
    ["?project=a&mission=abc", 400], ["?project=a&mission=", 400], [`?project=a&mission=${outro}`, 404],
    [`?project=a&mission=${id}`, 404], [`?project=vianna-gestao&mission=${outro}`, 403], [`?project=z&mission=${id}`, 404],
  ]) {
    const { s, d } = await pedir(command, query);
    assert.deepEqual([s, d.mission], [esperado, undefined], query);
  }
  base.falha = "command_missions";
  assert.equal((await pedir(command, `?project=b&mission=${id}`)).s, 503);
  reiniciar({ sessao: false });
  assert.equal((await pedir(command, `?project=b&mission=${id}`)).s, 401);
  assert.equal(base.pedidos.length, 0);
});
test("comunicação: mostra os registos mais recentes, e não os da primeira página", async () => {
  delete process.env.COMMAND_GITHUB_TOKEN;
  reiniciar({ github: [[comentario(1, "GPT: LRNS-HANDSHAKE-01 confirmado"), ...pagina(1).slice(1)], pagina(2), pagina(3, 7)] });
  const { s, d } = await pedir(comunicacao);
  assert.deepEqual([s, d.messages.length, d.messages[0].id, d.total, d.partial], [200, 15, 207, 207, false]);
  assert.match(d.confirmation.url, /issuecomment-1$/);
  assert.ok(base.pedidos.every(p => p.auth === undefined));
});
test("comunicação: fila maior do que o limite sai marcada como parcial, com os últimos registos", async () => {
  reiniciar({ github: Array.from({ length: 9 }, (_, i) => pagina(i + 1)) });
  const { d } = await pedir(comunicacao);
  assert.deepEqual(base.pedidos.map(p => p.pagina), [1, 6, 7, 8, 9]);
  assert.deepEqual([d.partial, d.messages[0].id], [true, 900]);
});
test("comunicação: sem sessão não consulta o GitHub; em falha diz indisponível e não inventa histórico", async () => {
  reiniciar({ sessao: false, github: [pagina(1)] });
  assert.equal((await pedir(comunicacao)).s, 401);
  assert.equal(base.pedidos.length, 0);
  for (const falha of ["github1", "github2"]) {
    reiniciar({ falha, github: [pagina(1), pagina(2)] });
    const { s, d } = await pedir(comunicacao);
    assert.deepEqual([s, d.messages], [503, undefined]);
  }
});
test("comunicação: omite linhas da Vianna Gestão e segredos colados por engano", async () => {
  const falso = "ghp_" + "a1".repeat(18);
  reiniciar({ github: [[comentario(1, `Linha normal\nEstado da Vianna Gestão: x\nchave ${falso}\nAuthorization: Bearer ${"z".repeat(30)}`)]] });
  const { excerpt } = (await pedir(comunicacao)).d.messages[0];
  assert.match(excerpt, /Linha normal\n\[linha omitida/);
  assert.doesNotMatch(excerpt, /Gestão|ghp_|zzz/);
});
