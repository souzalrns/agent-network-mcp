import { getClient } from "../../../lib/memory.js";
import { checkHeartbeat } from "../../../lib/heartbeat.js";

// A falha deve resultar em HTTP 503 para que o monitor a detete.
export async function GET() {
  const result = await checkHeartbeat(getClient);
  return Response.json(result, {
    status: result.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
