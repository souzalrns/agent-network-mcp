#!/usr/bin/env node
// Worker executor do LRNS Command com o fornecedor "anthropic", via Claude Code CLI.
// Uso: node scripts/command-worker-claude.mjs   (trata uma missão e termina)
// Só produz texto. Não altera código, não publica e não age em sistemas externos.
// Variáveis: COMMAND_URL, COMMAND_WORKER_TOKEN, COMMAND_PROJECT,
// COMMAND_ZERO_COST_CONFIRMED=1 e, opcional, CLAUDE_MODEL. Nunca no repositório.
import { pathToFileURL } from "node:url";
import { buildExecutionPrompt, checkClaudeLogin, runClaude } from "../lib/commandClaude.mjs";

export async function runOnce({ env = process.env, fetchImpl = fetch, claude = runClaude, login = checkClaudeLogin } = {}) {
  const faltam = ["COMMAND_URL", "COMMAND_WORKER_TOKEN", "COMMAND_PROJECT"].filter(n => !env[n]);
  if (faltam.length) return { status: "recusado", reason: `Faltam variáveis: ${faltam.join(", ")}` };
  if (env.COMMAND_ZERO_COST_CONFIRMED !== "1") return { status: "recusado", reason: "Custo adicional zero não confirmado." };
  const sessao = await login(env);
  if (!sessao.ok) return { status: "recusado", reason: sessao.reason };

  const call = async body => {
    const r = await fetchImpl(`${env.COMMAND_URL.replace(/\/+$/, "")}/api/command/worker`, {
      method: "POST", body: JSON.stringify({ project: env.COMMAND_PROJECT, ...body }),
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.COMMAND_WORKER_TOKEN}` },
    });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) };
  };
  // role "execute": este worker nunca assume revisões.
  const reserva = await call({ type: "claim", role: "execute" });
  if (reserva.status === 423) return { status: "parado", reason: "Execução parada no Command." };
  if (!reserva.ok) return { status: "erro", reason: `claim ${reserva.status}` };
  const task = reserva.data?.task;
  if (!task) return { status: "sem-trabalho" };
  const r = await claude(buildExecutionPrompt(task), env, { model: env.CLAUDE_MODEL });
  // Sem artefacto não se envia nada: a reserva expira e a missão volta à fila.
  if (r.status !== "ok") return { status: r.status, reason: r.reason, missionId: task.id };
  const envio = await call({ type: "submit", missionId: task.id, lease: task.lease.id, artifact: r.text });
  if (envio.status === 423) return { status: "parado", reason: "Parado durante a execução; entrega recusada.", missionId: task.id };
  return envio.ok ? { status: "entregue", missionId: task.id, next: envio.data?.status }
    : { status: "erro", reason: `submit ${envio.status}`, missionId: task.id };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runOnce().then(r => { console.log(JSON.stringify(r)); process.exitCode = ["entregue", "sem-trabalho"].includes(r.status) ? 0 : 1; });
}
