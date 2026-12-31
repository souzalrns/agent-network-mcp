import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { workOrder, portfolioGroups, matchPortfolioProject, pendingUrl } from '../app/command/portfolio.mjs';

test('plano começa por segurança e inventário, sem prometer execução', () => {
  assert.deepEqual(workOrder.map(x=>x.id), ['security','portfolio','mission','vianna','distribution']);
  assert.ok(workOrder.every(x=>x.source.startsWith('https://github.com/souzalrns/')));
  assert.match(pendingUrl,/PENDENCIAS\.md$/);
});
test('referências públicas únicas, separadas por tipo, sem IDs inventados de pendências', () => {
  const items = portfolioGroups.flatMap(x=>x.items);
  assert.equal(new Set(items.map(x=>x.id)).size,items.length);
  assert.deepEqual(portfolioGroups.map(x=>x.id),['business','products','core']);
  assert.ok(items.every(x=>x.source.startsWith('https://github.com/souzalrns/') && x.next));
  assert.equal(matchPortfolioProject(items[0],[{id:'viannalegal',name:'Real'}]).name,'Real');
  assert.equal(matchPortfolioProject(items[0],[{id:'area-juridica'}]),undefined);
});
test('a página inicial exibe o plano, mantém acesso às missões e protege o catálogo real', () => {
  const page=readFileSync(new URL('../app/command/page.js',import.meta.url),'utf8');
  const view=readFileSync(new URL('../app/command/portfolio-view.js',import.meta.url),'utf8');
  assert.match(page,/\[section,setSection\]=useState\("Hoje"\)/);
  assert.match(page,/<Today preview=\{preview\} onPortfolio=/);
  assert.match(view,/const realCatalog = preview \? \[\] : projects/);
  assert.match(view,/projetos privados/);
  assert.match(page,/function openProject\(id\)/);
});

test('login do PWA usa a sessão autenticada existente e demonstração é opcional', () => {
  const page=readFileSync(new URL('../app/command/page.js',import.meta.url),'utf8');
  const login=readFileSync(new URL('../app/command/login-view.js',import.meta.url),'utf8');
  assert.match(page,/setShowLogin\(true\)/);
  assert.match(page,/if \(showLogin\) return <CommandLogin/);
  assert.match(page,/onAuthenticated=\{\(\) => window.location.reload\(\)\}/);
  assert.match(login,/fetch\("\/api\/dashboard\/login"/);
  assert.match(login,/type="password"/);
  assert.match(login,/Consultar demonstração sem login/);
  assert.doesNotMatch(login,/localStorage|sessionStorage/);
});

test('todos os itens do portfólio podem ser abertos em Projetos', async () => {
  const { groupProjects } = await import('../app/command/portfolio.mjs');
  const { PROJETOS_SEM_AGENTE } = await import('../lib/commandProjects.js');
  const items = portfolioGroups.flatMap(x=>x.items);
  assert.ok(items.every(x=>x.operationalId));
  const projects = [...items.map(x=>({id:x.operationalId,name:x.title})),{id:'mesaflow',name:'MesaFlow'}];
  const grupos = groupProjects(projects);
  assert.deepEqual(grupos.flatMap(g=>g.projects.map(p=>p.id)).sort(), projects.map(p=>p.id).sort());
  assert.equal(grupos.at(-1).projects[0].id,'mesaflow');
  assert.ok(PROJETOS_SEM_AGENTE.every(id=>items.some(x=>x.operationalId===id)));
});
test('o painel antigo não conta estes projetos como agentes', () => {
  for (const f of ['route.js','grafo/route.js','agentes/route.js','cockpit/route.js']) {
    const src=readFileSync(new URL('../app/api/dashboard/'+f,import.meta.url),'utf8');
    assert.match(src,/from\("projects"\)[^;,]*(,[^;]*?)?\.not\("id", "in", filtroSemAgente\)/);
  }
});
test('o ecrã Acessos junta os endereços de todos os projetos e não mostra nada sem sessão', () => {
  const page=readFileSync(new URL('../app/command/page.js',import.meta.url),'utf8');
  const view=readFileSync(new URL('../app/command/acessos-view.js',import.meta.url),'utf8');
  assert.match(page,/const sections = \["Hoje","Acessos",/);
  assert.match(page,/section === "Acessos" \? <TodosOsAcessos/);
  assert.match(view,/if \(preview\) return/);
  assert.doesNotMatch(view,/https?:\/\//);
});
