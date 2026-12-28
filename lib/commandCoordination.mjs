const OWNER = "souzalrns";
const REPO = "agent-network-mcp";
export const QUEUE_URL = `https://github.com/${OWNER}/${REPO}/issues/52`;
export const QUEUE_API = `https://api.github.com/repos/${OWNER}/${REPO}/issues/52/comments?per_page=100`;
export const SCHEDULES = [
  { id: "radar", agent: "GPT", name: "Radar de oportunidades", schedule: "Diário · 08h30", status: "Registado no ChatGPT" },
  { id: "coord", agent: "GPT", name: "Coordenação de projetos", schedule: "Diário · 15h35", status: "Registado no ChatGPT" },
  { id: "claude", agent: "Claude", name: "Executor da fila", schedule: "Diário · 07h30 · 10h00 · 12h30 · 15h00 · 17h30 · 20h00", status: "Configuração relatada pelo Claude; execução a verificar" },
];
export const SCHEDULE_SNAPSHOT = "2026-12-28";
export function coordinationFromComments(comments, partial = false) {
  if (!Array.isArray(comments)) throw new Error("Resposta inválida");
  const valid = comments.filter(c => typeof c?.body === "string" && Number.isSafeInteger(c.id) && c.id > 0
    && typeof c?.user?.login === "string" && Number.isFinite(Date.parse(c.created_at)));
  const ordered = valid.sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
  // Um texto de instruções que menciona o identificador não prova conclusão.
  const confirmed = ordered.find(c => c.user.login === OWNER && c.body.split(/\r?\n/,1)[0].trim() === "GPT: LRNS-HANDSHAKE-01 confirmado");
  return {
    confirmation: confirmed ? { at: confirmed.created_at, url: `${QUEUE_URL}#issuecomment-${confirmed.id}` } : null,
    partial,
    messages: ordered.slice(0, 15).map(c => ({
      id: c.id, author: c.user.login, at: c.created_at,
      excerpt: c.body.slice(0, 1800), truncated: c.body.length > 1800,
      url: `${QUEUE_URL}#issuecomment-${c.id}`,
    })),
  };
}
