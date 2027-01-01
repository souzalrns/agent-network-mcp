import { dbAcesso, resposta } from "../../../dashboard/_lib/session.js";
import { gastarBilhete } from "../../../../../lib/commandBilhetes.mjs";

// Chamado pelo servidor da redação. O próprio bilhete (256 bits, uso único, 60 s) é a autorização.
export async function POST(request) {
  const corpo = await request.json().catch(() => null);
  try {
    const ok = await gastarBilhete(dbAcesso(), "o-bode", corpo?.bilhete);
    return resposta({ ok }, ok ? 200 : 401);
  } catch {
    return resposta({ ok: false }, 503);
  }
}
