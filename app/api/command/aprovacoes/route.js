import { z } from "zod";
import { dbAcesso, mesmaOrigem, resposta, sessaoValida } from "../../dashboard/_lib/session.js";
import { isCommandProject } from "../../../../lib/commandProjects.js";
import { imagensSeguras } from "../../../../lib/commandAprovacoes.mjs";

const campos = "id, project_id, grupo, titulo, onde, texto, imagens, falta, por_conferir, versao, decisao, comentario, decidida_em";
const decidir = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
  versao: z.number().int().positive(),
  decisao: z.enum(["aprovada", "alterar", "recusada"]),
  comentario: z.string().trim().max(2000).default(""),
}).strict().refine(d => d.decisao !== "alterar" || d.comentario, "Falta dizer o que mudar.");

async function comSessao(request, trabalho) {
  if (request.method !== "GET" && !mesmaOrigem(request)) return resposta({ error: "Origem do pedido inválida." }, 403);
  try {
    const db = dbAcesso();
    if (!await sessaoValida(request.headers.get("cookie"), db)) return resposta({ error: "Inicia sessão no Command." }, 401);
    return await trabalho(db);
  } catch {
    return resposta({ error: "As aprovações estão indisponíveis. Tenta outra vez." }, 503);
  }
}

export const GET = request => comSessao(request, async db => {
  const { data, error } = await db.from("command_aprovacoes").select(campos).order("ordem").order("id").limit(200);
  if (error) throw new Error("Aprovações indisponíveis");
  return resposta({ aprovacoes: data.filter(a => isCommandProject(a.project_id)).map(a => ({ ...a, imagens: imagensSeguras(a.imagens) })) });
});

// Só regista a decisão. Não publica, não envia e não chama nenhum serviço.
export const POST = request => comSessao(request, async db => {
  const pedido = decidir.safeParse(await request.json().catch(() => null));
  if (!pedido.success) return resposta({ error: "Dados inválidos." }, 400);
  const { id, versao, decisao, comentario } = pedido.data;
  const { data, error } = await db.from("command_aprovacoes")
    .update({ decisao, comentario: comentario || null, decidida_em: new Date().toISOString() })
    .eq("id", id).eq("versao", versao).is("por_conferir", null).select("id").maybeSingle();
  if (error) throw new Error("Aprovações indisponíveis");
  return data ? resposta({ ok: true }) : resposta({ error: "Esta peça mudou ou ainda não pode ser decidida. Atualiza e vê de novo." }, 409);
});
