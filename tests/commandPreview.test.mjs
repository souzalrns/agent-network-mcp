import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { previewCatalog, previewProject, previewWorkspace, shouldShowPreview } from '../app/command/preview.mjs';

test('demonstração somente quando não há sessão, sem esconder falhas do servidor', () => {
  assert.equal(shouldShowPreview(401), true);
  for (const status of [200, 403, 404, 500, 503]) assert.equal(shouldShowPreview(status), false);
});
test('demonstração usa projeto fictício e não dispõe de execução', () => {
  assert.deepEqual(previewCatalog.projects, [previewProject]);
  assert.equal(previewProject.id, 'demonstracao');
  assert.equal(previewWorkspace.executionAvailable, false);
});
test('consulta de demonstração bloqueia gravações e API continua autenticada', () => {
  const page = readFileSync(new URL('../app/command/page.js', import.meta.url), 'utf8');
  const api = readFileSync(new URL('../app/api/command/route.js', import.meta.url), 'utf8');
  assert.match(page, /async function write\(input\) \{\s*if \(preview\) return false;/);
  assert.match(page, /if \(preview\) \{ setWorkspace\(previewWorkspace\); return; \}/);
  assert.match(api, /if \(!await sessaoValida\(request.headers.get\("cookie"\)\)\)/);
  assert.equal((api.match(/const db = await database\(request\)/g) || []).length, 2);
});
