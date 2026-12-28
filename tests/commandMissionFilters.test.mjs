import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { missionFilters, filterMissions } from '../app/command/mission-filters.mjs';
import { previewWorkspace } from '../app/command/preview.mjs';
const statuses = ['draft','queued','running','review','correction','validated','completed','blocked'];
const missions = statuses.map(status => ({ mission: { status } }));
test('os indicadores e as listas usam os mesmos estados', () => {
  assert.deepEqual(filterMissions(missions,'active').map(x=>x.mission.status), ['queued','running','review','correction']);
  for (const [id,status] of [['completed','completed'],['review','review'],['draft','draft']]) assert.deepEqual(filterMissions(missions,id).map(x=>x.mission.status),[status]);
  assert.equal(filterMissions(missions,null),missions);
  assert.equal(filterMissions(undefined,'draft'),undefined);
});
test('a demonstração abre as duas missões existentes e os estados vazios', () => {
  assert.deepEqual(missionFilters.map(f=>filterMissions(previewWorkspace.missions,f.id).length),[0,1,0,1]);
});
test('cartões são botões com destino para lista filtrada e retorno', () => {
  const source = readFileSync(new URL('../app/command/page.js',import.meta.url),'utf8');
  assert.match(source,/className=\{styles.metricButton\}.*onClick=\{\(\) => openMissionFilter\(id\)\}/);
  assert.match(source,/function openMissionFilter\(id\) \{\s*setMissionFilter\(id\);\s*setSection\("Projetos"\);\s*setTab\("Missões"\)/);
  assert.match(source,/filterMissions\(missions, selectedFilter\?\.id\)/);
  assert.match(source,/Voltar à visão geral/);
});
