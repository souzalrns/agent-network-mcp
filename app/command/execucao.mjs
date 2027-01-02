// Traduz os interruptores para uma frase. "Ligada" só quer dizer que o servidor aceita
// trabalho dos workers; nunca que uma IA esteja a correr.
export function descreverExecucao(estado, project, disponivel) {
  if (!estado) return { titulo: "Estado por confirmar", nota: "Não foi possível ler o interruptor. Não assumas que está parada nem ligada." };
  const geral = project ? estado.geral : estado.ligada;
  if (!geral) return { titulo: "Parada em todos os projetos", nota: "O interruptor geral está desligado: nenhuma reserva nem entrega é aceite." };
  if (project && !estado.projeto) return { titulo: "Parada neste projeto", nota: "O geral está ligado, mas o deste projeto está desligado." };
  if (project && disponivel === undefined) return { titulo: "Por confirmar neste projeto", nota: "Os interruptores estão ligados, mas ainda não se sabe se há executor e fiscalizador registados." };
  if (project && !disponivel) return { titulo: "Indisponível neste projeto", nota: "Os interruptores estão ligados, mas falta registar um executor e um fiscalizador de fornecedores diferentes." };
  return project
    ? { titulo: "Permitida neste projeto", nota: "O servidor aceita trabalho. Isto não prova que uma IA esteja a correr: vê as reservas e o histórico das missões." }
    : { titulo: "Interruptor geral ligado", nota: "Cada projeto tem ainda o seu interruptor. Isto não prova que uma IA esteja a correr." };
}
