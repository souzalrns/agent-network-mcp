import { getClient } from "../../../../lib/memory.js";
import { lerTudo, montarInventario } from "../../../../lib/commandInventory.mjs";
import { sessaoValida } from "../../dashboard/_lib/session.js";

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

// Só leitura e só com sessão. Contrato em docs/ops/INVENTARIO-COMMAND.md.
export async function GET(request) {
  try {
    if (!await sessaoValida(request.headers.get("cookie"))) return json({ error: "Inicia sessão no painel." }, 401);
    const db = getClient();
    if (!db) return json({ error: "A base de dados está indisponível." }, 503);
    const [projects, pendencias] = await Promise.all([
      lerTudo(() => db.from("projects").select("id, name, status")),
      // As pendências da Vianna Gestão não são lidas; em `projects`, só montarInventario a exclui.
      lerTudo(() => db.from("pendencias_negocio")
        .select("id, titulo, detalhe, area_slug, tipo, prioridade, prazo, status, bloqueado_por, requer_intervencao_humana, updated_at")
        .or("area_slug.is.null,area_slug.not.ilike.*vianna*gest*")),
    ]);
    return json(montarInventario(projects.linhas, pendencias.linhas,
      { projects: projects.completo, pendencias_negocio: pendencias.completo }));
  } catch {
    return json({ error: "O inventário está indisponível." }, 503);
  }
}
