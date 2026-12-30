import { isCommandProject } from "./commandProjects.js";

export const DECISION_LIMIT = 100;
export function decisionList(rows, projects, canExecute) {
  const names = new Map(projects.filter(p => isCommandProject(p.id)).map(p => [String(p.id), p.name || p.id]));
  const valid = rows.filter(r => names.has(String(r.project_id)) && r.mission?.status === "draft");
  return {
    decisions: valid.slice(0, DECISION_LIMIT).map(r => ({
      id: r.id, project: r.project_id, projectName: names.get(String(r.project_id)),
      revision: r.revision, objective: r.mission.objective,
      criteria: Array.isArray(r.mission.criteria) ? r.mission.criteria : [],
      additionalBudget: r.mission.additionalBudget ?? null,
      createdAt: r.created_at, executionAvailable: canExecute(r.project_id),
    })),
    partial: rows.length > DECISION_LIMIT,
  };
}
