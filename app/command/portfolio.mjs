import { isApp } from '../../lib/commandProjects.js';

// Catálogo inicial de referências PÚBLICAS confirmadas no GitHub.
// Não é a lista canónica de todos os negócios e não contém dados pessoais,
// credenciais, repositórios privados, estado operacional nem tarefas duplicadas.
const github = 'https://github.com/souzalrns/';
const command = github + 'agent-network-mcp';
export const planUrl = command + '/blob/main/docs/LRNS-COMMAND-OPERATING-PLAN.md';
export const pendingUrl = github + 'network-agents-setup/blob/main/docs/initiatives/PENDENCIAS.md';

// Ordem e responsabilidades vêm do plano aprovado; não são estados de execução.
export const workOrder = [
  { id: 'security', title: 'Segurança e continuidade', scope: 'Infraestrutura', owner: 'Claude + GPT', next: 'Concluir a revisão de segurança privada e comprovar as correções.', source: command + '/pull/42' },
  { id: 'portfolio', title: 'Organização dos projetos', scope: 'Direção', owner: 'GPT, revisão Claude', next: 'Associar negócios, soluções independentes, pendências originais e fontes verificadas.', source: planUrl },
  { id: 'mission', title: 'Ensaio de comunicação entre IAs', scope: 'Ambiente de teste', owner: 'GPT + Claude', next: 'Preparar executor e fiscalizador; testar com dados fictícios após os requisitos de segurança.', source: planUrl },
  { id: 'vianna', title: 'Piloto de marketing ViannaLegal', scope: 'Negócio independente', owner: 'Rede de agentes', next: 'Preparar temas e materiais, medir contactos e obter aprovação da advogada antes de publicar.', source: planUrl },
  { id: 'distribution', title: 'Distribuição e novas oportunidades', scope: 'Fase posterior', owner: 'Rede de agentes', next: 'Automatizar apenas o processo validado; avaliar atendimento e comercialização com evidência.', source: planUrl },
];

export const portfolioGroups = [
  { id: 'business', title: 'Negócios e canais próprios', items: [
    { id: 'viannalegal', title: 'ViannaLegal', kind: 'Site e presença editorial', source: github + 'viannalegal-site', next: 'Preparar o piloto de marketing e medição de contactos.', plan: 'Prioridade comercial', operationalId: 'viannalegal' },
    { id: 'sst', title: 'SST Portugal', kind: 'Site de consultoria', source: github + 'sst-portugal-site', next: 'Verificar a prontidão atual e registar o próximo passo antes de promover.', plan: 'Avaliar', operationalId: 'sst' },
    { id: 'canidelo', title: 'Canidelo / Vista Mar', kind: 'Canal imobiliário', source: github + 'vistamar-gaia', next: 'Confirmar a situação atual e consolidar os canais duplicados, se aplicável.', plan: 'Avaliar', operationalId: 'canidelo' },
    { id: 'o-bode', title: 'O Bode', kind: 'Jornal digital (redação e site)', source: github + 'network-agents-setup/tree/claude/bode-editorial-planning-0k7bem/verticals/editorial', next: 'Em teste, por lançar. Decidir P-91 a P-94, depois domínio, registo na ERC, política de privacidade e Postiz.', plan: 'Em teste', operationalId: 'o-bode' },
  ] },
  { id: 'products', title: 'Aplicações independentes', items: [
    { id: 'estoque', title: 'Estoque de Casa', kind: 'Aplicação de consumo', source: github + 'estoque-de-casa', next: 'Rever prontidão e evidências dos testes antes de definir a distribuição.', plan: 'Avaliar', operationalId: 'estoque' },
  ] },
  { id: 'core', title: 'Infraestrutura e ferramentas', items: [
    { id: 'command', title: 'LRNS Command', kind: 'Central de direção', source: command, next: 'Executar o plano operacional e validar acesso, projetos e comunicação.', plan: 'Prioridade técnica', operationalId: 'command' },
    { id: 'network', title: 'Rede de agentes', kind: 'Motor e governança', source: github + 'network-agents-setup', next: 'Consultar pendências canónicas e disponibilizar capacidades necessárias, sem travar produtos independentes.', plan: 'Prioridade técnica', operationalId: 'network' },
    { id: 'pcu', title: 'PCU — núcleo genérico', kind: 'Referência de arquitetura', source: github + 'pcu-nucleo-generico', next: 'Verificar relação com o motor atual antes de qualquer novo desenvolvimento.', plan: 'Avaliar', operationalId: 'pcu' },
  ] },
];

export function matchPortfolioProject(item, projects = []) {
  // Correspondência explícita; nunca deduzir que área de agentes = negócio.
  return item.operationalId ? projects.find(project => String(project.id) === item.operationalId) : undefined;
}

// O que não tem cartão próprio no Portfólio. As aplicações «app-…» já aparecem em «Aplicações independentes».
export function outsidePortfolio(projects = []) {
  const comCartao = new Set(portfolioGroups.flatMap(group => group.items.map(item => item.operationalId)));
  return projects.filter(project => !comCartao.has(String(project.id)) && !isApp(project.id));
}

// Lista de «Projetos»: primeiro os do portfólio, pelos mesmos grupos; depois o resto do catálogo.
export function groupProjects(projects = []) {
  const grupos = portfolioGroups.map(group => ({
    title: group.title,
    projects: [
      ...group.items.map(item => matchPortfolioProject(item, projects)).filter(Boolean),
      ...(group.id === 'products' ? projects.filter(project => isApp(project.id)) : []),
    ],
  }));
  grupos.push({ title: 'Outros negócios e áreas', projects: outsidePortfolio(projects) });
  return grupos.filter(grupo => grupo.projects.length);
}
