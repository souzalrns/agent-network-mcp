import { getClient } from "../../../../lib/memory.js";
import { transition } from "../../../../lib/commandMission.mjs";
import { execucaoLigada } from "../../../../lib/commandPausa.js";
import { missionFields, saveTransition } from "../../../../lib/commandStore.js";
import { isCommandProject } from "../../../../lib/commandProjects.js";
import { workerSchema } from "../../../../lib/commandWorkerSchema.js";
import { authenticateWorker, commandWorkers, projectReady, rolesForEvent } from "../../../../lib/commandWorkers.js";

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function claim(db, projectId, provider, roles) {
  const now = Date.now();
  const executes = roles.includes("execute");
  const reviews = roles.includes("review");
  // PostgREST compares JSONB values numerically for the expiry filter.
  const { data, error } = await db.from("command_missions")
    .select(missionFields).eq("project_id", projectId)
    .or([
      ...(executes ? [
        "mission->>status.eq.queued",
        `and(mission->>status.eq.correction,mission->>executor.eq.${provider})`,
        `and(mission->>status.eq.running,mission->lease->expiresAt.lte.${now})`,
      ] : []),
      ...(reviews ? [
        `and(mission->>status.eq.review,mission->>executor.neq.${provider},mission->>lease.is.null)`,
        `and(mission->>status.eq.review,mission->lease->expiresAt.lte.${now})`,
      ] : []),
    ].join(","))
    .order("updated_at").order("id").limit(20);
  if (error) throw new Error("Command queue unavailable");

  for (const row of data) {
    let candidate = row.mission;
    if (candidate.lease && candidate.lease.expiresAt <= now) {
      candidate = transition(candidate, { type: "recover" }, now);
    }
    const canClaim = candidate.status === "review"
      ? reviews && candidate.executor !== provider && !candidate.lease
      : executes && (candidate.status === "queued" ||
        (candidate.status === "correction" && candidate.executor === provider));
    if (!canClaim && candidate === row.mission) continue;
    const next = canClaim ? transition(candidate, { type: "claim", provider }, now) : candidate;
    const saved = await saveTransition(db, row, next);
    if (saved && canClaim) {
      const { lease, objective, criteria, artifact, review } = saved.mission;
      return { id: saved.id, lease, objective, criteria, artifact, review };
    }
  }
  return null;
}

export async function POST(request) {
  const workers = commandWorkers();
  if (!workers.length) return json({ error: "Execução indisponível." }, 503);
  const worker = authenticateWorker(workers, request.headers.get("authorization"));
  if (!worker) return json({ error: "Worker não autenticado." }, 401);
  const parsed = workerSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Dados inválidos." }, 400);
  const event = parsed.data;
  if (!isCommandProject(event.project) || !worker.projects.includes(event.project)) return json({ error: "Projeto fora do âmbito autorizado." }, 403);
  const roles = rolesForEvent(worker, event);
  if (!roles) return json({ error: "A credencial não tem esta capacidade." }, 403);
  if (!projectReady(workers, event.project)) {
    return json({ error: "O projeto requer um executor e um fiscalizador de fornecedores diferentes." }, 503);
  }
  const db = getClient();
  if (!db) return json({ error: "Base de dados indisponível." }, 503);

  try {
    if (!await execucaoLigada(db)) return json({ error: "Execução parada no Command." }, 423);
    if (event.type === "claim") return json({ task: await claim(db, event.project, worker.provider, roles) });
    const { data: row, error } = await db.from("command_missions")
      .select(missionFields).eq("id", event.missionId).eq("project_id", event.project).maybeSingle();
    if (error) throw new Error("Command storage unavailable");
    if (!row) return json({ error: "Missão inexistente." }, 404);
    let next;
    try {
      next = transition(row.mission, { ...event, provider: worker.provider });
    } catch {
      return json({ error: "Reserva inválida ou expirada." }, 409);
    }
    const saved = await saveTransition(db, row, next);
    return saved ? json({ status: saved.mission.status }) : json({ error: "A missão foi alterada." }, 409);
  } catch {
    return json({ error: "Fila indisponível." }, 503);
  }
}
