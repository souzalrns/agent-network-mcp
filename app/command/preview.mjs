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

export function shouldShowPreview(status) {
  return status === 401;
}
