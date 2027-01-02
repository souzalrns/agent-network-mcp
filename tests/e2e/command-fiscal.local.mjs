// Teste local contra PostgREST real (não corre no `npm test`).
// Preparação: Postgres local com memory/command.sql aplicado e `alter role service_role bypassrls`;
// PostgREST (jwt-secret de teste, role service_role); proxy que mapeia /rest/v1 para a raiz do PostgREST;
// `next start -p 3111` com SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY e COMMAND_WORKERS (openai com roles ["review"] + anthropic com roles ["execute"])
// para o projeto "teste-local". Ficheiros /tmp/svc.jwt, /tmp/t_openai e /tmp/t_exec com o JWT e os segredos.
// O `codex` é um executável falso em /tmp/fakebin (não chama IA nenhuma); a resposta vem de /tmp/fake_reply.json.
import fs from "node:fs";
import { transition } from "../../lib/commandMission.mjs";
import { runOnce } from "../../scripts/command-worker-openai.mjs";

const BASE = "http://localhost:3111", REST = "http://127.0.0.1:3332/rest/v1";
const KEY = fs.readFileSync("/tmp/svc.jwt", "utf8").trim();
const TOK = { openai: fs.readFileSync("/tmp/t_openai", "utf8").trim(), anthropic: fs.readFileSync("/tmp/t_exec", "utf8").trim() };
const PROJECT = "teste-local";
const criteria = ["Citar a fonte", "Indicar a data"];
const rest = (path, init = {}) => fetch(REST + path, { ...init, headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Prefer: "return=representation", ...init.headers } });
const worker = (provider, body) => fetch(BASE + "/api/command/worker", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOK[provider]}` }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, data: await r.json() }));
const get = async id => (await (await rest(`/command_missions?id=eq.${id}&select=mission,revision`)).json())[0];
const out = [];
const log = (k, v) => { out.push([k, v]); console.log(k.padEnd(58), v); };

const draft = { status: "draft", objective: "Resumir o relatório", criteria, additionalBudget: 0 };
const mission = transition(draft, { type: "queue" });
const created = (await (await rest("/command_missions", { method: "POST", body: JSON.stringify({ project_id: PROJECT, mission }) })).json())[0];
const id = created.id;

// 1) o worker openai (role review) NÃO pode assumir a missão em fila
const modelCalls = [];
const replies = [];
const env = { PATH: "/tmp/fakebin:" + process.env.PATH, HOME: process.env.HOME, COMMAND_URL: BASE, COMMAND_WORKER_TOKEN: TOK.openai, COMMAND_PROJECT: PROJECT, COMMAND_ZERO_COST_CONFIRMED: "1" };
const fetchImpl = fetch;
const setReply = () => fs.writeFileSync("/tmp/fake_reply.json", replies.shift());
const verdict = (a, b, q, ev) => JSON.stringify({ criteria: [{ criterion: criteria[0], met: a, evidence: ev[0] }, { criterion: criteria[1], met: b, evidence: ev[1] }], quality: { ok: q, evidence: ev[2] } });

let r = await runOnce({ env, fetchImpl });  // nenhuma resposta necessária: não há trabalho
log("1. openai com missão em fila (só revisão)", `${r.status} | estado=${(await get(id)).mission.status}`);

// 2) executor (outro fornecedor) reserva e entrega com falha conhecida
let c = await worker("anthropic", { type: "claim", project: PROJECT });
log("2. executor reserva a missão", `HTTP ${c.status} | lease é objeto=${typeof c.data.task.lease === "object"}`);
let s = await worker("anthropic", { type: "submit", project: PROJECT, missionId: id, lease: c.data.task.lease.id, artifact: "Resumo sem fonte e sem data." });
log("   entrega com falha conhecida", `HTTP ${s.status} estado=${s.data.status}`);

// 3) revisão pelo openai: NÃO fundamentado
replies.push(verdict(false, false, false, ["Não existe fonte citada no texto.", "Nenhuma data aparece no texto.", "Resumo vago, sem dados verificáveis."])); setReply();
r = await runOnce({ env, fetchImpl });
let m = (await get(id)).mission;
log("3. revisão openai (falha conhecida)", `${r.status} conformity=${r.conformity} -> estado=${m.status} revisor=${m.review.provider}`);
log("   evidência por critério gravada", `${m.review.evidence.length} linhas`);

// 4) o openai não revê duas vezes a mesma entrega nem assume correções
r = await runOnce({ env, fetchImpl });
log("4. openai em 'correction' (não é executor)", `${r.status}`);

// 5) executor corrige; openai dá SIM/SIM com evidência
c = await worker("anthropic", { type: "claim", project: PROJECT });
log("5. executor reserva a correção", `HTTP ${c.status}`);
s = await worker("anthropic", { type: "submit", project: PROJECT, missionId: id, lease: c.data.task.lease.id, artifact: "Resumo. Fonte: Relatório anual 2025. Data: 2026-12-04." });
log("   entrega corrigida", `HTTP ${s.status} estado=${s.data.status}`);
replies.push(verdict(true, true, true, ["Fonte citada: Relatório anual 2025.", "Data presente: 2026-12-04.", "Texto claro e verificável."])); setReply();
r = await runOnce({ env, fetchImpl });
m = (await get(id)).mission;
log("6. revisão openai (corrigido)", `${r.status} conf=${r.conformity} qual=${r.quality} -> estado=${m.status}`);

// 7) sem evidência: nada enviado, missão fica em revisão
const id2 = (await (await rest("/command_missions", { method: "POST", body: JSON.stringify({ project_id: PROJECT, mission }) })).json())[0].id;
c = await worker("anthropic", { type: "claim", project: PROJECT });
await worker("anthropic", { type: "submit", project: PROJECT, missionId: c.data.task.id, lease: c.data.task.lease.id, artifact: "Outra entrega" });
replies.push(verdict(true, true, true, ["", "x", "y"])); setReply();
r = await runOnce({ env, fetchImpl });
log("7. parecer sem evidência", `${r.status} | estado=${(await get(c.data.task.id)).mission.status}`);

// 8) vianna-gestao continua excluído
const v = await fetch(BASE + "/api/command/worker", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${TOK.openai}` }, body: JSON.stringify({ type: "claim", project: "vianna-gestao" }) });
log("8. projeto vianna-gestao", `HTTP ${v.status}`);
log("   chamadas ao Codex (falso, sem IA)", String(fs.readFileSync("/tmp/fake_codex_args.log","utf8").split("\n").filter(l=>l.startsWith("exec")).length));
log("   argumentos do codex exec", fs.readFileSync("/tmp/fake_codex_args.log","utf8").split("\n").find(l=>l.startsWith("exec")));
