import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { IAS } from "./commandChaves.mjs";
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

/** Variável COMMAND_WORKERS + chaves criadas no Command (command_chaves). Para a mesma IA, vale a do Command. */
export async function activeWorkers(db) {
  const { data, error } = await db.from("command_chaves").select("provider, token_sha256, projects, revogada_em");
  if (error) throw new Error("Command keys unavailable");
  const stored = data.filter(row => !row.revogada_em).map(row => workerEntry.parse({ provider: row.provider, tokenSha256: row.token_sha256, projects: row.projects,
    roles: IAS.find(ia => ia.id === row.provider)?.roles }));
  const replaced = new Set(data.map(row => row.provider));
  return [...commandWorkers().filter(worker => !replaced.has(worker.provider)), ...stored];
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
  if (!required) return worker.roles;
  return worker.roles.includes(required) ? [required] : null;
}

export function authenticateWorker(workers, header) {
  const match = header?.match(/^Bearer (\S{32,512})$/i);
  if (!match) return null;
  const digest = createHash("sha256").update(match[1]).digest();
  return workers.find(worker => timingSafeEqual(digest, Buffer.from(worker.tokenSha256, "hex"))) ?? null;
}
