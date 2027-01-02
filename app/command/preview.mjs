// Dados exclusivamente fictícios, sem acesso ao Supabase.
export const previewProject = { id: 'demonstracao', name: 'Projeto de demonstração', status: 'Em planeamento' };
export const previewCatalog = { projects: [previewProject] };
export const previewWorkspace = {
  executionAvailable: false,
  missions: [
    { id: 'demo-1', revision: 0, mission: { status: 'draft', objective: 'Preparar uma campanha de divulgação', criteria: ['Definir o público', 'Validar o tema antes da publicação'] } },
    { id: 'demo-2', revision: 0, mission: { status: 'completed', objective: 'Organizar o plano de trabalho', criteria: ['Definir etapas e responsáveis'] } },
  ],
  messages: [{ id: 'demo-message', body: 'Exemplo: proposta de tema à espera de avaliação.', created_at: '2026-12-01T10:00:00Z' }],
};

const previewTask = { id: 'demo-tarefa', titulo: 'Escolher o tema da campanha (exemplo)', estado: 'pendente', aberta: true, tipo: 'acao', prioridade: 'alta', prazo: null, responsavel: 'decisão humana', bloqueada: false, bloqueio: null, atualizadaEm: '2026-12-01' };
export const previewInventory = { dados: {
  versao: 2, completo: true, completoPorFonte: {}, tipos: { negocio: 'Negócio' }, semProjeto: [],
  itens: [{ id: previewProject.id, nome: previewProject.name, tipo: 'negocio', estadoCatalogo: 'fictício', estadoComprovado: 'por confirmar',
    proximaAcao: previewTask, abertas: 1, bloqueadas: 0, decisoesHumanas: 1, porEstado: { pendente: 1 }, pendencias: [previewTask] }],
} };

export function shouldShowPreview(status) {
  return status === 401;
}
