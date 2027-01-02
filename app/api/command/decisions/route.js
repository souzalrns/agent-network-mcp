import { getClient } from "../../../../lib/memory.js";
import { lerTudo } from "../../../../lib/commandInventory.mjs";
import { activeWorkers, projectReady } from "../../../../lib/commandWorkers.js";
import { sessaoValida } from "../../dashboard/_lib/session.js";
import { decisionList, DECISION_LIMIT, DECISION_STATES } from "../../../../lib/commandDecisions.mjs";

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request) {
  try {
    if (!await sessaoValida(request.headers.get("cookie"))) return json({ error: "Inicia sessão no painel." }, 401);
    const db = getClient();
    if (!db) return json({ error: "A base de dados está indisponível." }, 503);
    const [projects, missions] = await Promise.all([
      lerTudo(() => db.from("projects").select("id, name")),
      db.from("command_missions").select("id, project_id, revision, created_at, mission")
        .in("mission->>status", DECISION_STATES).not("project_id", "ilike", "vianna-gestao")
        .order("created_at").order("id").limit(DECISION_LIMIT + 1),
    ]);
    if (missions.error) throw new Error("Dados indisponíveis");
    // A mesma regra que o servidor aplica ao autorizar: executor e fiscalizador distintos.
    const workers = await activeWorkers(db);
    const result = decisionList(missions.data, projects.linhas, id => projectReady(workers, id));
    return json({ ...result, partial: result.partial || !projects.completo });
  } catch {
    return json({ error: "Não foi possível carregar as decisões." }, 503);
  }
}
