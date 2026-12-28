import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkHeartbeat } from '../lib/heartbeat.js';
import { readFileSync } from 'node:fs';
const db = result => ({ from: () => ({ select: () => ({ limit: async () => result }) }) });
test('heartbeat only reports success after real database read', async () => {
  const result = await checkHeartbeat(() => db({ data: [], error: null }));
  assert.equal(result.ok, true);
  assert.ok(Number.isFinite(Date.parse(result.timestamp)));
});
test('heartbeat fails closed for database errors, absent config and exceptions', async () => {
  for (const getClient of [() => db({ error: { message: 'private data' } }), () => null, () => { throw new Error('private data'); }]) {
    assert.deepEqual(await checkHeartbeat(getClient), { ok: false });
  }
});
test('heartbeat sends HTTP 503 and disables caching on failure', () => {
  const route=readFileSync(new URL('../app/api/heartbeat/route.js',import.meta.url),'utf8');
  assert.match(route,/status: result\.ok \? 200 : 503/);
  assert.match(route,/"Cache-Control": "no-store"/);
});
