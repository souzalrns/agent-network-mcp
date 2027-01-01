import { z } from "zod";
import { dbAcesso, mesmaOrigem, resposta, sessaoValida } from "../../dashboard/_lib/session.js";
import { commandWorkers } from "../../../../lib/commandWorkers.js";
import { IAS, PROJETO_TESTE } from "../../../../lib/commandChaves.mjs";

const provider = z.enum(IAS.map(ia => ia.id));
// A chave nunca é aceite aqui: só o resumo.
const criar = z.object({ provider, tokenSha256: z.string().regex(/^[0-9a-f]{64}$/) }).strict();
const revogar = z.object({ provider }).strict();

async function comSessao(request, trabalho) {
  if (request.method !== "GET" && !mesmaOrigem(request)) return resposta({ error: "Origem do pedido inválida." }, 403);
  try {
    const db = dbAcesso();
    if (!await sessaoValida(request.headers.get("cookie"), db)) return resposta({ error: "Inicia sessão no Command." }, 401);
    return await trabalho(db);
  } catch {
    return resposta({ error: "As chaves estão indisponíveis. Tenta outra vez." }, 503);
  }
}

export const GET = request => comSessao(request, async db => {
  const { data, error } = await db.from("command_chaves").select("provider, projects, criada_em, usada_em, revogada_em");
  if (error) throw new Error("Chaves indisponíveis");
  const antigas = commandWorkers().filter(w => !data.some(c => c.provider === w.provider))
    .map(w => ({ provider: w.provider, projects: w.projects, antiga: true }));
  return resposta({ chaves: [...data.filter(c => !c.revogada_em), ...antigas] });
});

export const POST = request => comSessao(request, async db => {
  const pedido = criar.safeParse(await request.json().catch(() => null));
  if (!pedido.success) return resposta({ error: "Dados inválidos." }, 400);
  const { error } = await db.from("command_chaves").upsert({
    provider: pedido.data.provider, token_sha256: pedido.data.tokenSha256, projects: [PROJETO_TESTE],
    criada_em: new Date().toISOString(), usada_em: null, revogada_em: null,
  });
  if (error) throw new Error("Chaves indisponíveis");
  return resposta({ ok: true }, 201);
});

export const DELETE = request => comSessao(request, async db => {
  const pedido = revogar.safeParse(await request.json().catch(() => null));
  if (!pedido.success) return resposta({ error: "Dados inválidos." }, 400);
  const { error } = await db.from("command_chaves").update({ revogada_em: new Date().toISOString() }).eq("provider", pedido.data.provider);
  if (error) throw new Error("Chaves indisponíveis");
  return resposta({ ok: true });
});
