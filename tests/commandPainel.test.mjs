// Lógica do painel que decide o que o Luiz vê quando algo falha. Dados fictícios.
import test from "node:test";
import assert from "node:assert/strict";
import { pedir } from "../app/command/pedido.mjs";
import { descreverExecucao } from "../app/command/execucao.mjs";

const responde = (corpo, status = 200) => ({ fetchImpl: async () => typeof corpo === "string" ? new Response(corpo, { status }) : Response.json(corpo, { status }) });

test("pedido: 401, 403, 409 e 503 nunca passam por sucesso e mostram a razão do servidor", async () => {
  assert.deepEqual(await pedir("/x", { a: 1 }, responde({ error: "Inicia sessão no painel." }, 401)), { ok: false, status: 401, erro: "A sessão terminou. Volta a entrar." });
  for (const status of [403, 409, 503]) {
    assert.deepEqual(await pedir("/x", { a: 1 }, responde({ error: "Razão" }, status)), { ok: false, status, erro: "Razão" });
    const semCorpo = await pedir("/x", { a: 1 }, responde("<html>", status));
    assert.equal(semCorpo.ok, false);
    assert.ok(semCorpo.erro);
  }
});
test("pedido: gravação sem resposta legível fica por confirmar", async () => {
  for (const opcoes of [responde("<html>"), { fetchImpl: async () => { throw new TypeError("rede"); } }]) {
    const r = await pedir("/x", { a: 1 }, opcoes);
    assert.equal(r.ok, false);
    assert.match(r.erro, /Não foi possível confirmar/);
  }
  assert.equal((await pedir("/x", null, responde({ missions: [] }))).ok, true);
});
test("execução: só diz permitida com os dois interruptores e fornecedores registados", () => {
  const t = (...a) => descreverExecucao(...a).titulo;
  assert.equal(t(null, "p", true), "Estado por confirmar");
  assert.equal(t({ geral: false, projeto: true }, "p", true), "Parada em todos os projetos");
  assert.equal(t({ geral: true, projeto: false }, "p", true), "Parada neste projeto");
  assert.equal(t({ geral: true, projeto: true }, "p", false), "Indisponível neste projeto");
  assert.equal(t({ geral: true, projeto: true }, "p", undefined), "Por confirmar neste projeto");
  assert.equal(t({ ligada: false }), "Parada em todos os projetos");
  const ligada = descreverExecucao({ geral: true, projeto: true }, "p", true);
  assert.equal(ligada.titulo, "Permitida neste projeto");
  assert.match(ligada.nota, /não prova que uma IA esteja a correr/);
});
