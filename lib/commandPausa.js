import { randomUUID } from "node:crypto";
import { isCommandProject } from "./commandProjects.js";

// Botão de parada dos workers: um interruptor geral e um por projeto. Só há execução
// com os dois ligados. Sem registo explícito de "ligado", está parada. Se a leitura
// falhar, o worker conta como parado; o painel recebe erro, e nunca uma parada que
// ninguém confirmou. O estado vive no projeto interno "lrnsdigital", que
// existe em `projects` (chave estrangeira) mas não no enum das tools MCP: nenhum
// agente o altera por essa via, nem o do próprio projeto.
const interno = "lrnsdigital";
const chave = project => project ? `command_execucao:${project}` : "command_execucao";
const estadosAtivos = ["queued", "running", "review", "correction"];

async function interruptor(db, project) {
  const { data, error } = await db.from("project_state").select("value")
    .eq("project", interno).eq("key", chave(project)).maybeSingle();
  if (error) throw new Error("Estado de execução indisponível");
  return data?.value?.ligada === true;
}

export async function estadoExecucao(db, project) {
  const [geral, projeto] = await Promise.all([interruptor(db), project ? interruptor(db, project) : null]);
  return project ? { geral, projeto, ligada: geral && projeto } : { ligada: geral };
}

export async function execucaoLigada(db, project) {
  try {
    return (await estadoExecucao(db, project)).ligada;
  } catch {
    return false;
  }
}

// Barreira da parada. O worker lê a missão, só depois confirma o interruptor, e grava
// com a revisão que leu. Ao parar, desliga-se primeiro e avança-se depois a revisão das
// missões ativas: quem leu antes falha a gravação, quem lê depois já vê "parado".
// Se a revisão mudou entretanto, a leitura antiga já não vale e não é preciso repetir.
async function invalidarLeituras(db, project) {
  let ultimo = null;
  for (;;) {
    let consulta = db.from("command_missions").select("id, revision").in("mission->>status", estadosAtivos);
    if (project) consulta = consulta.eq("project_id", project);
    if (ultimo) consulta = consulta.gt("id", ultimo);
    const { data, error } = await consulta.order("id").limit(100);
    if (error) throw new Error("Parada por confirmar");
    if (!data.length) return;
    for (let i = 0; i < data.length; i += 10) {
      const gravacoes = await Promise.all(data.slice(i, i + 10).map(({ id, revision }) =>
        db.from("command_missions").update({ revision: revision + 1 }).eq("id", id).eq("revision", revision)));
      if (gravacoes.some(g => g.error)) throw new Error("Parada por confirmar");
    }
    ultimo = data.at(-1).id;
  }
}

// Outro pedido (religar ou parar) mexeu no mesmo interruptor antes de a parada acabar.
export class ParadaUltrapassada extends Error {}

// Cada mudança leva uma ordem única. No fim da barreira, a parada só vale se o registo
// ainda for o dela: ver apenas "desligada" não chega, porque alguém pode ter religado e
// parado de novo, e a barreira dessa segunda parada pode não ter terminado.
async function confirmarParada(db, project, ordem) {
  const { data, error } = await db.from("project_state").select("value")
    .eq("project", interno).eq("key", chave(project)).maybeSingle();
  if (error) throw new Error("Parada por confirmar");
  if (data?.value?.ligada !== false || data.value.ordem !== ordem) throw new ParadaUltrapassada();
}

// Quando uma paragem termina sem erro, nenhuma reserva ou entrega posterior é aceite até
// alguém voltar a ligar. Devolve o estado que confirmou, sem o reler depois: uma leitura
// nova podia já trazer um religar posterior.
// Não interrompe um processo de IA já em curso: só impede que o resultado entre.
export async function mudarExecucao(db, ligada, project) {
  if (project && !isCommandProject(project)) throw new Error("Projeto fora do âmbito do Command");
  const agora = new Date().toISOString();
  const ordem = randomUUID();
  const { error } = await db.from("project_state")
    .upsert({ project: interno, key: chave(project), value: { ligada, em: agora, ordem }, updated_at: agora }, { onConflict: "project,key" });
  if (error) throw new Error("Estado de execução indisponível");
  if (ligada) return estadoExecucao(db, project);
  await invalidarLeituras(db, project);
  // A parada do projeto não depende do geral: se este não se conseguir ler, fica por confirmar (null).
  const geral = project ? await interruptor(db).catch(() => null) : false;
  await confirmarParada(db, project, ordem);
  return project ? { geral, projeto: false, ligada: false } : { ligada: false };
}
