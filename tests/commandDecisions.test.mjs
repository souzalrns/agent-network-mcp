import test from "node:test";
import assert from "node:assert/strict";
import { decisionList, DECISION_LIMIT } from "../lib/commandDecisions.mjs";
const project = { id: "real", name: "Projeto" };
const row = (id, project_id = "real", status = "draft") => ({ id, project_id, revision: 1, mission: { status, objective: "Objetivo", criteria: ["Prova"], additionalBudget: 0, lease: { id: "private" } } });
test("decisions: only registered, scoped draft missions; no private lease", () => {
  const d = decisionList([row("a"), row("b", "vianna-gestao"), row("c", "unknown"), row("d","real","completed")], [project, {id:"vianna-gestao"}], () => false);
  assert.deepEqual(d.decisions.map(x => x.id), ["a"]);
  assert.equal(d.decisions[0].executionAvailable, false);
  assert.equal(d.decisions[0].additionalBudget, 0);
  assert.equal(d.decisions[0].revision, 1);
  assert.equal("lease" in d.decisions[0], false);
  assert.equal(d.partial, false);
});
test("decisions: limits and visibly partial result", () => {
  const d = decisionList(Array.from({length: DECISION_LIMIT + 1}, (_,i) => row(String(i))), [project], () => true);
  assert.equal(d.decisions.length, DECISION_LIMIT);
  assert.equal(d.partial, true);
  assert.equal(d.decisions[0].executionAvailable, true);
});
