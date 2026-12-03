import { test } from "node:test";
import assert from "node:assert/strict";
import { isCommandProject } from "../lib/commandProjects.js";
import { eligibleWorkers } from "../lib/commandWorkers.js";

test("o Vianna Gestão fica excluído mesmo quando consta da lista de workers", () => {
  for (const project of ["vianna-gestao", " VIANNA-GESTAO "]) {
    const workers = ["executor", "fiscalizador"].map(provider => ({
      provider, projects: [project, "outro-projeto"],
    }));
    assert.equal(isCommandProject(project), false);
    assert.deepEqual(eligibleWorkers(workers, project), []);
    assert.deepEqual(eligibleWorkers(workers, "outro-projeto"), workers);
  }
});
