import { createHash, randomUUID } from "node:crypto";

export const states = Object.freeze(["draft", "queued", "running", "review", "correction", "validated", "completed", "blocked"]);
const leaseDuration = 5 * 60 * 1000;
const maxAttempts = 3;

const hasText = value => typeof value === "string" && Boolean(value.trim());
const hasEvidence = value => Array.isArray(value) && value.length > 0 && value.every(hasText);

function ownsLease(mission, event, now, role) {
  const lease = mission.lease;
  return lease?.role === role && lease.id === event.lease &&
    lease.provider === event.provider && lease.expiresAt > now;
}

export function transition(mission, event, now = Date.now()) {
  if (!states.includes(mission?.status)) throw new Error("Invalid mission");
  const next = { ...mission };

  switch (event.type) {
    case "queue":
      if (mission.status !== "draft" || !hasText(mission.objective) || !hasEvidence(mission.criteria) || mission.additionalBudget !== 0) {
        throw new Error("Invalid mission contract");
      }
      next.status = "queued";
      break;
    case "claim": {
      if (!hasText(event.provider) || mission.lease || !["queued", "correction", "review"].includes(mission.status)) {
        throw new Error("Invalid claim");
      }
      const review = mission.status === "review";
      if ((review && event.provider === mission.executor) ||
          (!review && mission.status === "correction" && event.provider !== mission.executor)) {
        throw new Error("Provider is not eligible for this stage");
      }
      next.lease = { id: randomUUID(), role: review ? "review" : "execution", provider: event.provider, expiresAt: now + leaseDuration };
      if (!review) {
        next.executor = event.provider;
        next.status = "running";
      }
      break;
    }
    case "submit":
      if (mission.status !== "running" || !ownsLease(mission, event, now, "execution") || !hasText(event.artifact)) {
        throw new Error("Invalid submission");
      }
      next.artifact = event.artifact;
      next.artifactDigest = createHash("sha256").update(event.artifact).digest("hex");
      next.review = null;
      next.status = "review";
      next.lease = null;
      next.expirations = 0;
      break;
    case "review":
      if (mission.status !== "review" || !ownsLease(mission, event, now, "review") ||
          event.provider === mission.executor || !hasEvidence(event.evidence) ||
          typeof event.conformity !== "boolean" || typeof event.quality !== "boolean") {
        throw new Error("Independent evidenced review required");
      }
      next.review = { provider: event.provider, evidence: event.evidence, conformity: event.conformity, quality: event.quality };
      next.reviews = (mission.reviews ?? 0) + 1;
      next.status = event.conformity && event.quality ? "validated" : "correction";
      if (next.status === "correction" && next.reviews >= maxAttempts) {
        next.status = "blocked";
        next.reason = "Limite de revisões atingido";
      }
      next.lease = null;
      next.expirations = 0;
      break;
    case "recover":
      if (!mission.lease || mission.lease.expiresAt > now || !["running", "review"].includes(mission.status)) {
        throw new Error("No expired lease");
      }
      next.expirations = (mission.expirations ?? 0) + 1;
      next.status = mission.status === "review" ? "review" : mission.review ? "correction" : "queued";
      if (next.expirations >= maxAttempts) {
        next.status = "blocked";
        next.reason = "Limite de reservas expiradas atingido";
      }
      next.lease = null;
      break;
    case "complete":
      if (mission.status !== "validated" || !hasText(event.proof) || !mission.review?.conformity || !mission.review?.quality) {
        throw new Error("Completion proof required");
      }
      next.proof = event.proof;
      next.status = "completed";
      break;
    case "block":
      if (["blocked", "completed"].includes(mission.status) || !hasText(event.reason)) throw new Error("Invalid block");
      next.reason = event.reason;
      next.status = "blocked";
      next.lease = null;
      break;
    default:
      throw new Error("Unknown event");
  }

  next.history = [...(mission.history ?? []), {
    type: event.type,
    actor: event.provider ?? (event.type === "recover" ? "system" : "dashboard"),
    status: next.status,
    at: new Date(now).toISOString(),
    ...(["submit", "review"].includes(event.type) ? { artifactDigest: next.artifactDigest } : {}),
    ...(event.type === "review" ? { review: next.review } : {}),
  }];
  return next;
}
