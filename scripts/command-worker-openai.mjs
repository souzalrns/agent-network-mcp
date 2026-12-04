#!/usr/bin/env node
// Worker fiscalizador do LRNS Command com o fornecedor "openai".
// Uso: node scripts/command-worker-openai.mjs   (corre uma vez e termina)
//
// Variáveis (guardar num gestor de segredos, nunca no repo):
//   COMMAND_URL                  ex.: https://agent-network-mcp-oddn.vercel.app
//   COMMAND_WORKER_TOKEN         segredo do worker (o servidor guarda só o SHA-256)
//   COMMAND_PROJECT              id do projeto de teste autorizado
//   OPENAI_API_KEY               chave da conta OpenAI já contratada
//   OPENAI_MODEL                 modelo a usar (obrigatório, sem omissão)
//   COMMAND_ZERO_COST_CONFIRMED  tem de ser "1": confirma custo adicional zero
//
// O servidor não chama IAs; este worker é quem chama a OpenAI, com a conta
// do Luiz. Sem a confirmação de custo zero, o worker recusa-se a correr.

import { pathToFileURL } from "node:url";
import { buildReviewMessages, isReviewTask, parseVerdict } from "../lib/commandReviewer.mjs";

export async function runOnce({ env = process.env, fetchImpl = fetch } = {}) {
  const required = ["COMMAND_URL", "COMMAND_WORKER_TOKEN", "COMMAND_PROJECT", "OPENAI_API_KEY", "OPENAI_MODEL"];
  const missing = required.filter(name => !env[name]);
  if (missing.length) return { status: "recusado", reason: `Faltam variáveis: ${missing.join(", ")}` };
  if (env.COMMAND_ZERO_COST_CONFIRMED !== "1") {
    return { status: "recusado", reason: "Custo adicional zero não confirmado (COMMAND_ZERO_COST_CONFIRMED=1)." };
  }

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
  if (!claimed.ok) return { status: "erro", reason: `claim ${claimed.status}` };
  const task = claimed.data?.task;
  if (!task) return { status: "sem-trabalho" };
  if (!isReviewTask(task)) return { status: "ignorado", reason: "A tarefa não tem artefacto para rever." };

  const openai = await fetchImpl("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.OPENAI_API_KEY}` },
    body: JSON.stringify({
      model: env.OPENAI_MODEL,
      temperature: 0,
      response_format: { type: "json_object" },
      messages: buildReviewMessages(task),
    }),
  });
  if (!openai.ok) return { status: "erro", reason: `openai ${openai.status}`, missionId: task.id };
  const payload = await openai.json().catch(() => null);
  const verdict = parseVerdict(payload?.choices?.[0]?.message?.content, task.criteria);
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
    process.exitCode = ["erro", "recusado"].includes(result.status) ? 1 : 0;
  });
}
