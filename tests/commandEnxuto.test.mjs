// O Command só mostra o que funciona, e cada decisão tem um único lugar.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { urgentes } from "../app/command/urgente.mjs";
const ler = f => readFileSync(new URL("../app/command/" + f, import.meta.url), "utf8");

test("o menu não tem áreas vazias nem repetidas", () => {
  const page = ler("page.js");
  assert.deepEqual(JSON.parse(page.match(/const sections = (\[.*\]);/)[1]), ["Hoje", "Aprovações", "Acessos", "Projetos", "Portfólio", "Comunicação", "Chaves"]);
  assert.deepEqual(JSON.parse(page.match(/const tabs = (\[.*\]);/)[1]), ["Visão geral", "Missões"]);
  assert.doesNotMatch(page, /não implementada/);
});
test("só se decide em Aprovações: no projeto a missão encaminha para lá", () => {
  const page = ler("page.js");
  assert.match(page, /section === "Aprovações" \? <div[^>]*><Aprovacoes [^\n]*<DecisionsToday /);
  assert.equal(page.match(/<DecisionsToday/g).length, 1);
  assert.match(page, /<MissionActions [^\n]*onDecidir=/);
  assert.doesNotMatch(ler("hoje.js"), /method: "POST"|<MissionActions/);
});
test("urgente: uma tarefa de prioridade alta por projeto, as bloqueadas no fim", () => {
  const p = (titulo, extra) => ({ titulo, aberta: true, prioridade: "alta", tipo: "acao", bloqueada: false, ...extra });
  const r = urgentes([
    { id: "a", nome: "A", pendencias: [p("presa", { bloqueada: true })] },
    { id: "b", nome: "B", pendencias: [p("nota", { tipo: "info" }), p("primeira"), p("segunda"), p("fechada", { aberta: false }), p("média", { prioridade: "media" })] },
    { id: "c", nome: "C", pendencias: [] },
  ]);
  assert.deepEqual(r.map(x => [x.id, x.tarefa.titulo, x.altas]), [["b", "primeira", 2], ["a", "presa", 1]]);
  assert.deepEqual(urgentes(), []);
});
