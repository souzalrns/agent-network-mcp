import { getClient } from "../../../../lib/memory.js";
import { montarInventario } from "../../../../lib/commandInventory.mjs";
import { sessaoValida } from "../../dashboard/_lib/session.js";

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

// Só leitura e só com sessão. Contrato em docs/ops/INVENTARIO-COMMAND.md.
export async function GET(request) {
  try {
    if (!await sessaoValida(request.headers.get("cookie"))) return json({ error: "Inicia sessão no painel." }, 401);
    const db = getClient();
    if (!db) return json({ error: "A base de dados está indisponível." }, 503);
    const [projects, pendencias] = await Promise.all([
      db.from("projects").select("id, name, status").order("name"),
      db.from("pendencias_negocio")
        .select("id, titulo, area_slug, prioridade, prazo, status, bloqueado_por, requer_intervencao_humana, updated_at")
        .neq("status", "concluido").limit(1000),
    ]);
    if (projects.error || pendencias.error) return json({ error: "O inventário está indisponível." }, 503);
    return json(montarInventario(projects.data, pendencias.data));
  } catch {
    return json({ error: "O inventário está indisponível." }, 503);
  }
}
