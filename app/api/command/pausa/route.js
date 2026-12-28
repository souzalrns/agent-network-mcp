import { getClient } from "../../../../lib/memory.js";
import { execucaoLigada, mudarExecucao } from "../../../../lib/commandPausa.js";
import { sessaoValida } from "../../dashboard/_lib/session.js";

const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function tratar(request, acao) {
  try {
    if (!await sessaoValida(request.headers.get("cookie"))) return json({ error: "Inicia sessão no painel." }, 401);
    const db = getClient();
    if (!db) return json({ error: "A base de dados está indisponível." }, 503);
    return await acao(db);
  } catch {
    return json({ error: "Não foi possível confirmar o estado da execução." }, 503);
  }
}

export function GET(request) {
  return tratar(request, async db => json({ ligada: await execucaoLigada(db) }));
}

export function POST(request) {
  return tratar(request, async db => {
    if (request.headers.get("sec-fetch-site") !== "same-origin") return json({ error: "Origem do pedido inválida." }, 403);
    const corpo = await request.json().catch(() => null);
    if (typeof corpo?.ligada !== "boolean") return json({ error: "Dados inválidos." }, 400);
    await mudarExecucao(db, corpo.ligada);
    return json({ ligada: corpo.ligada });
  });
}
