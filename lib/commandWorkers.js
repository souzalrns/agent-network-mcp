import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { isCommandProject } from "./commandProjects.js";

const registrySchema = z.array(z.object({
  provider: z.string().regex(/^[a-z][a-z0-9-]{0,39}$/),
  tokenSha256: z.string().regex(/^[a-f0-9]{64}$/),
  projects: z.array(z.string().min(1).max(200)).min(1),
}).strict()).min(2).max(20);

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

export function eligibleWorkers(workers, project) {
  return isCommandProject(project) ? workers.filter(worker => worker.projects.includes(project)) : [];
}

export function authenticateWorker(workers, header) {
  const match = header?.match(/^Bearer (\S{32,512})$/i);
  if (!match) return null;
  const digest = createHash("sha256").update(match[1]).digest();
  return workers.find(worker => timingSafeEqual(digest, Buffer.from(worker.tokenSha256, "hex"))) ?? null;
}
