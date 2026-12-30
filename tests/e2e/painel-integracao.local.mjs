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
  sql("truncate command_missions, command_messages, project_state, dashboard_sessoes, dashboard_tentativas");
  sql(`insert into dashboard_auth values (1, '${gerarHashPassword(SENHA)}') on conflict (id) do update set password_hash = excluded.password_hash`);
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
  await ver("A demonstração não consulta decisões privadas");
  await foto("0-demonstracao");
  await botao("Entrar").click();
  await p.fill("#command-password", SENHA);
  await p.click("button[type=submit]");
  await ver("Nada à tua espera.", "Hoje vazio não finge trabalho");
  await ver("Parada em todos os projetos", "execução desligada por omissão");

  // Projeto: inventário, tarefas e bloqueios
  await menu("Projetos");
  await p.locator("select").selectOption("teste-a");
  await ver("Tarefa fictícia: rever o texto do ensaio");
  await ver("Bloqueada: Resposta fictícia de terceiros");
  await ver("por confirmar", "estado comprovado por confirmar");
  await foto("1-projeto");

  // Criar pelo ecrã; autorizar e rejeitar em Hoje
  await botao("+ Nova missão").click();
  await p.fill("textarea[name=objective]", "Preparar um resumo fictício");
  await p.fill("textarea[name=criteria]", "Indicar a fonte\nIndicar a data");
  await botao("Guardar rascunho").click();
  await ver("Rascunho guardado.");
  const id = sql("select id from command_missions limit 1");
  const recusar = inserir("Missão fictícia a rejeitar");
  await menu("Hoje");
  await ver("2");
  await p.locator("summary", { hasText: "Preparar um resumo fictício" }).click();
  await foto("2-hoje-decisoes");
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
  await botao("Execução (IA)").click();
  await ver("Parada em todos os projetos");
  await botao("Ligar…").first().click();
  ck("sem confirmar, nada liga", sql("select count(*) from project_state"), "0");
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
  await menu("Hoje");
  await p.locator("summary", { hasText: "Preparar um resumo fictício" }).click();
  await ver("Fiscalizador · fiscal-ficticio");
  await foto("4-entrega-fiscalizada");
  await botao("Abrir missão no projeto").first().click();
  await ver("Executor · executor-ficticio", "abre a missão certa no projeto");
  await p.locator("details[open] textarea[name=proof]").fill("https://exemplo.invalid/prova");
  await botao("Aprovar e registar entrega").click();
  await ver("Entrega registada.");
  ck("entregue", estado(id), "completed");
  await botao("Histórico").click();
  await p.locator("summary", { hasText: "Preparar um resumo fictício" }).click();
  await ver("painel · Entregue", "histórico atualizado");
  await foto("5-historico");

  // Parar projeto e geral
  await menu("Missões");
  await botao("Parar projeto").click();
  await ver("Parada confirmada neste projeto");
  await ver("não é interrompido", "avisa que o processo em curso não é morto");
  ck("worker recusado depois da parada", (await worker("e", { type: "claim" })).s, 423);
  await foto("6-parada");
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

  // Projeto sem nada
  await p.locator("select").selectOption("teste-b");
  await ver("Sem registos nesta vista.", "projeto vazio");

  // Portfólio e Negócios
  await menu("Portfólio");
  await ver("Tarefa fictícia do site");
  await ver("Pendências sem projeto associado (1)");
  await foto("8-portfolio");
  await menu("Negócios");
  await ver("só com os negócios");
  ck("Negócios não repete as áreas de agentes", await p.getByText("Outros registos: área de agentes").count(), 0);
  await foto("9-negocios");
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
  await menu("Hoje");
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
