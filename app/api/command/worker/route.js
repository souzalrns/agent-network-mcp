import { z } from "zod";
import { getClient } from "../../../../lib/memory.js";
import { transition } from "../../../../lib/commandMission.mjs";
import { missionFields, saveTransition } from "../../../../lib/commandStore.js";
import { isCommandProject } from "../../../../lib/commandProjects.js";
import { authenticateWorker, commandWorkers, eligibleWorkers } from "../../../../lib/commandWorkers.js";

const project = z.string().trim().min(1).max(200);
const result = {
  project,
  missionId: z.string().uuid(),
  lease: z.string().uuid(),
};
const schema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("claim"), project, role: z.literal("review").optional() }).strict(),
  z.object({ type: z.literal("submit"), ...result, artifact: z.string().trim().min(1).max(20000) }).strict(),
  z.object({
    type: z.literal("review"), ...result,
    conformity: z.boolean(),
    quality: z.boolean(),
    evidence: z.array(z.string().trim().min(1).max(1000)).min(1).max(20),
  }).strict(),
]);

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function claim(db, projectId, provider, role) {
  const now = Date.now();
  // PostgREST compares JSONB values numerically for the expiry filter.
  const { data, error } = await db.from("command_missions")
    .select(missionFields).eq("project_id", projectId)
    .or((role === "review" ? [
      `and(mission->>status.eq.review,mission->>executor.neq.${provider},mission->>lease.is.null)`,
      `and(mission->>status.eq.review,mission->lease->expiresAt.lte.${now})`,
    ] : [
      "mission->>status.eq.queued",
      `and(mission->>status.eq.correction,mission->>executor.eq.${provider})`,
      `and(mission->>status.eq.review,mission->>executor.neq.${provider},mission->>lease.is.null)`,
      `and(mission->>status.in.(running,review),mission->lease->expiresAt.lte.${now})`,
    ]).join(","))
    .order("updated_at").order("id").limit(20);
  if (error) throw new Error("Command queue unavailable");

  for (const row of data) {
    let candidate = row.mission;
    if (candidate.lease && candidate.lease.expiresAt <= now) {
      candidate = transition(candidate, { type: "recover" }, now);
    }
    const canClaim = role === "review"
      ? candidate.status === "review" && candidate.executor !== provider && !candidate.lease
      : candidate.status === "queued" ||
        (candidate.status === "correction" && candidate.executor === provider) ||
        (candidate.status === "review" && candidate.executor !== provider && !candidate.lease);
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
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: "Dados inválidos." }, 400);
  const event = parsed.data;
  if (!isCommandProject(event.project) || !worker.projects.includes(event.project)) return json({ error: "Projeto fora do âmbito autorizado." }, 403);
  if (eligibleWorkers(workers, event.project).length < 2) {
    return json({ error: "O projeto requer dois fornecedores autorizados." }, 503);
  }
  const db = getClient();
  if (!db) return json({ error: "Base de dados indisponível." }, 503);

  try {
    if (event.type === "claim") return json({ task: await claim(db, event.project, worker.provider, event.role) });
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
