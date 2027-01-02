// Ensaio local do painel integrado, no browser (não corre no `npm test`). Só dados fictícios; nenhuma IA corre.
// Preparação: ver docs/ops/PAINEL-COMMAND.md. Uso: node tests/e2e/painel-integracao.local.mjs <pasta das capturas>
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import fs from "node:fs";
import { gerarHashPassword } from "../../app/api/dashboard/_lib/session.js";
const { chromium } = createRequire(import.meta.url)("playwright");

const B = "http://localhost:3200", SENHA = "senha-ficticia-0001", PASTA = process.argv[2] ?? "/tmp/capturas";
const FALHA_GITHUB = process.env.GITHUB_FALSO_EM_FALHA ?? "/tmp/pg/github-em-falha";
fs.mkdirSync(PASTA, { recursive: true });
const sql = q => execFileSync("psql", ["-h", "/tmp", "-p", "5544", "-U", "postgres", "-qAt", "-c", q], { encoding: "utf8" }).trim();
let falhas = 0;
const ck = (nome, valor, esperado = true) => { const ok = JSON.stringify(valor) === JSON.stringify(esperado); if (!ok) falhas++; console.log(ok ? "OK    " : "FALHOU", nome, ok ? "" : JSON.stringify(valor)); };
const worker = async (letra, corpo) => { const r = await fetch(`${B}/api/command/worker`, { method: "POST", headers: { Authorization: `Bearer ${letra.repeat(40)}` }, body: JSON.stringify({ project: "teste-a", ...corpo }) }); return { s: r.status, ...(await r.json()) }; };
const inserir = (objetivo, extra = "") => sql(`insert into command_missions (project_id, mission) values ('teste-a', '${JSON.stringify({ status: "draft", objective: objetivo, criteria: ["Indicar a fonte"], additionalBudget: 0 })}'::jsonb ${extra}) returning id`);
const estado = id => sql(`select mission->>'status' from command_missions where id='${id}'`);

const browser = await chromium.launch();
for (const [nome, viewport] of [["telemovel", { width: 390, height: 844 }], ["computador", { width: 1280, height: 800 }]]) {
  console.log(`\n== ${nome} ${viewport.width}px`);
  sql("truncate command_missions, command_messages, project_state, dashboard_sessoes, dashboard_tentativas, command_bilhetes, command_chaves, command_aprovacoes");
  sql(`insert into dashboard_auth values (1, '${gerarHashPassword(SENHA)}') on conflict (id) do update set password_hash = excluded.password_hash`);
  sql(`insert into command_aprovacoes (id, project_id, grupo, titulo, onde, texto, falta, por_conferir) values ('peca-a','viannalegal','Campanha fictícia','Peça fictícia A','Rede fictícia','Texto fictício da peça A','{"Aprovação de outra pessoa"}',null),('peca-b','viannalegal','Campanha fictícia','Peça fictícia B','Rede fictícia','Texto fictício da peça B','{}','Falta a fonte')`);
  const link = nome => [{ nome, url: `https://exemplo.invalid/${encodeURIComponent(nome)}` }];
  sql(`insert into project_state (project, key, value) values ('lrnsdigital', 'command_links', '${JSON.stringify({ viannalegal: link("Site fictício"), "o-bode": [...link("Jornal fictício"), { nome: "Redação fictícia", url: "https://exemplo.invalid/redacao/entrar" }], "fora-do-catalogo": link("PRIVADO-NAO-MOSTRAR"), "app-ficticia": link("App fictícia"), "vianna-gestao": link("PRIVADO-NAO-MOSTRAR") })}')`);
  fs.rmSync(FALHA_GITHUB, { force: true });
  const p = await (await browser.newContext({ viewport, deviceScaleFactor: 2 })).newPage();
  const erros = [];
  p.on("pageerror", e => erros.push(String(e)));
  let vistos = "";
  const foto = async f => {
    vistos += await p.content();
    ck(`${f}: sem transbordo horizontal`, await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await p.screenshot({ path: `${PASTA}/${nome}-${f}.png`, fullPage: true });
  };
  const menu = t => p.getByRole("navigation", { name: "Menu principal" }).getByRole("button", { name: t, exact: true }).click();
  const ver = async (t, n) => { try { await p.getByText(t).first().waitFor({ timeout: 6000 }); ck(n ?? `mostra «${t}»`, true); } catch { ck(n ?? `mostra «${t}»`, false); } };
  const botao = t => p.getByRole("button", { name: t, exact: true });

  await p.goto(`${B}/command`);
  await p.getByText("Consultar demonstração sem login").click();
  await ver("A demonstração não consulta dados privados");
  await foto("0-demonstracao");
  await menu("Acessos");
  await ver("Acessos protegidos", "Acessos sem sessão: protegido");
  ck("Acessos sem sessão: nenhum endereço", await p.locator("a[href*='exemplo.invalid']").count(), 0);
  await botao("Entrar").first().click();
  await p.fill("#command-password", SENHA);
  await p.click("button[type=submit]");
  // Menu enxuto e Hoje com o que é real
  await ver("1 peça para aprovar", "Hoje conta a peça pronta e ignora a que está em conferência");
  ck("menu: só áreas que funcionam", await p.getByRole("navigation", { name: "Menu principal" }).getByRole("button").allTextContents(), ["Hoje", "Aprovações", "Acessos", "Projetos", "Portfólio", "Comunicação", "Chaves"]);
  const urgente = p.locator("article", { hasText: "Mais urgente em cada projeto" });
  ck("Hoje: uma tarefa alta por projeto", [await urgente.getByText("Tarefa fictícia: rever o texto do ensaio").count(), await urgente.getByText("Tarefa fictícia do site").count(), await urgente.getByText("escolher o tema").count()], [1, 1, 0]);
  ck("Hoje não decide", await p.getByRole("button", { name: /^(Aprovar|Autorizar)/ }).count(), 0);
  await foto("1-hoje");
  await botao("Ver e decidir").click();
  await ver("Texto fictício da peça A");
  await ver("Nada à tua espera.", "sem missões para decidir");
  ck("só a peça pronta tem botão", await botao("Aprovar").count(), 1);
  await foto("2-aprovacoes");
  await botao("Aprovar").click();
  await ver("decisão guardada. Nada foi publicado.");
  ck("peça aprovada na base", sql("select decisao from command_aprovacoes where id='peca-a'"), "aprovada");
  await menu("Hoje");
  await ver("Nada à tua espera.", "Hoje vazio não finge trabalho");
  await menu("Chaves");
  await ver("Parada em todos os projetos", "execução desligada por omissão");
  await p.locator("article", { has: p.getByRole("heading", { name: "Gemini", exact: true }) }).getByRole("button", { name: "Gerar chave" }).click();
  await ver("Testada agora: o Command aceita-a.", "chave nova funciona com os papéis fixos");
  await botao("Já guardei").click();
  await foto("3-chaves");

  // Projeto: inventário, tarefas e bloqueios
  await menu("Projetos");
  await p.locator("select").selectOption("teste-a");
  await ver("Tarefa fictícia: rever o texto do ensaio");
  await ver("Bloqueada: Resposta fictícia de terceiros");
  await ver("por confirmar", "estado comprovado por confirmar");
  ck("projeto: só dois separadores", await p.getByRole("navigation", { name: "Áreas do projeto" }).getByRole("button").allTextContents(), ["Visão geral", "Missões"]);
  await foto("4-projeto");

  // O Bode: pendências de uma só fonte e entrada na redação fictícia com bilhete de uso único
  const catalogo = await (await p.request.get(`${B}/api/command`)).text();
  ck("servidor: nenhum endereço de projeto excluído ou fora do catálogo", /PRIVADO|fora-do-catalogo|vianna-gestao/.test(catalogo), false);
  await p.locator("select").selectOption("o-bode");
  await ver("O que falta (1)", "O Bode: a cancelada não conta como aberta");
  ck("O Bode: uma só lista de pendências", await p.getByRole("heading", { name: /^O que falta/ }).count(), 1);
  const listaDoJornal = p.locator("article", { has: p.getByRole("heading", { name: /^O que falta/ }) });
  await listaDoJornal.locator("summary", { hasText: "Tarefa fictícia do jornal" }).click();
  ck("O Bode: o detalhe abre", await listaDoJornal.getByText("Passos fictícios do jornal").isVisible());
  await listaDoJornal.locator("summary", { hasText: "Fechadas (1)" }).click();
  ck("O Bode: a cancelada aparece nas fechadas, com o estado", await listaDoJornal.locator("li", { hasText: "Tarefa fictícia cancelada do jornal" }).getByText("cancelado").isVisible());
  await foto("14-o-bode");
  const abrirRedacao = async b => { const [nova] = await Promise.all([p.context().waitForEvent("page"), b.click()]); await nova.waitForLoadState(); return nova; };
  const radar = await abrirRedacao(botao("Radar de notícias"));
  ck("redação: entra na área pedida", [await radar.locator("h1").textContent(), await radar.locator("p").textContent()], ["Entrada fictícia aceite", "Radar"]);
  await radar.reload();
  ck("redação: o mesmo bilhete não serve duas vezes", await radar.locator("h1").textContent(), "Entrada fictícia recusada");
  await radar.close();
  ck("redação: nenhum bilhete fica por gastar", sql("select count(*) from command_bilhetes"), "0");
  const outroSite = await p.request.post(`${B}/api/command/redacao`, { headers: { "sec-fetch-site": "cross-site" }, maxRedirects: 0 });
  const semSessao = await fetch(`${B}/api/command/redacao`, { method: "POST", headers: { "sec-fetch-site": "same-origin" }, body: new URLSearchParams({ para: "/redacao" }), redirect: "manual" });
  ck("redação: outro site 403; sem sessão volta ao login", [outroSite.status(), semSessao.status, semSessao.headers.get("location")], [403, 303, "/command"]);
  sql("alter table command_bilhetes rename to command_bilhetes_fora");
  const falhou = await abrirRedacao(botao("Painel"));
  ck("redação em falha: diz que não abriu, sem entrar", [await falhou.getByText("Não foi possível abrir a redação").count(), new URL(falhou.url()).origin], [1, B]);
  await falhou.close();
  sql("alter table command_bilhetes_fora rename to command_bilhetes");
  await p.locator("select").selectOption("teste-a");

  // Criar pelo ecrã; autorizar e rejeitar em Aprovações
  await botao("+ Nova missão").click();
  await p.fill("textarea[name=objective]", "Preparar um resumo fictício");
  await p.fill("textarea[name=criteria]", "Indicar a fonte\nIndicar a data");
  await botao("Guardar rascunho").click();
  await ver("Rascunho guardado.");
  const id = sql("select id from command_missions limit 1");
  const recusar = inserir("Missão fictícia a rejeitar");
  await menu("Hoje");
  await ver("2 missões das IAs para decidir");
  await menu("Aprovações");
  await p.locator("summary", { hasText: "Preparar um resumo fictício" }).click();
  await foto("5-missoes-por-decidir");
  await botao("Autorizar e colocar na fila").first().click();
  await ver("Ainda não foi executada", "autorizar não é executar");
  ck("autorizada fica só na fila", estado(id), "queued");
  await p.locator("summary", { hasText: "Missão fictícia a rejeitar" }).click();
  await p.locator("summary", { hasText: "Rejeitar" }).last().click();
  await p.fill("textarea[name=reason]", "Motivo fictício");
  await botao("Confirmar: rejeitar").click();
  await ver("Missão rejeitada e bloqueada.");
  ck("rejeitada fica bloqueada", estado(recusar), "blocked");

  // Conflito real: a missão muda na base depois de o ecrã a ler
  const conflito = inserir("Missão fictícia com conflito");
  await botao("Atualizar decisões").click();
  await p.locator("summary", { hasText: "Missão fictícia com conflito" }).click();
  sql(`update command_missions set revision = revision + 1 where id='${conflito}'`);
  await botao("Autorizar e colocar na fila").first().click();
  await ver("A missão foi alterada.", "409 na missão é mostrado");
  ck("409: a missão não avança", estado(conflito), "draft");

  // Parada: com tudo desligado o worker é recusado; ligar exige confirmação
  ck("worker recusado com a execução parada", (await worker("e", { type: "claim" })).s, 423);
  await menu("Projetos");
  await p.locator("select").selectOption("teste-a");
  await botao("Missões").click();
  await ver("Parada em todos os projetos");
  await botao("Ligar…").first().click();
  ck("sem confirmar, nada liga", sql("select count(*) from project_state where key like 'command_execucao%'"), "0");
  await foto("3-confirmar-ligar");
  await botao("Confirmo: ligar").click();
  await ver("Parada neste projeto", "só o geral ligado: o projeto continua parado");
  ck("worker continua recusado", (await worker("e", { type: "claim" })).s, 423);
  await botao("Ligar…").click();
  await botao("Confirmo: ligar").click();
  await ver("Permitida neste projeto");

  // Entrega e fiscalização por workers simulados
  const { task } = await worker("e", { type: "claim" });
  await worker("e", { type: "submit", missionId: id, lease: task.lease.id, artifact: "Resumo fictício. Fonte: relatório inventado. Data: 2026." });
  ck("autorrevisão recusada", (await worker("e", { type: "review", missionId: id, lease: task.lease.id, conformity: true, quality: true, evidence: ["x"] })).s, 403);
  const fiscal = await worker("f", { type: "claim" });
  await worker("f", { type: "review", missionId: id, lease: fiscal.task.lease.id, conformity: true, quality: true, evidence: ["Fonte e data presentes (exemplo)"] });
  ck("validada por outro fornecedor", estado(id), "validated");
  await menu("Aprovações");
  await p.locator("summary", { hasText: "Preparar um resumo fictício" }).click();
  await ver("Fiscalizador · fiscal-ficticio");
  await foto("4-entrega-fiscalizada");
  await botao("Abrir missão no projeto").first().click();
  await ver("Executor · executor-ficticio", "abre a missão certa no projeto");
  ck("no projeto não se decide: encaminha", [await botao("Aprovar e registar entrega").count(), await botao("Decidir em Aprovações").count()], [0, 1]);
  await botao("Decidir em Aprovações").click();
  await p.locator("summary", { hasText: "Preparar um resumo fictício" }).click();
  await p.locator("details[open] textarea[name=proof]").fill("https://exemplo.invalid/prova");
  await botao("Aprovar e registar entrega").click();
  await ver("Entrega registada.");
  ck("entregue", estado(id), "completed");
  await menu("Projetos");
  await botao("Missões").click();
  await p.locator("summary", { hasText: "Preparar um resumo fictício" }).click();
  await p.locator("details[open] summary", { hasText: "Histórico" }).click();
  await ver("painel · Entregue", "histórico atualizado");
  await foto("6-historico");

  // Parar projeto e geral
  await botao("Parar projeto").click();
  await ver("Parada confirmada neste projeto");
  await ver("não é interrompido", "avisa que o processo em curso não é morto");
  ck("worker recusado depois da parada", (await worker("e", { type: "claim" })).s, 423);
  await foto("7-parada");
  for (const status of [409, 503, 403]) {
    await p.route("**/api/command/pausa", r => r.request().method() === "POST" ? r.fulfill({ status, json: { error: `Falha simulada ${status}` } }) : r.continue());
    await botao("Parar tudo").click();
    await ver(`Parada não confirmada. Falha simulada ${status}`);
    ck(`${status}: não mostra sucesso`, await p.getByText("Parada confirmada").count(), 0);
    if (status === 409) await foto("7-parada-409");
    await p.unroute("**/api/command/pausa");
  }
  await botao("Parar tudo").click();
  await ver("Parada confirmada no geral");
  ck("interruptor geral desligado na base", sql("select value->>'ligada' from project_state where key='command_execucao'"), "false");

  // Decisões antigas, já fora das 50 missões mais recentes: «Abrir missão no projeto» abre a certa
  const antiga = (objetivo, dias, extra) => sql(`insert into command_missions (project_id, mission, created_at) values ('teste-a', '${JSON.stringify({ status: "draft", objective: objetivo, criteria: ["Critério antigo"], additionalBudget: 0, ...extra })}'::jsonb, now() - interval '${dias} days') returning id`);
  const rascunhoAntigo = antiga("Rascunho fictício antigo", 30);
  const validadaAntiga = antiga("Entrega fictícia antiga", 29, { status: "validated", executor: "executor-ficticio", artifact: "Texto antigo entregue", review: { provider: "fiscal-ficticio", conformity: true, quality: true, evidence: ["Prova antiga"] } });
  sql(`insert into command_missions (project_id, mission) select 'teste-a', jsonb_build_object('status','completed','objective','Missão recente '||i,'criteria',jsonb_build_array('C'),'additionalBudget',0) from generate_series(1,50) i`);
  const escolhida = p.getByRole("region", { name: "Missão escolhida" });
  const abrirDeHoje = async titulo => {
    await menu("Aprovações");
    await botao("Atualizar decisões").click();
    const d = p.locator("details", { has: p.locator("summary", { hasText: titulo }) }).first();
    await d.locator("summary").first().click();
    await d.getByRole("button", { name: "Abrir missão no projeto" }).click();
  };
  for (const [titulo, detalhe, acao, foto_] of [["Entrega fictícia antiga", "Texto antigo entregue", "Decidir em Aprovações", "11-entrega-antiga"], ["Rascunho fictício antigo", "Critério antigo", "Decidir em Aprovações", "12-rascunho-antigo"]]) {
    await abrirDeHoje(titulo);
    await escolhida.getByText(detalhe).waitFor({ timeout: 6000 }).catch(() => {});
    ck(`${titulo}: detalhe aberto e certo`, await escolhida.getByText(detalhe).isVisible());
    ck(`${titulo}: ação disponível`, await escolhida.getByRole("button", { name: acao }).isVisible());
    ck(`${titulo}: aparece uma só vez`, await p.locator("summary", { hasText: titulo }).count(), 1);
    ck(`${titulo}: lista continua marcada como parcial`, await p.getByText("Lista parcial:").count(), 1);
    await foto(foto_);
  }
  await escolhida.getByRole("button", { name: "Decidir em Aprovações" }).click();
  const oAntigo = p.locator("details", { has: p.locator("summary", { hasText: "Rascunho fictício antigo" }) }).first();
  await oAntigo.locator("summary").first().click();
  await oAntigo.getByRole("button", { name: "Autorizar e colocar na fila" }).click();
  await ver("Missão autorizada e colocada na fila.");
  ck("antiga autorizada na base", estado(rascunhoAntigo), "queued");
  // O estado muda depois de Aprovações carregar: o projeto mostra a realidade
  await menu("Aprovações");
  await botao("Atualizar decisões").click();
  const d = p.locator("details", { has: p.locator("summary", { hasText: "Entrega fictícia antiga" }) }).first();
  await d.locator("summary").first().click();
  sql(`update command_missions set revision = revision + 1, mission = mission || '{"status":"blocked","reason":"Mudou entretanto"}' where id='${validadaAntiga}'`);
  await d.getByRole("button", { name: "Abrir missão no projeto" }).click();
  await escolhida.getByText("Mudou entretanto").waitFor({ timeout: 6000 }).catch(() => {});
  ck("estado alterado entretanto: mostra o real, sem ações antigas", [await escolhida.locator("summary", { hasText: "Bloqueada" }).count(), await escolhida.getByRole("button", { name: "Aprovar e registar entrega" }).count()], [1, 0]);
  const apagada = antiga("Rascunho fictício apagado", 28);
  await menu("Aprovações");
  await botao("Atualizar decisões").click();
  const a = p.locator("details", { has: p.locator("summary", { hasText: "Rascunho fictício apagado" }) }).first();
  await a.locator("summary").first().click();
  sql(`delete from command_missions where id='${apagada}'`);
  await a.getByRole("button", { name: "Abrir missão no projeto" }).click();
  await ver("Missão inexistente neste projeto.", "missão apagada: diz que não existe");
  const pedirMissao = async (projeto, id) => (await p.request.get(`${B}/api/command?project=${projeto}&mission=${id}`)).status();
  ck("missão: outro projeto 404, inexistente 404, inválida 400, excluído 403", [await pedirMissao("teste-b", validadaAntiga), await pedirMissao("teste-a", apagada), await pedirMissao("teste-a", "x"), await pedirMissao("vianna-gestao", validadaAntiga)], [404, 404, 400, 403]);
  ck("a execução continuou parada", sql("select count(*) from project_state where key='command_execucao' and value->>'ligada'='true'"), "0");

  // Interruptor ilegível: nunca se afirma que está parada
  await menu("Chaves");
  sql("alter table project_state rename to project_state_fora");
  await botao("Atualizar estado").click();
  await ver("Estado por confirmar", "interruptor ilegível: por confirmar");
  ck("não afirma parada sem a ter lido", await p.getByText("Parada em todos os projetos").count(), 0);
  sql("alter table project_state_fora rename to project_state");
  await menu("Projetos");

  // Projeto sem nada
  await p.locator("select").selectOption("teste-b");
  await botao("Missões").click();
  await ver("Sem registos nesta vista.", "projeto vazio");

  // Acessos: um botão por endereço registado, agrupados como em Projetos
  await menu("Acessos");
  await ver("Cada botão abre num separador novo.", "ecrã Acessos aberto");
  ck("Acessos: só os endereços dos projetos visíveis", (await p.locator("main a[href*='exemplo.invalid']").allTextContents()).sort(), ["App fictícia", "Jornal fictício", "Site fictício"]);
  ck("Acessos: a aplicação está em Aplicações independentes", await p.getByRole("region", { name: "Aplicações independentes" }).getByRole("link", { name: "App fictícia" }).count(), 1);
  ck("Acessos: a redação abre com bilhete, não com ligação simples", [await botao("Redação fictícia").count(), await p.locator("a[href$='/redacao/entrar']").count()], [1, 0]);
  await foto("13-acessos");
  const daLista = await abrirRedacao(botao("Redação fictícia"));
  ck("Acessos: a redação entra direto", await daLista.locator("h1").textContent(), "Entrada fictícia aceite");
  await daLista.close();

  // Portfólio
  await menu("Portfólio");
  await ver("Tarefa fictícia do site");
  await ver("Pendências sem projeto associado (1)");
  // Cada registo do catálogo tem um só cartão, no grupo certo
  for (const [titulo, grupo] of [["Aplicação fictícia", "Aplicações independentes"], ["O Bode", "Negócios e canais próprios"]]) {
    ck(`${titulo}: um só cartão`, await p.getByRole("heading", { name: titulo, exact: true }).count(), 1);
    ck(`${titulo}: em ${grupo}`, await p.getByRole("region", { name: grupo }).getByRole("heading", { name: titulo, exact: true }).count(), 1);
  }
  ck("a aplicação mostra a tarefa do inventário", await p.getByRole("region", { name: "Aplicações independentes" }).getByText("Tarefa fictícia da aplicação").count(), 1);
  await foto("8-portfolio");
  await p.route("**/api/command/inventory", async r => { const x = await r.fetch(); const j = await x.json(); await r.fulfill({ json: { ...j, completo: false, completoPorFonte: { projects: true, pendencias_negocio: false } } }); });
  await botao("Atualizar inventário").click();
  await ver("Dados parciais.");
  await p.unroute("**/api/command/inventory");
  sql("alter table pendencias_negocio rename to pendencias_fora");
  await botao("Atualizar inventário").click();
  await ver("Tarefas e bloqueios indisponíveis.", "fonte em falha real: diz indisponível");
  ck("sem contagens inventadas", await p.getByText(/\d+ abertas/).count(), 0);
  sql("alter table pendencias_fora rename to pendencias_negocio");

  // Comunicação
  await menu("Comunicação");
  await ver("Confirmação de teste registada");
  ck("o registo mais recente vem primeiro", (await p.locator("article", { hasText: "Últimos registos" }).locator("li").first().textContent()).includes("Registo fictício 120"));
  await foto("10-comunicacao");
  fs.writeFileSync(FALHA_GITHUB, "");
  await botao("Atualizar comunicações").click();
  await ver("Não foi possível consultar a fila no GitHub");
  ck("GitHub em falha: nenhum registo mostrado", await p.getByText("Registo fictício").count(), 0);
  fs.rmSync(FALHA_GITHUB);

  // Sessão terminada a meio
  await menu("Aprovações");
  await botao("Atualizar decisões").waitFor();
  sql("truncate dashboard_sessoes");
  await botao("Atualizar decisões").click();
  await ver("A sessão terminou. Volta a entrar.");
  await botao("Entrar de novo").first().click();
  await p.locator("#command-password").waitFor();
  ck("volta ao login", true);
  ck("nada da área privada chegou ao ecrã", vistos.includes("PRIVADO-NAO-MOSTRAR"), false);
  ck("sem erros de JavaScript", erros, []);
}
await browser.close();
console.log(falhas ? `\n${falhas} verificações falharam` : "\nTudo passou");
process.exit(falhas ? 1 : 0);
