#!/usr/bin/env node
// Lê a próxima tarefa por fazer de uma issue do GitHub (listas "- [ ]").
// Só leitura. NÃO aciona nenhuma IA: serve para uma sessão nova saber onde retomar.
// Uso: node scripts/fila-trabalho.mjs 45 [dono/repo]     (GITHUB_TOKEN opcional)
import { pathToFileURL } from "node:url";

export function lerFila(markdown) {
  let seccao = null;
  const itens = [];
  for (const linha of String(markdown ?? "").replace(/\r/g, "").split("\n")) {
    const titulo = linha.match(/^#{2,4}\s+(.+)/);
    if (titulo) { seccao = titulo[1].trim(); continue; }
    const item = linha.match(/^\s*[-*]\s+\[([ xX])\]\s+(.+)/);
    if (item) itens.push({ n: itens.length + 1, seccao, prioridade: Number(seccao?.match(/\bP(\d)\b/)?.[1] ?? 9), feito: item[1] !== " ", texto: item[2].trim() });
  }
  const abertas = itens.filter(i => !i.feito).sort((a, b) => a.prioridade - b.prioridade || a.n - b.n);
  return { total: itens.length, feitas: itens.length - abertas.length, proxima: abertas[0] ?? null, abertas };
}

export async function lerIssue(numero, repo = "souzalrns/agent-network-mcp", { fetchImpl = fetch, token } = {}) {
  if (!/^\d+$/.test(String(numero)) || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error("Uso: fila-trabalho.mjs <número> [dono/repo]");
  const r = await fetchImpl(`https://api.github.com/repos/${repo}/issues/${numero}`, {
    headers: { Accept: "application/vnd.github+json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}`);
  const issue = await r.json();
  return { issue: issue.html_url, estado: issue.state, ...lerFila(issue.body) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  lerIssue(process.argv[2], process.argv[3], { token: process.env.GITHUB_TOKEN })
    .then(r => console.log(JSON.stringify(r, null, 2)))
    .catch(e => { console.error(e.message); process.exitCode = 1; });
}
