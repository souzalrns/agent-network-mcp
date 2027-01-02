import { z } from "zod";
import { getClient } from "../../../../lib/memory.js";
import { ParadaUltrapassada, estadoExecucao, mudarExecucao } from "../../../../lib/commandPausa.js";
import { isCommandProject } from "../../../../lib/commandProjects.js";
import { sessaoValida } from "../../dashboard/_lib/session.js";

const projeto = z.string().trim().min(1).max(150);
const corpoSchema = z.object({ ligada: z.boolean(), project: projeto.optional() }).strict();
const json = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

async function tratar(request, acao) {
  try {
    if (!await sessaoValida(request.headers.get("cookie"))) return json({ error: "Inicia sessão no painel." }, 401);
    const db = getClient();
    if (!db) return json({ error: "A base de dados está indisponível." }, 503);
    return await acao(db);
  } catch (erro) {
    if (erro instanceof ParadaUltrapassada) {
      return json({ error: "Outro pedido mudou este interruptor durante a parada. A parada não está confirmada: repete o pedido." }, 409);
    }
    return json({ error: "Não foi possível confirmar o estado da execução. Se estavas a parar, repete o pedido." }, 503);
  }
}

// Um nome errado não pode passar por uma paragem bem-sucedida.
async function recusaProjeto(db, project) {
  if (!isCommandProject(project)) return json({ error: "Projeto fora do âmbito do Command." }, 403);
  const { data, error } = await db.from("projects").select("id").eq("id", project).maybeSingle();
  if (error) throw new Error("Projetos indisponíveis");
  return data ? null : json({ error: "Projeto inexistente." }, 404);
}

export function GET(request) {
  return tratar(request, async db => {
    const pedido = new URL(request.url).searchParams.get("project");
    if (pedido === null) return json(await estadoExecucao(db));
    const project = projeto.safeParse(pedido);
    if (!project.success) return json({ error: "Projeto inválido." }, 400);
    return await recusaProjeto(db, project.data) ?? json(await estadoExecucao(db, project.data));
  });
}

export function POST(request) {
  return tratar(request, async db => {
    if (request.headers.get("sec-fetch-site") !== "same-origin") return json({ error: "Origem do pedido inválida." }, 403);
    const corpo = corpoSchema.safeParse(await request.json().catch(() => null));
    if (!corpo.success) return json({ error: "Dados inválidos." }, 400);
    const { ligada, project } = corpo.data;
    const recusa = project && await recusaProjeto(db, project);
    if (recusa) return recusa;
    return json({
      ...await mudarExecucao(db, ligada, project),
      ...(ligada ? {} : { aviso: "Novas reservas e entregas ficam recusadas. Um processo de IA já em curso não é interrompido: termina, e o resultado é recusado." }),
    });
  });
}
