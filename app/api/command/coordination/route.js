import { sessaoValida } from "../../dashboard/_lib/session.js";
import { coordinationFromComments, QUEUE_API } from "../../../../lib/commandCoordination.mjs";
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request) {
  try {
    if (!await sessaoValida(request.headers.get("cookie"))) return json({ error: "Inicia sessão no painel." }, 401);
    const r = await fetch(QUEUE_API, { cache: "no-store", signal: AbortSignal.timeout(6000),
      headers: { Accept: "application/vnd.github+json" } });
    if (!r.ok) return json({ error: "Não foi possível consultar a fila no GitHub." }, 503);
    return json(coordinationFromComments(await r.json(), /rel="next"/.test(r.headers.get("link") || "")));
  } catch {
    return json({ error: "Comunicação indisponível. Consulta o GitHub diretamente." }, 503);
  }
}
