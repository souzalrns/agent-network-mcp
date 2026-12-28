// Botão de parada dos workers. Falha fechada: sem registo explícito de "ligado",
// ou se a leitura falhar, a execução está parada. Usa o projeto interno
// "lrnsdigital", que existe em `projects` (chave estrangeira) mas não no enum das
// tools MCP: nenhum agente o altera por essa via.
const chave = { project: "lrnsdigital", key: "command_execucao" };

export async function execucaoLigada(db) {
  const { data, error } = await db.from("project_state").select("value")
    .eq("project", chave.project).eq("key", chave.key).maybeSingle();
  return !error && data?.value?.ligada === true;
}

export async function mudarExecucao(db, ligada) {
  const agora = new Date().toISOString();
  const { error } = await db.from("project_state")
    .upsert({ ...chave, value: { ligada, em: agora }, updated_at: agora }, { onConflict: "project,key" });
  if (error) throw new Error("Estado de execução indisponível");
}
