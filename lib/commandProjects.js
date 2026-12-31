export function isCommandProject(projectId) {
  return typeof projectId === "string" && projectId.trim().toLowerCase() !== "vianna-gestao";
}

// Projetos do Command que não são agentes da rede. Vivem na mesma tabela
// `projects`, mas o painel antigo trata cada linha como um agente: lá são excluídos.
export const PROJETOS_SEM_AGENTE = ["estoque", "command", "network", "pcu", "o-bode"];
// As aplicações entram só pela base de dados, com o id «app-…»: os nomes ainda não lançados não ficam no código público.
export const isApp = id => String(id).startsWith("app-");
export const filtroApps = "app-%";
export const filtroSemAgente = `(${PROJETOS_SEM_AGENTE.join(",")})`;
