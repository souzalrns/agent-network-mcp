import { isCommandProject } from "./commandProjects.js";

export const DECISION_LIMIT = 100;
export const ARTIFACT_LIMIT = 4000;
// O que espera por uma pessoa: autorizar um rascunho ou registar a entrega de uma missão
// já validada pelo fiscalizador. As outras etapas esperam por uma IA.
export const DECISION_STATES = Object.freeze(["draft", "validated"]);

export function decisionList(rows, projects, canExecute) {
  const names = new Map(projects.filter(p => isCommandProject(p.id)).map(p => [String(p.id), p.name || p.id]));
  const valid = rows.filter(r => names.has(String(r.project_id)) && DECISION_STATES.includes(r.mission?.status));
  return {
    decisions: valid.slice(0, DECISION_LIMIT).map(({ id, project_id, revision, created_at, mission: m }) => ({
      id, project: project_id, projectName: names.get(String(project_id)), revision,
      status: m.status, objective: m.objective,
      criteria: Array.isArray(m.criteria) ? m.criteria : [],
      additionalBudget: m.additionalBudget ?? null,
      executor: m.executor ?? null, review: m.review ?? null, history: m.history ?? [],
      artifact: typeof m.artifact === "string" ? m.artifact.slice(0, ARTIFACT_LIMIT) : null,
      artifactTruncated: typeof m.artifact === "string" && m.artifact.length > ARTIFACT_LIMIT,
      createdAt: created_at, executionAvailable: canExecute(project_id),
    })),
    partial: rows.length > DECISION_LIMIT,
  };
}
