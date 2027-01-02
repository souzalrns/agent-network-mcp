import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { PROJETO_TESTE } from "./commandChaves.mjs";
import { isCommandProject } from "./commandProjects.js";

// Capacidades de cada credencial. Obrigatórias e fixadas no servidor: o papel que o
// worker envia no pedido só as pode restringir, nunca ampliar.
const capability = z.enum(["execute", "review"]);
const workerEntry = z.object({
  provider: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
  tokenSha256: z.string().regex(/^[a-f0-9]{64}$/),
  projects: z.array(z.string().min(1).max(200)).min(1),
  roles: z.array(capability).min(1).max(2),
}).strict();
const registrySchema = z.array(workerEntry).min(2).max(20);

export function commandWorkers() {
  try {
    const workers = registrySchema.parse(JSON.parse(process.env.COMMAND_WORKERS ?? "[]"));
    if (new Set(workers.map(worker => worker.provider)).size !== workers.length ||
        new Set(workers.map(worker => worker.tokenSha256)).size !== workers.length) return [];
    return workers;
  } catch {
    return [];
  }
}

// Papéis das chaves criadas no ecrã Chaves. A tabela não os guarda: são atribuídos aqui,
// um a um, e só valem no projeto de teste. Uma IA fora desta lista fica sem nenhum:
// autentica-se (ping), mas não executa, não fiscaliza e não torna o projeto pronto.
const PAPEIS = new Map([["gemini", ["execute"]], ["openai", ["execute", "review"]], ["anthropic", ["execute", "review"]]]);
const linhaChave = workerEntry.omit({ roles: true });

/**
 * Variável COMMAND_WORKERS + chaves criadas no Command (command_chaves). Para a mesma IA vale a
 * do Command, mesmo revogada; um segredo que já passou pela tabela não volta por outro nome.
 * Se a tabela não se ler, falha: nunca se recorre só à variável.
 */
export async function activeWorkers(db) {
  const { data, error } = await db.from("command_chaves").select("provider, token_sha256, projects, revogada_em");
  if (error) throw new Error("Command keys unavailable");
  const stored = data.filter(row => !row.revogada_em).map(row => {
    const linha = linhaChave.parse({ provider: row.provider, tokenSha256: row.token_sha256, projects: row.projects });
    return { ...linha, projects: linha.projects.filter(id => id === PROJETO_TESTE), roles: PAPEIS.get(linha.provider) ?? [] };
  });
  const providers = new Set(data.map(row => row.provider)), hashes = new Set(data.map(row => row.token_sha256));
  return [...commandWorkers().filter(worker => !providers.has(worker.provider) && !hashes.has(worker.tokenSha256)), ...stored];
}

export function eligibleWorkers(workers, project) {
  return isCommandProject(project) ? workers.filter(worker => worker.projects.includes(project)) : [];
}

// Há alguém, que não o próprio executor, para fiscalizar o que ele entregar?
export function hasReviewerFor(workers, project, executor) {
  return eligibleWorkers(workers, project).some(worker => worker.roles.includes("review") && worker.provider !== executor);
}

// Um projeto só funciona com um executor e um fiscalizador de fornecedores diferentes.
export function projectReady(workers, project) {
  return eligibleWorkers(workers, project).some(worker =>
    worker.roles.includes("execute") && hasReviewerFor(workers, project, worker.provider));
}

// Papéis que o pedido pode usar; null quando a credencial não tem a capacidade.
export function rolesForEvent(worker, event) {
  const required = event.type === "submit" ? "execute" : event.type === "review" ? "review" : event.role;
  if (!required) return worker.roles.length ? worker.roles : null;
  return worker.roles.includes(required) ? [required] : null;
}

export function authenticateWorker(workers, header) {
  const match = header?.match(/^Bearer (\S{32,512})$/i);
  if (!match) return null;
  const digest = createHash("sha256").update(match[1]).digest();
  return workers.find(worker => timingSafeEqual(digest, Buffer.from(worker.tokenSha256, "hex"))) ?? null;
}
