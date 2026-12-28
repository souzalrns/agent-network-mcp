import { dbAcesso, mesmaOrigem, resposta, terminarSessao } from "../_lib/session.js";

export async function POST(request) {
  if (!mesmaOrigem(request)) return resposta({ error: "Origem do pedido inválida" }, 403);
  try {
    return resposta({ ok: true }, 200, { "Set-Cookie": await terminarSessao(request.headers.get("cookie"), dbAcesso()) });
  } catch {
    return resposta({ error: "Não foi possível terminar a sessão" }, 503);
  }
}
