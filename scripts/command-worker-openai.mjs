#!/usr/bin/env node
// Worker fiscalizador do LRNS Command com o fornecedor "openai", via Codex CLI.
// Uso: node scripts/command-worker-openai.mjs   (corre uma vez e termina)
//
// Usa `codex exec` local, autenticado com a conta ChatGPT (quota do plano).
// NÃO usa a API da OpenAI: com OPENAI_API_KEY/CODEX_API_KEY no ambiente recusa-se.
//
// Variáveis (guardar num gestor de segredos, nunca no repo):
//   COMMAND_URL                  ex.: https://agent-network-mcp-oddn.vercel.app
//   COMMAND_WORKER_TOKEN         segredo do worker (o servidor guarda só o SHA-256)
//   COMMAND_PROJECT              id do projeto de teste autorizado
//   COMMAND_ZERO_COST_CONFIRMED  tem de ser "1": só quota do plano, sem créditos nem API
//   CODEX_MODEL                  opcional; sem ele o Codex usa o modelo por omissão da conta
//
// Se a quota do plano acabar, o worker pára (estado "limite") e não tenta de novo.

import { pathToFileURL } from "node:url";
import { buildReviewMessages, isReviewTask, parseVerdict } from "../lib/commandReviewer.mjs";
import { checkLogin, runCodex as defaultRunCodex } from "../lib/commandCodex.mjs";

export async function runOnce({ env = process.env, fetchImpl = fetch, codex = defaultRunCodex, login = checkLogin } = {}) {
  const required = ["COMMAND_URL", "COMMAND_WORKER_TOKEN", "COMMAND_PROJECT"];
  const missing = required.filter(name => !env[name]);
  if (missing.length) return { status: "recusado", reason: `Faltam variáveis: ${missing.join(", ")}` };
  if (env.COMMAND_ZERO_COST_CONFIRMED !== "1") {
    return { status: "recusado", reason: "Custo adicional zero não confirmado (COMMAND_ZERO_COST_CONFIRMED=1)." };
  }
  // Antes de reservar qualquer missão: sessão ChatGPT válida e sem chave de API.
  const session = await login(env);
  if (!session.ok) return { status: "recusado", reason: session.reason };

  const endpoint = `${env.COMMAND_URL.replace(/\/+$/, "")}/api/command/worker`;
  const call = async body => {
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.COMMAND_WORKER_TOKEN}` },
      body: JSON.stringify(body),
    });
    return { ok: response.ok, status: response.status, data: await response.json().catch(() => null) };
  };

  // role "review": este worker só fiscaliza; nunca assume execuções novas.
  const claimed = await call({ type: "claim", project: env.COMMAND_PROJECT, role: "review" });
  if (claimed.status === 423) return { status: "parado", reason: "Execução parada no Command." };
  if (!claimed.ok) return { status: "erro", reason: `claim ${claimed.status}` };
  const task = claimed.data?.task;
  if (!task) return { status: "sem-trabalho" };
  if (!isReviewTask(task)) return { status: "ignorado", reason: "A tarefa não tem artefacto para rever." };

  const prompt = buildReviewMessages(task).map(message => message.content).join("\n\n");
  const answer = await codex(prompt, env, { model: env.CODEX_MODEL });
  if (answer.status === "limite") return { status: "limite", reason: "Quota do plano esgotada; parei.", missionId: task.id };
  if (answer.status !== "ok") return { status: "erro", reason: answer.reason, missionId: task.id };
  const verdict = parseVerdict(answer.text, task.criteria);
  if (!verdict) {
    // Sem parecer utilizável: não se envia nada; a reserva expira e a missão fica em revisão.
    return { status: "sem-parecer", missionId: task.id };
  }

  // A rota devolve a reserva como objeto { id, role, provider, expiresAt }; a revisão pede só o id.
  const leaseId = typeof task.lease === "string" ? task.lease : task.lease?.id;
  const sent = await call({
    type: "review", project: env.COMMAND_PROJECT, missionId: task.id, lease: leaseId,
    conformity: verdict.conformity, quality: verdict.quality, evidence: verdict.evidence,
  });
  if (!sent.ok) return { status: "erro", reason: `review ${sent.status}`, missionId: task.id };
  return { status: "revisto", missionId: task.id, conformity: verdict.conformity, quality: verdict.quality, next: sent.data?.status };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runOnce().then(result => {
    console.log(JSON.stringify(result));
    process.exitCode = ["erro", "recusado", "limite"].includes(result.status) ? 1 : 0;
  });
}
