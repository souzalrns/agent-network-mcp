import { z } from "zod";
import { getClient } from "../../../lib/memory.js";
import { transition } from "../../../lib/commandMission.mjs";
import { missionFields, missionView, saveTransition } from "../../../lib/commandStore.js";
import { carregarLinks } from "../../../lib/commandLinks.mjs";
import { isCommandProject } from "../../../lib/commandProjects.js";
import { activeWorkers, eligibleWorkers } from "../../../lib/commandWorkers.js";
import { sessaoValida } from "../dashboard/_lib/session.js";

const projectId = z.string().trim().min(1).max(200);
const missionAction = { project: projectId, missionId: z.string().uuid(), revision: z.number().int().nonnegative() };
const command = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("draft"),
    project: projectId,
    objective: z.string().trim().min(1).max(4000),
    criteria: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
  }).strict(),
  z.object({ type: z.literal("queue"), ...missionAction }).strict(),
  z.object({ type: z.literal("complete"), ...missionAction, proof: z.string().trim().min(1).max(4000) }).strict(),
  z.object({ type: z.literal("block"), ...missionAction, reason: z.string().trim().min(1).max(1000) }).strict(),
  z.object({
    type: z.literal("message"),
    project: projectId,
    body: z.string().trim().min(1).max(4000),
  }).strict(),
]);

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

async function database(request) {
  try {
    if (!await sessaoValida(request.headers.get("cookie"))) {
      return json({ error: "Inicia sessão no painel." }, 401);
    }
  } catch {
    return json({ error: "A autenticação está indisponível." }, 503);
  }
  return getClient() ?? json({ error: "A base de dados está indisponível." }, 503);
}

function unavailable() {
  return json({ error: "Os dados do Command estão indisponíveis." }, 503);
}

export async function GET(request) {
  const db = await database(request);
  if (db instanceof Response) return db;

  try {
    const project = new URL(request.url).searchParams.get("project");
    if (project === null) {
      const [{ data, error }, links] = await Promise.all([
        db.from("projects").select("id, name, status").order("name").order("id"), carregarLinks(db),
      ]);
      return error ? unavailable() : json({ projects: data.filter(project => isCommandProject(project.id)), links });
    }

    if (!projectId.safeParse(project).success) return json({ error: "Projeto inválido." }, 400);
    if (!isCommandProject(project)) return json({ error: "Projeto fora do âmbito do Command." }, 403);
    const { data: exists, error } = await db.from("projects").select("id").eq("id", project).maybeSingle();
    if (error) return unavailable();
    if (!exists) return json({ error: "Projeto inexistente." }, 404);

    const [missions, messages, pending] = await Promise.all([
      db.from("command_missions").select(missionFields)
        .eq("project_id", project).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50),
      db.from("command_messages").select("id, body, created_at")
        .eq("project_id", project).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50),
      db.from("pendencias_negocio").select("id, titulo, detalhe, tipo, prioridade, status")
        .eq("area_slug", project).order("created_at").order("id").limit(200),
    ]);
    if (missions.error || messages.error) return unavailable();
    return json({
      missions: missions.data.map(missionView),
      messages: messages.data,
      // null = não foi possível ler: o ecrã diz isso, em vez de «nada em falta»
      pending: pending.error ? null : pending.data,
      executionAvailable: eligibleWorkers(await activeWorkers(db), project).length >= 2,
    });
  } catch {
    return unavailable();
  }
}

export async function POST(request) {
  const db = await database(request);
  if (db instanceof Response) return db;
  const site = request.headers.get("sec-fetch-site");
  const protocol = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.slice(0, -1);
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  if (!origin || (site ? site !== "same-origin" : origin !== `${protocol}://${host}`)) {
    return json({ error: "Origem do pedido inválida." }, 403);
  }

  const input = command.safeParse(await request.json().catch(() => null));
  if (!input.success) return json({ error: "Dados inválidos." }, 400);
  const { project, type } = input.data;
  if (!isCommandProject(project)) return json({ error: "Projeto fora do âmbito do Command." }, 403);

  try {
    const { data, error } = await db.from("projects").select("id").eq("id", project).maybeSingle();
    if (error) return unavailable();
    if (!data) return json({ error: "Projeto inexistente." }, 404);

    if (type === "draft") {
      const draft = {
        status: "draft",
        objective: input.data.objective,
        criteria: input.data.criteria,
        additionalBudget: 0,
      };
      const { error: insertError } = await db.from("command_missions").insert({ project_id: data.id, mission: draft });
      return insertError ? unavailable() : json({ ok: true }, 201);
    }

    if (type !== "message") {
      if (type === "queue" && eligibleWorkers(await activeWorkers(db), project).length < 2) {
        return json({ error: "O projeto requer dois fornecedores autorizados." }, 503);
      }
      const { data: row, error: readError } = await db.from("command_missions")
        .select(missionFields).eq("id", input.data.missionId).eq("project_id", project).maybeSingle();
      if (readError) return unavailable();
      if (!row) return json({ error: "Missão inexistente." }, 404);
      if (row.revision !== input.data.revision) return json({ error: "A missão foi alterada." }, 409);
      let next;
      try {
        next = transition(row.mission, input.data);
      } catch {
        return json({ error: "A ação não é válida para o estado atual." }, 409);
      }
      const saved = await saveTransition(db, row, next);
      return saved ? json({ mission: missionView(saved) }) : json({ error: "A missão foi alterada." }, 409);
    }

    const { error: insertError } = await db.from("command_messages").insert({
      project_id: data.id,
      body: input.data.body,
    });
    return insertError ? unavailable() : json({ ok: true }, 201);
  } catch {
    return unavailable();
  }
}
