import { isApp } from "./commandProjects.js";

// Inventário do Command: junta o catálogo (projects) e as pendências canónicas
// (pendencias_negocio) numa leitura única. Não cria estado: o que as fontes não
// dizem sai como "por confirmar". Só contém IDs já públicos no repositório.
export const TIPOS = Object.freeze({
  negocio: "Negócio", produto: "Aplicação independente", infraestrutura: "Infraestrutura",
  agente: "Área de agentes", por_classificar: "Por classificar",
});

// As aplicações «app-…» só existem na base de dados e reconhecem-se pelo prefixo.
const porTipo = {
  negocio: ["viannalegal", "sst", "canidelo", "hvac", "construtora", "reformas", "pladur", "o-bode"],
  produto: ["mesaflow", "estoque"],
  infraestrutura: ["lrnsdigital", "arquitetura-agentes", "arquitetura-sistemas", "planejador", "desenvolvimento", "revisor-codigo", "qualidade-dados", "guia-tdd", "radar-ferramentas",
    "command", "network", "pcu"],
  // "apps-produto" coordena as aplicações; não é uma aplicação.
  agente: ["apps-produto", "direito-br-pt", "investimentos-brasil", "gestao-empresarial", "contabilidade", "design", "cursos-formacoes", "imobiliario-digital",
    "engenharia-civil-arquitetura", "engenharia-eletrica-hidraulica", "refrigeracao-hvac", "eletrodomesticos", "cardiologia", "dermatologia",
    "oftalmologia", "marketing", "comunicacoes-atendimento", "produto-tech-transversal"],
};
const tipoDe = new Map(Object.entries(porTipo).flatMap(([tipo, ids]) => ids.map(id => [id, tipo])));

// A área da pendência nem sempre tem o ID do projeto. Só entram correspondências com
// prova no repositório: `prova` tem de aparecer na ficha do projeto (lib/agents.js) ou
// no portfólio, e um teste confirma-o. Sem prova, a pendência fica em "semProjeto".
export const CORRESPONDENCIAS = Object.freeze({
  "sst-portugal": { projeto: "sst", prova: "SST Portugal" },
  "kathia-tsst": { projeto: "sst", prova: "certificação TSST Nível 6 da Kathia" },
  termobuild: { projeto: "construtora", prova: "TermoBuild" },
  "agent-network": { projeto: "arquitetura-agentes", prova: "própria rede LRNSdigital" },
  "agent-network-mcp": { projeto: "arquitetura-agentes", prova: "este servidor MCP" },
  "pcu-nucleo-generico": { projeto: "pcu", prova: "/pcu-nucleo-generico" },
});

const excluido = id => /vianna[\s_-]*gest[aã]o/i.test(String(id ?? ""));
const FECHADAS = new Set(["concluido", "cancelado"]);
const peso = { alta: 0, media: 1, baixa: 2 };

export const PAGINA = 500;
const MAX_PAGINAS = 40;

// Lê uma tabela inteira por ordem de `id`. A posição é o último id lido, por isso uma
// linha alterada a meio não faz saltar nem repetir outras. Só uma página vazia prova o
// fim: o servidor pode devolver menos linhas do que as pedidas.
export async function lerTudo(consulta, maxPaginas = MAX_PAGINAS) {
  const linhas = [];
  let ultimo = null;
  for (let i = 0; i < maxPaginas; i++) {
    let pedido = consulta().order("id").limit(PAGINA);
    if (ultimo !== null) pedido = pedido.gt("id", ultimo);
    const { data, error } = await pedido;
    if (error) throw new Error("Leitura indisponível");
    if (!data.length) return { linhas, completo: true };
    linhas.push(...data);
    ultimo = data.at(-1).id;
  }
  return { linhas, completo: false };
}

function pendenciaVista(p) {
  return {
    id: p.id, titulo: p.titulo, estado: p.status ?? "por confirmar", aberta: !FECHADAS.has(p.status),
    tipo: p.tipo ?? null, prioridade: p.prioridade ?? null, prazo: p.prazo ?? null,
    responsavel: p.requer_intervencao_humana || p.tipo === "autorizacao" ? "decisão humana" : "IA",
    bloqueada: Boolean(p.bloqueado_por) || p.tipo === "bloqueio_externo",
    bloqueio: p.bloqueado_por || null, atualizadaEm: p.updated_at ?? null,
  };
}
const ordem = (a, b) => Number(b.aberta) - Number(a.aberta)
  || (a.aberta ? Number(a.bloqueada) - Number(b.bloqueada) || (peso[a.prioridade] ?? 3) - (peso[b.prioridade] ?? 3) : 0)
  || String(b.atualizadaEm ?? "").localeCompare(String(a.atualizadaEm ?? ""))
  || String(a.id).localeCompare(String(b.id));

export function montarInventario(projects, pendencias, completo = { projects: true, pendencias_negocio: true }) {
  const visiveis = projects.filter(p => !excluido(p.id));
  const porProjeto = new Map(visiveis.map(p => [String(p.id), []]));
  const semProjeto = [];
  for (const p of pendencias) {
    if (excluido(p.area_slug)) continue;
    const area = p.area_slug ?? null;
    // Um projeto com o mesmo ID da área ganha sempre à correspondência.
    const id = porProjeto.has(area) ? area : Object.hasOwn(CORRESPONDENCIAS, area) ? CORRESPONDENCIAS[area].projeto : null;
    const lista = porProjeto.get(id);
    // O detalhe só acompanha as pendências com projeto; nas restantes, a área basta para as encontrar.
    if (lista) lista.push({ area, ...pendenciaVista(p), detalhe: p.detalhe || null });
    else semProjeto.push({ area, ...pendenciaVista(p) });
  }
  const itens = visiveis.map(p => {
    const lista = porProjeto.get(String(p.id)).sort(ordem);
    const abertas = lista.filter(x => x.aberta);
    const porEstado = {};
    for (const x of lista) porEstado[x.estado] = (porEstado[x.estado] ?? 0) + 1;
    return {
      id: String(p.id), nome: p.name || String(p.id), tipo: tipoDe.get(String(p.id)) ?? (isApp(p.id) ? "produto" : "por_classificar"),
      // "aberto" no catálogo só diz que a área existe; não prova que está em produção.
      estadoCatalogo: p.status ?? null, estadoComprovado: "por confirmar",
      // Uma nota informativa não é uma ação.
      proximaAcao: abertas.find(x => x.tipo !== "info") ?? null,
      abertas: abertas.length, bloqueadas: abertas.filter(x => x.bloqueada).length,
      decisoesHumanas: abertas.filter(x => x.responsavel === "decisão humana").length,
      porEstado, pendencias: lista,
    };
  }).sort((a, b) => a.nome.localeCompare(b.nome, "pt") || a.id.localeCompare(b.id));
  return {
    versao: 2, fonte: ["projects", "pendencias_negocio"], tipos: TIPOS,
    // false = a leitura parou no limite: listas e contagens estão incompletas.
    completo: Object.values(completo).every(Boolean), completoPorFonte: completo,
    itens, semProjeto: semProjeto.sort(ordem),
  };
}
