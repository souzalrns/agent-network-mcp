export const missionFields = "id, project_id, mission, revision, created_at, updated_at";

export async function saveTransition(db, row, mission) {
  const { data, error } = await db.from("command_missions")
    .update({ mission, revision: row.revision + 1, updated_at: new Date().toISOString() })
    .eq("id", row.id).eq("project_id", row.project_id).eq("revision", row.revision)
    .select(missionFields).maybeSingle();
  if (error) throw new Error("Command storage unavailable");
  return data;
}

export function missionView(row) {
  const { lease, ...mission } = row.mission;
  return { ...row, mission: lease ? { ...mission, lease: { expiresAt: lease.expiresAt } } : mission };
}
