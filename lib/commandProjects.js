export function isCommandProject(projectId) {
  return typeof projectId === "string" && projectId.trim().toLowerCase() !== "vianna-gestao";
}
