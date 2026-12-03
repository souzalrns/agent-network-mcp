// Uma chave por IA (Claude, GPT, outras) no mesmo servidor MCP.
// - MCP_API_KEY continua a ser a chave do Claude.ai (nada muda para ele).
// - MCP_CLIENT_KEYS = "gpt:<chave>,gemini:<chave>" acrescenta outras IAs.
// Só o NOME do chamador vai para os logs, nunca a chave. Revogar uma IA é
// tirar a sua entrada de MCP_CLIENT_KEYS, sem afetar as outras.

const MIN = 16;
const NOME = /^[a-z0-9_-]{1,32}$/;

export function constantTimeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function chavesConfiguradas(env = process.env) {
  const lista = [];
  if (env.MCP_API_KEY && env.MCP_API_KEY.length >= MIN) {
    lista.push({ caller: "claude", key: env.MCP_API_KEY });
  }
  for (const par of (env.MCP_CLIENT_KEYS || "").split(",")) {
    const i = par.indexOf(":");
    if (i < 1) continue;
    const caller = par.slice(0, i).trim().toLowerCase();
    const key = par.slice(i + 1).trim();
    if (NOME.test(caller) && caller !== "claude" && key.length >= MIN) {
      lista.push({ caller, key });
    }
  }
  return lista;
}

// Devolve o nome do chamador, ou null se a chave não corresponde a nenhuma.
export function identificarChamador(token, env = process.env) {
  let encontrado = null;
  for (const { caller, key } of chavesConfiguradas(env)) {
    if (constantTimeEqual(token, key)) encontrado = caller;
  }
  return encontrado;
}
