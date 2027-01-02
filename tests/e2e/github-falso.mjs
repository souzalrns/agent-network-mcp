// Pré-carregado no servidor local (NODE_OPTIONS=--import): responde pelo GitHub com registos fictícios.
// Se existir o ficheiro indicado em GITHUB_FALSO_EM_FALHA, responde 403, como no limite da API pública.
import fs from "node:fs";
const real = globalThis.fetch;
const registo = i => ({ id: i, user: { login: "souzalrns" }, created_at: new Date(Date.UTC(2026, 0, 1, 8) + i * 3600_000).toISOString(),
  body: i === 3 ? "GPT: LRNS-HANDSHAKE-01 confirmado" : `Registo fictício ${i}: ensaio local do quadro de comunicação.` });
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  if (url.hostname !== "api.github.com") return real(input, init);
  if (fs.existsSync(process.env.GITHUB_FALSO_EM_FALHA)) return Response.json({ message: "limite" }, { status: 403 });
  const pagina = Number(url.searchParams.get("page"));
  const dados = Array.from({ length: pagina === 1 ? 100 : 20 }, (_, i) => registo((pagina - 1) * 100 + i + 1));
  return Response.json(dados, { headers: pagina === 1 ? { link: '<https://api.github.com/x?per_page=100&page=2>; rel="next", <https://api.github.com/x?per_page=100&page=2>; rel="last"' } : {} });
};
