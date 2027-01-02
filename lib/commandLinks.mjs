// Endereços de acesso de cada projeto. Vivem na base de dados (project_state,
// projeto interno "lrnsdigital", chave "command_links") para não publicar ligações privadas no
// repositório. Só saem pela API com sessão. Tudo o que não for https é ignorado.
import { z } from "zod";

const link = z.object({ nome: z.string().trim().min(1).max(60), url: z.string().url().startsWith("https://").max(500) });

export function lerLinks(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value)
    .map(([id, lista]) => [id, (Array.isArray(lista) ? lista : []).map(l => link.safeParse(l)).filter(r => r.success).map(r => r.data)])
    .filter(([, lista]) => lista.length));
}

// Só saem os endereços de projetos que a resposta também mostra: o resto nem chega ao browser.
export function linksVisiveis(links, projects) {
  return Object.fromEntries(projects.filter(p => Object.hasOwn(links, p.id)).map(p => [p.id, links[p.id]]));
}

export async function carregarLinks(db) {
  const { data, error } = await db.from("project_state").select("value")
    .eq("project", "lrnsdigital").eq("key", "command_links").maybeSingle();
  return error ? {} : lerLinks(data?.value);
}
