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
export const MAX_PAGES = 5;

// O GitHub entrega os comentários do mais antigo para o mais recente: ler só a primeira
// página esconderia os últimos registos. Lê a primeira e as mais recentes; se ficarem
// páginas por ler no meio, a resposta sai marcada como parcial. Sem token usa a API
// pública. Qualquer página em falha anula a leitura: nunca se mostra um histórico a meio.
export async function readQueue(fetchImpl = fetch, token = "") {
  const read = async page => {
    const r = await fetchImpl(`${QUEUE_API}&page=${page}`, { cache: "no-store", signal: AbortSignal.timeout(6000),
      headers: { Accept: "application/vnd.github+json", ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    if (!r.ok) throw new Error("Fila indisponível");
    const data = await r.json();
    if (!Array.isArray(data)) throw new Error("Resposta inválida");
    return { data, link: r.headers.get("link") || "" };
  };
  const first = await read(1);
  const last = Number(first.link.match(/[?&]page=(\d+)[^>]*>;\s*rel="last"/)?.[1] ?? 1);
  const from = Math.max(2, last - MAX_PAGES + 2);
  const rest = await Promise.all(Array.from({ length: Math.max(0, last - from + 1) }, (_, i) => read(from + i)));
  const pages = [first, ...rest];
  // Se a última página lida ainda indica outra (ou o cabeçalho veio incompleto), falta algo.
  const partial = from > 2 || /rel="next"/.test(pages.at(-1).link);
  return coordinationFromComments(pages.flatMap(p => p.data), partial);
}

const SECRET = /\b(?:gh[a-z]_\w{20,}|github_pat_\w{20,}|sk-[\w-]{20,}|sb_secret_[\w-]{10,}|eyJ[\w-]{10,}\.[\w-]+\.[\w-]+)|\bBearer\s+\S{20,}/g;
// Rede de segurança: a fila é pública e não deve ter nada disto, mas o painel não o repete.
function clean(text) {
  return text.split(/\r?\n/)
    .map(line => /vianna[\s_-]*gest[aã]o/i.test(line) ? "[linha omitida: projeto fora do Command]" : line)
    .join("\n").replace(SECRET, "[segredo omitido]");
}

export function coordinationFromComments(comments, partial = false) {
  if (!Array.isArray(comments)) throw new Error("Resposta inválida");
  const valid = comments.filter(c => typeof c?.body === "string" && Number.isSafeInteger(c.id) && c.id > 0
    && typeof c?.user?.login === "string" && Number.isFinite(Date.parse(c.created_at)));
  const ordered = valid.sort((a,b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
  // Um texto de instruções que menciona o identificador não prova conclusão.
  const confirmed = ordered.find(c => c.user.login === OWNER && c.body.split(/\r?\n/,1)[0].trim() === "GPT: LRNS-HANDSHAKE-01 confirmado");
  return {
    confirmation: confirmed ? { at: confirmed.created_at, url: `${QUEUE_URL}#issuecomment-${confirmed.id}` } : null,
    partial, total: ordered.length,
    messages: ordered.slice(0, 15).map(c => {
      const text = clean(c.body);
      return {
        id: c.id, author: c.user.login, at: c.created_at,
        excerpt: text.slice(0, 1800), truncated: text.length > 1800,
        url: `${QUEUE_URL}#issuecomment-${c.id}`,
      };
    }),
  };
}
