// A health check only succeeds when the database confirms a real read.
export async function checkHeartbeat(getClient) {
  try {
    const db = getClient();
    if (!db) return { ok: false };
    const { error } = await db.from('agent_log').select('id').limit(1);
    if (error) return { ok: false };
    return { ok: true, timestamp: new Date().toISOString() };
  } catch {
    return { ok: false };
  }
}
