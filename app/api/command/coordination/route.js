import { sessaoValida } from "../../dashboard/_lib/session.js";
import { readQueue } from "../../../../lib/commandCoordination.mjs";
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request) {
  try {
    if (!await sessaoValida(request.headers.get("cookie"))) return json({ error: "Inicia sessão no painel." }, 401);
  } catch {
    return json({ error: "A autenticação está indisponível." }, 503);
  }
  try {
    // Opcional: um token só de leitura evita o limite da API pública. Sem ele, funciona na mesma.
    return json(await readQueue(fetch, process.env.COMMAND_GITHUB_TOKEN));
  } catch {
    return json({ error: "Não foi possível consultar a fila no GitHub. O histórico não está disponível aqui; abre a fila diretamente." }, 503);
  }
}
