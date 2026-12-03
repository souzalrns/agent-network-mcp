import { test } from "node:test";
import assert from "node:assert/strict";
import { transition } from "../lib/commandMission.mjs";

const draft = { status: "draft", objective: "Rever requisitos", criteria: ["Citar fontes"], additionalBudget: 0 };
const claim = (mission, provider, now) => transition(mission, { type: "claim", provider }, now);

test("a entrega depende de revisão independente SIM/SIM e prova", () => {
  const running = claim(transition(draft, { type: "queue" }, 0), "provider-a", 1);
  const review = transition(running, { type: "submit", provider: "provider-a", lease: running.lease.id, artifact: "Relatório" }, 2);
  assert.throws(() => claim(review, "provider-a", 3));
  assert.throws(() => transition(review, { type: "complete", proof: "Relatório" }, 3));
  const inspection = claim(review, "provider-b", 3);
  const event = { type: "review", provider: "provider-b", lease: inspection.lease.id, evidence: ["Fonte 1"], conformity: true, quality: true };
  assert.throws(() => transition(inspection, { ...event, evidence: [" "] }, 4));
  const validated = transition(inspection, event, 4);
  assert.equal(validated.status, "validated");
  assert.match(validated.artifactDigest, /^[a-f0-9]{64}$/);
  assert.equal(validated.history.at(-1).artifactDigest, validated.artifactDigest);
  assert.equal(transition(validated, { type: "complete", proof: "Entrega arquivada" }, 5).status, "completed");
});

test("a recuperação invalida a reserva anterior e limita as novas tentativas", () => {
  let mission = transition(draft, { type: "queue" }, 0);
  let now = 1;
  for (let attempt = 0; attempt < 3; attempt++) {
    const running = claim(mission, "provider-a", now);
    now = running.lease.expiresAt;
    const stale = { type: "submit", provider: "provider-a", lease: running.lease.id, artifact: "Resultado atrasado" };
    assert.throws(() => transition(running, stale, now));
    mission = transition(running, { type: "recover" }, now);
    assert.throws(() => transition(mission, stale, now));
  }
  assert.equal(mission.status, "blocked");
  assert.equal(mission.history.filter(item => item.type === "recover").length, 3);
});
