import { z } from "zod";
import { getClient } from "../../../lib/memory.js";
import { transition } from "../../../lib/commandMission.mjs";
import { sessaoValida } from "../dashboard/_lib/session.js";

const projectId = z.string().trim().min(1).max(200);
const command = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("draft"),
    project: projectId,
    objective: z.string().trim().min(1).max(4000),
    criteria: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
  }).strict(),
  z.object({
    type: z.literal("message"),
    project: projectId,
    body: z.string().trim().min(1).max(4000),
  }).strict(),
]);

function json(data, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function database(request) {
  try {
    if (!sessaoValida(request.headers.get("cookie"))) {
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
  const db = database(request);
  if (db instanceof Response) return db;

  try {
    const project = new URL(request.url).searchParams.get("project");
    if (project === null) {
      const { data, error } = await db.from("projects").select("id, name, status").order("name").order("id");
      return error ? unavailable() : json({ projects: data });
    }

    if (!projectId.safeParse(project).success) return json({ error: "Projeto inválido." }, 400);
    const { data: exists, error } = await db.from("projects").select("id").eq("id", project).maybeSingle();
    if (error) return unavailable();
    if (!exists) return json({ error: "Projeto inexistente." }, 404);

    const [missions, messages] = await Promise.all([
      db.from("command_missions").select("id, mission, created_at, updated_at")
        .eq("project_id", project).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50),
      db.from("command_messages").select("id, body, created_at")
        .eq("project_id", project).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50),
    ]);
    if (missions.error || messages.error) return unavailable();
    return json({ missions: missions.data, messages: messages.data });
  } catch {
    return unavailable();
  }
}

export async function POST(request) {
  const db = database(request);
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
      transition(draft, { type: "queue" });
      const { error: insertError } = await db.from("command_missions").insert({ project_id: data.id, mission: draft });
      return insertError ? unavailable() : json({ ok: true }, 201);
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
