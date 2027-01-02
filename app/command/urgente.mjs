// A tarefa de prioridade alta a mostrar por projeto. O inventário já as traz por ordem:
// primeiro as que se podem fazer, depois as bloqueadas. Notas informativas não são tarefas.
export function urgentes(itens = []) {
  return itens.map(({ id, nome, pendencias }) => {
    const altas = pendencias.filter(p => p.aberta && p.prioridade === "alta" && p.tipo !== "info");
    return { id, nome, tarefa: altas[0], altas: altas.length };
  }).filter(p => p.altas).sort((a, b) => Number(a.tarefa.bloqueada) - Number(b.tarefa.bloqueada));
}
