// Ensaio local executor (anthropic) + fiscalizador (openai) com os scripts reais dos
// workers, a rota real e Postgres/PostgREST reais. Os executáveis `claude` e `codex`
// são falsos (ENSAIO_BIN): NENHUMA IA é chamada. Preparação em docs/ops/ENSAIO-IAS.md.
import { execFileSync, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";

const { ENSAIO_URL: URL_BASE, ENSAIO_BIN: BIN } = process.env;
const tok = n => readFileSync(`/tmp/ens/${n}`, "utf8").trim();
const sql = q => execFileSync("psql", ["-h", "/tmp", "-p", "5544", "-U", "postgres", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", q], { encoding: "utf8" }).trim();
let falhas = 0;
const ck = (nome, valor, esperado) => { const ok = JSON.stringify(valor) === JSON.stringify(esperado); if (!ok) falhas++; console.log(ok ? "OK    " : "FALHOU", nome, ok ? "" : JSON.stringify(valor)); };
const env = (t, projeto = "teste") => ({ PATH: `${BIN}:${process.env.PATH}`, HOME: process.env.HOME, COMMAND_URL: URL_BASE, COMMAND_WORKER_TOKEN: t, COMMAND_PROJECT: projeto, COMMAND_ZERO_COST_CONFIRMED: "1" });
const worker = (script, e) => JSON.parse(spawnSync("node", [`scripts/${script}`], { env: e, encoding: "utf8" }).stdout.trim().split("\n").pop());
const executor = (e = env(tok("exec"))) => worker("command-worker-claude.mjs", e);
const fiscal = (e = env(tok("fisc"))) => worker("command-worker-openai.mjs", e);
const api = async (t, corpo) => { const r = await fetch(`${URL_BASE}/api/command/worker`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${t}` }, body: JSON.stringify(corpo) }); return { s: r.status, d: await r.json() }; };
// Execução só com os dois interruptores ligados: o geral e o do projeto.
const ligar = v => sql(`insert into project_state(project,key,value) values('lrnsdigital','command_execucao','{"ligada":${v}}'),('lrnsdigital','command_execucao:teste','{"ligada":true}') on conflict(project,key) do update set value=excluded.value`);
const criar = objetivo => sql(`insert into command_missions(project_id,mission) values('teste', jsonb_build_object('status','queued','objective','${objetivo}','criteria',jsonb_build_array('Indicar a fonte','Indicar a data'),'additionalBudget',0)) returning id`);
const missao = id => JSON.parse(sql(`select mission from command_missions where id='${id}'`));
const contar = () => JSON.parse(sql("select coalesce(jsonb_object_agg(s,n),'{}') from (select mission->>'status' s,count(*) n from command_missions group by 1) x"));

sql("truncate command_missions; delete from project_state");
const normais = Array.from({ length: 7 }, (_, i) => criar(`Resumo ${i + 1}`));
const defeito = Array.from({ length: 3 }, (_, i) => criar(`Resumo com falha intencional ${i + 1}`));

ck("sem ordem explícita, a execução está parada", [executor().status, fiscal().status], ["parado", "parado"]);
ck("parado: nenhuma missão foi tocada", contar(), { queued: 10 });
ligar(true);
ck("fiscalizador nunca assume execução", fiscal().status, "sem-trabalho");
ck("credencial fora do projeto é recusada", (await api(tok("exec"), { type: "claim", project: "outro" })).s, 403);
ck("credencial desconhecida é recusada", (await api("z".repeat(64), { type: "claim", project: "teste" })).s, 401);

for (let i = 0; i < 10; i++) { const r = executor(); if (r.status !== "entregue") ck(`entrega ${i + 1}`, r, "entregue"); }
ck("10 entregas em revisão", contar(), { review: 10 });
ck("executor não revê a própria entrega", executor().status, "sem-trabalho");
const pareceres = Array.from({ length: 10 }, () => fiscal());
ck("fiscalizador: 7 aceites e 3 recusadas", [pareceres.filter(p => p.next === "validated").length, pareceres.filter(p => p.next === "correction").length], [7, 3]);
ck("as recusadas são exatamente as 3 intencionais", defeito.map(id => missao(id).status), ["correction", "correction", "correction"]);
ck("cada recusa tem evidência por critério", defeito.every(id => missao(id).review.evidence.length === 3), true);
for (let i = 0; i < 3; i++) executor();
for (let i = 0; i < 3; i++) fiscal();
ck("corrigidas e validadas à segunda", contar(), { validated: 10 });

// Interrupção: a sessão morre depois de reservar; outra sessão retoma.
const r1 = criar("Resumo interrompido");
const antiga = (await api(tok("exec"), { type: "claim", project: "teste", role: "execute" })).d.task;
ck("sem expirar, ninguém rouba a reserva", executor().status, "sem-trabalho");
sql(`update command_missions set mission=jsonb_set(mission,'{lease,expiresAt}','1') where id='${r1}'`);
ck("sessão nova retoma a missão interrompida", [executor().missionId === r1, missao(r1).status], [true, "review"]);
ck("entrega atrasada da sessão antiga é recusada", (await api(tok("exec"), { type: "submit", project: "teste", missionId: r1, lease: antiga.lease.id, artifact: "duplicada" })).s, 409);
ck("há uma só entrega no histórico", missao(r1).history.filter(h => h.type === "submit").length, 1);

// Parada a meio.
const r2 = criar("Resumo parado a meio");
const emCurso = (await api(tok("exec"), { type: "claim", project: "teste", role: "execute" })).d.task;
ligar(false);
ck("parada recusa entrega em curso", (await api(tok("exec"), { type: "submit", project: "teste", missionId: r2, lease: emCurso.lease.id, artifact: "x" })).s, 423);
ck("parada trava os dois workers", [executor().status, fiscal().status], ["parado", "parado"]);
ligar(true);

// Limite: três reservas expiradas bloqueiam.
for (let i = 0; i < 3; i++) {
  if (i) await api(tok("exec"), { type: "claim", project: "teste", role: "execute" });
  sql(`update command_missions set mission=jsonb_set(mission,'{lease,expiresAt}','1') where id='${r2}' and jsonb_typeof(mission->'lease')='object'`);
}
await api(tok("exec"), { type: "claim", project: "teste", role: "execute" });
ck("três expirações bloqueiam a missão", missao(r2).status, "blocked");
ck("chave de API paga é recusada antes de reservar", [executor({ ...env(tok("exec")), ANTHROPIC_API_KEY: "ficticia" }).status, fiscal({ ...env(tok("fisc")), OPENAI_API_KEY: "ficticia" }).status], ["recusado", "recusado"]);

// Cópia de segurança restaurada noutra base e comparada.
const resumo = db => execFileSync("psql", ["-h", "/tmp", "-p", "5544", "-U", "postgres", "-d", db, "-qAt", "-c", "select md5(string_agg(id::text||mission::text||revision,'' order by id)) from command_missions"], { encoding: "utf8" }).trim();
execFileSync("bash", ["-c", "psql -h /tmp -p 5544 -U postgres -qc 'drop database if exists restauro' -c 'create database restauro' && pg_dump -h /tmp -p 5544 -U postgres -t command_missions -t command_messages postgres | psql -h /tmp -p 5544 -U postgres -d restauro -q >/dev/null"]);
ck("cópia restaurada é idêntica", resumo("restauro"), resumo("postgres"));
console.log(falhas ? `${falhas} FALHA(S)` : "ENSAIO SEM FALHAS");
process.exitCode = falhas ? 1 : 0;
