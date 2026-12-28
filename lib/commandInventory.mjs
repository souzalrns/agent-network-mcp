// Inventário do Command: junta o catálogo (projects) e as pendências canónicas
// (pendencias_negocio) numa leitura única. Não cria estado: o que as fontes não
// dizem sai como "por confirmar". Só contém IDs já públicos em lib/agents.js.
export const TIPOS = Object.freeze({
  negocio: "Negócio", produto: "Aplicação independente", infraestrutura: "Infraestrutura",
  agente: "Área de agentes", por_classificar: "Por classificar",
});

const porTipo = {
  negocio: ["viannalegal", "sst", "canidelo", "hvac", "construtora", "reformas", "pladur"],
  produto: ["mesaflow", "apps-produto"],
  infraestrutura: ["lrnsdigital", "arquitetura-agentes", "arquitetura-sistemas", "planejador", "desenvolvimento", "revisor-codigo", "qualidade-dados", "guia-tdd", "radar-ferramentas"],
  agente: ["direito-br-pt", "investimentos-brasil", "gestao-empresarial", "contabilidade", "design", "cursos-formacoes", "imobiliario-digital",
    "engenharia-civil-arquitetura", "engenharia-eletrica-hidraulica", "refrigeracao-hvac", "eletrodomesticos", "cardiologia", "dermatologia",
    "oftalmologia", "marketing", "comunicacoes-atendimento", "produto-tech-transversal"],
};
const tipoDe = new Map(Object.entries(porTipo).flatMap(([tipo, ids]) => ids.map(id => [id, tipo])));

// A área da pendência nem sempre tem o ID do projeto. Correspondências explícitas,
// nunca deduzidas pelo nome; as restantes ficam em "semProjeto".
const projetoDaArea = {
  "sst-portugal": "sst", "kathia-tsst": "sst", termobuild: "construtora",
  "agent-network": "arquitetura-agentes", "agent-network-mcp": "arquitetura-agentes",
  infraestrutura: "lrnsdigital", "ferramentas-scripts": "lrnsdigital", "ideias-produtos-pcu": "apps-produto",
};
const EXCLUIDOS = new Set(["vianna-gestao"]);
const peso = { alta: 0, media: 1, baixa: 2 };

function pendenciaVista(p) {
  return {
    id: p.id, titulo: p.titulo, prioridade: p.prioridade ?? null, prazo: p.prazo ?? null,
    responsavel: p.requer_intervencao_humana ? "decisão humana" : "IA",
    bloqueio: p.bloqueado_por || null, atualizadaEm: p.updated_at ?? null,
  };
}

export function montarInventario(projects, pendencias) {
  const visiveis = projects.filter(p => !EXCLUIDOS.has(String(p.id).trim().toLowerCase()));
  const ids = new Set(visiveis.map(p => String(p.id)));
  const porProjeto = new Map(), semProjeto = [];
  for (const p of pendencias) {
    if (p.status === "concluido" || EXCLUIDOS.has(p.area_slug)) continue;
    const id = projetoDaArea[p.area_slug] ?? p.area_slug;
    if (!ids.has(id)) { semProjeto.push({ area: p.area_slug ?? null, ...pendenciaVista(p) }); continue; }
    porProjeto.set(id, [...(porProjeto.get(id) ?? []), p]);
  }
  const ordem = (a, b) => Number(Boolean(a.bloqueado_por)) - Number(Boolean(b.bloqueado_por))
    || (peso[a.prioridade] ?? 3) - (peso[b.prioridade] ?? 3)
    || String(b.updated_at).localeCompare(String(a.updated_at));
  const itens = visiveis.map(p => {
    const abertas = (porProjeto.get(String(p.id)) ?? []).sort(ordem).map(pendenciaVista);
    return {
      id: String(p.id), nome: p.name || String(p.id), tipo: tipoDe.get(String(p.id)) ?? "por_classificar",
      // "aberto" no catálogo só diz que a área existe; não prova que está em produção.
      estadoCatalogo: p.status ?? null, estadoComprovado: "por confirmar",
      proximaAcao: abertas[0] ?? null, abertas: abertas.length,
      bloqueadas: abertas.filter(x => x.bloqueio).length,
      decisoesHumanas: abertas.filter(x => x.responsavel === "decisão humana").length,
    };
  });
  return { versao: 1, fonte: ["projects", "pendencias_negocio"], tipos: TIPOS, itens, semProjeto };
}
