import { dbAcesso, mesmaOrigem, resposta, sessaoValida } from "../../dashboard/_lib/session.js";
import { areaValida, criarBilhete, REDACAO_URL } from "../../../../lib/commandBilhetes.mjs";

const ir = url => new Response(null, { status: 303, headers: { Location: url, "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });

// Formulário simples (sem JavaScript): assim o separador novo abre também no iPhone.
export async function POST(request) {
  if (!mesmaOrigem(request)) return resposta({ error: "Origem do pedido inválida." }, 403);
  try {
    const db = dbAcesso();
    if (!await sessaoValida(request.headers.get("cookie"), db)) return ir("/command");
    const form = await request.formData().catch(() => null);
    const destino = new URL("/redacao/entrar/command", REDACAO_URL);
    destino.searchParams.set("bilhete", await criarBilhete(db, "o-bode"));
    destino.searchParams.set("para", areaValida(form?.get("para")));
    return ir(destino.href);
  } catch {
    return resposta({ error: "Não foi possível abrir a redação. Tenta outra vez." }, 503);
  }
}
