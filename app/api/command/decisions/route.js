import { getClient } from "../../../../lib/memory.js";
import { commandWorkers, eligibleWorkers } from "../../../../lib/commandWorkers.js";
import { sessaoValida } from "../../dashboard/_lib/session.js";
import { decisionList, DECISION_LIMIT } from "../../../../lib/commandDecisions.mjs";

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request) {
  try {
    if (!await sessaoValida(request.headers.get("cookie"))) return json({ error: "Inicia sessão no painel." }, 401);
    const db = getClient();
    if (!db) return json({ error: "A base de dados está indisponível." }, 503);
    const [projects, missions] = await Promise.all([
      db.from("projects").select("id, name").order("id").limit(1000),
      db.from("command_missions").select("id, project_id, revision, created_at, mission")
        .eq("mission->>status", "draft").not("project_id", "ilike", "vianna-gestao")
        .order("created_at").order("id").limit(DECISION_LIMIT + 1),
    ]);
    if (projects.error || missions.error) throw new Error("Dados indisponíveis");
    // O catálogo pode estar paginado pelo servidor; nunca apresentar a vista como completa se atingir o limite.
    const workers = commandWorkers();
    const result = decisionList(missions.data, projects.data, id => eligibleWorkers(workers, id).length >= 2);
    return json({ ...result, partial: result.partial || projects.data.length >= 1000 });
  } catch {
    return json({ error: "Não foi possível carregar as decisões." }, 503);
  }
}
