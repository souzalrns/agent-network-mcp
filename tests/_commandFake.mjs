// Base simulada em memória (fetch) para testar as rotas reais do Command.
// Nenhum serviço nem IA é chamado. Avalia só os operadores que as rotas usam.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { SUPABASE_URL } from "./_fakes.mjs";

process.env.SUPABASE_URL = SUPABASE_URL;
process.env.SUPABASE_SERVICE_ROLE_KEY = "chave-ficticia-de-teste";
const worker = await import("../app/api/command/worker/route.js");
const pausa = await import("../app/api/command/pausa/route.js");

export const token = { executor: "e".repeat(40), fiscal: "f".repeat(40), misto: "m".repeat(40), executor2: "x".repeat(40) };
export const credencial = (nome, roles, projects = ["teste"]) => ({
  provider: nome, projects, roles, tokenSha256: createHash("sha256").update(token[nome]).digest("hex"),
});
export const base = (projects) => [credencial("executor", ["execute"], projects), credencial("fiscal", ["review"], projects)];
export const configurar = workers => { process.env.COMMAND_WORKERS = JSON.stringify(workers); };

// `antes(metodo, tabela)` corre antes de cada pedido à base: serve para meter uma
// paragem exatamente entre dois passos de um worker, ou para simular uma falha.
export const estado = {};
export function reiniciar() {
  Object.assign(estado, { missoes: [], interruptores: new Map(), chaves: [], falhaChaves: false, acessos: 0, sessao: true, antes: null });
  ligar(true);
  ligar(true, "teste");
  configurar(base());
}
const chave = project => project ? `command_execucao:${project}` : "command_execucao";
export const ligar = (ligada, project) => estado.interruptores.set(chave(project), { ligada });

const campo = (l, c) => ({ "mission->>status": l.mission.status, "mission->>executor": l.mission.executor, "mission->>lease": l.mission.lease, "mission->lease->expiresAt": l.mission.lease?.expiresAt })[c] ?? l[c];
function cumpre(l, filtro) {
  if (filtro.startsWith("and(")) return partir(filtro.slice(4, -1)).every(f => cumpre(l, f));
  const [, c, op, valor] = filtro.match(/^(.+?)\.(eq|neq|is|lte|gt|in)\.(.+)$/) ?? assert.fail(`filtro não previsto: ${filtro}`);
  const real = campo(l, c);
  if (op === "is") return real == null;
  if (real == null) return false;
  if (op === "in") return valor.slice(1, -1).split(",").includes(String(real));
  if (op === "gt") return real > valor;
  return op === "eq" ? String(real) === valor : op === "neq" ? String(real) !== valor : real <= Number(valor);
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
  const url = new URL(typeof input === "string" ? input : input.url);
  const tabela = url.pathname.split("/").pop();
  const metodo = init.method ?? "GET";
  // Ler as chaves faz parte de reconhecer a credencial; `acessos` conta só o que vem depois.
  if (tabela === "command_chaves") return estado.falhaChaves ? Response.json({ message: "falha simulada" }, { status: 500 }) : metodo === "PATCH" ? new Response(null, { status: 204 }) : Response.json(estado.chaves ?? []);
  estado.acessos++;
  if (await estado.antes?.(metodo, tabela) === "falha") return Response.json({ message: "falha simulada" }, { status: 500 });
  const q = nome => url.searchParams.get(nome)?.replace(/^eq\./, "");
  if (tabela === "dashboard_sessoes") return Response.json(estado.sessao ? [{ expira_em: new Date(Date.now() + 60_000).toISOString() }] : []);
  if (tabela === "projects") return Response.json(["teste", "vizinho", "teste-command"].includes(q("id")) ? [{ id: q("id") }] : []);
  if (tabela === "project_state") {
    if (metodo === "POST") {
      const linha = JSON.parse(init.body);
      assert.equal(linha.project, "lrnsdigital");
      estado.interruptores.set(linha.key, linha.value);
      return new Response(null, { status: 201 });
    }
    assert.equal(q("project"), "lrnsdigital");
    const value = estado.interruptores.get(q("key"));
    return Response.json(value ? [{ value }] : []);
  }
  assert.equal(tabela, "command_missions");
  const controlo = new Set(["select", "order", "limit", "or", "columns"]);
  let linhas = estado.missoes.filter(l => [...url.searchParams].every(([c, f]) => controlo.has(c) || cumpre(l, `${c}.${f}`)));
  if (metodo === "PATCH") {
    for (const l of linhas) Object.assign(l, JSON.parse(init.body));
  } else {
    const filtros = url.searchParams.get("or");
    if (filtros) linhas = linhas.filter(l => partir(filtros.slice(1, -1)).some(f => cumpre(l, f)));
    if (url.searchParams.get("order")?.startsWith("id")) linhas.sort((a, b) => a.id < b.id ? -1 : 1);
    linhas = linhas.slice(0, Number(url.searchParams.get("limit") ?? 1000));
  }
  return Response.json(structuredClone(linhas));
};

export const criar = (mission = {}, project_id = "teste") => {
  const linha = { id: randomUUID(), project_id, revision: 0, mission: { status: "queued", objective: "Resumo fictício", criteria: ["Indicar a fonte"], additionalBudget: 0, ...mission } };
  estado.missoes.push(linha);
  return linha;
};
const ler = async r => ({ ...(await r.json()), status: r.status });
export const pedir = async (quem, corpo) => ler(await worker.POST(new Request("http://teste/api/command/worker", {
  method: "POST", headers: { Authorization: `Bearer ${token[quem]}` }, body: JSON.stringify({ project: "teste", ...corpo }),
})));
const cabecalhos = { cookie: `dash_session=${"a".repeat(64)}`, "sec-fetch-site": "same-origin" };
export const mudar = async (corpo, extra = {}) => ler(await pausa.POST(new Request("http://teste/api/command/pausa", {
  method: "POST", headers: { ...cabecalhos, ...extra }, body: JSON.stringify(corpo),
})));
export const consultar = async (query = "") => ler(await pausa.GET(new Request(`http://teste/api/command/pausa${query}`, { headers: cabecalhos })));
export const reserva = (role, provider, expiresAt = Date.now() + 60_000) => ({ id: randomUUID(), role, provider, expiresAt });
export const parecer = { type: "review", conformity: true, quality: true, evidence: ["Fonte indicada"] };
