// A mesma definição alimenta os contadores e as listas detalhadas.
export const missionFilters = [
  { id: 'active', label: 'Missões ativas', statuses: ['queued', 'running', 'review', 'correction'] },
  { id: 'completed', label: 'Entregues', statuses: ['completed'] },
  { id: 'review', label: 'Em revisão', statuses: ['review'] },
  { id: 'draft', label: 'Por autorizar', statuses: ['draft'] },
];

export function filterMissions(missions, id) {
  const filter = missionFilters.find(item => item.id === id);
  return filter ? missions?.filter(({ mission }) => filter.statuses.includes(mission.status)) : missions;
}
