import { z } from "zod";

const project = z.string().trim().min(1).max(200);
const result = {
  project,
  missionId: z.string().uuid(),
  lease: z.string().uuid(),
};
export const workerSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("claim"), project, role: z.enum(["review", "execute"]).optional() }).strict(),
  z.object({ type: z.literal("submit"), ...result, artifact: z.string().trim().min(1).max(20000) }).strict(),
  z.object({
    type: z.literal("review"), ...result,
    conformity: z.boolean(),
    quality: z.boolean(),
    evidence: z.array(z.string().trim().min(1).max(1000)).min(1).max(20),
  }).strict(),
]);
