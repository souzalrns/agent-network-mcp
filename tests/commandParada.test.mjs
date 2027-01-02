// Parada geral e por projeto, e corridas entre parar, reservar e entregar, nas rotas reais.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { base, configurar, consultar, criar, estado, ligar, mudar, parecer, pedir, reiniciar, reserva } from "./_commandFake.mjs";

beforeEach(() => { reiniciar(); configurar(base(["teste", "vizinho"])); ligar(true, "vizinho"); });

// Mete `acao` uma única vez, imediatamente antes do pedido indicado.
function intercalar(metodo, tabela, acao) {
  estado.antes = async (m, t) => {
    if (m !== metodo || t !== tabela) return;
    estado.antes = null;
    await acao();
  };
}
const emExecucao = project => {
  const lease = reserva("execution", "executor");
  const linha = criar({ status: "running", executor: "executor", lease }, project);
  return { linha, entrega: { type: "submit", missionId: linha.id, lease: lease.id, artifact: "Texto" } };
};

test("parar um projeto trava reservas, entregas e revisões dele e não toca no vizinho", async () => {
  criar();
  const { entrega } = emExecucao();
  const lease = reserva("review", "fiscal");
  const revisao = criar({ status: "review", executor: "executor", artifact: "Texto", lease });
  const vizinha = criar({}, "vizinho");
  const r = await mudar({ ligada: false, project: "teste" });
  assert.deepEqual([r.status, r.geral, r.projeto, r.ligada], [200, true, false, false]);
  assert.match(r.aviso, /não é interrompido/);
  for (const [quem, corpo] of [["executor", { type: "claim" }], ["executor", entrega], ["fiscal", { type: "claim" }],
    ["fiscal", { ...parecer, missionId: revisao.id, lease: lease.id }]]) assert.equal((await pedir(quem, corpo)).status, 423);
  assert.equal(vizinha.revision, 0);
  assert.equal((await pedir("executor", { type: "claim", project: "vizinho" })).task.id, vizinha.id);
});

test("a parada geral trava todos; só há execução com os dois interruptores ligados", async () => {
  for (const [geral, projeto, esperado] of [[true, true, 200], [true, false, 423], [false, true, 423], [false, false, 423]]) {
    ligar(geral); ligar(projeto, "teste");
    assert.equal((await pedir("executor", { type: "claim" })).status, esperado);
    assert.equal((await consultar("?project=teste")).ligada, esperado === 200);
  }
  ligar(true); estado.interruptores.delete("command_execucao:teste");
  assert.equal((await pedir("executor", { type: "claim" })).status, 423, "projeto sem registo está parado");
});

for (const project of ["teste", undefined]) {
  const nome = project ? "do projeto" : "geral";
  test(`corrida: parada ${nome} entre a leitura e a gravação de uma reserva`, async () => {
    const linha = criar();
    intercalar("PATCH", "command_missions", () => mudar({ ligada: false, project }));
    assert.equal((await pedir("executor", { type: "claim" })).task, null);
    assert.equal(linha.mission.status, "queued");
    assert.equal(linha.mission.lease, undefined);
  });

  test(`corrida: parada ${nome} entre a leitura e a gravação de uma entrega`, async () => {
    const { linha, entrega } = emExecucao();
    intercalar("PATCH", "command_missions", () => mudar({ ligada: false, project }));
    assert.equal((await pedir("executor", entrega)).status, 409);
    assert.equal(linha.mission.status, "running");
    assert.equal(linha.mission.artifact, undefined);
    assert.equal((await pedir("executor", entrega)).status, 423);
  });
}

test("corrida: parada entre a leitura da missão e a do interruptor", async () => {
  const { linha, entrega } = emExecucao();
  // A primeira leitura intercetada é a do interruptor geral.
  intercalar("GET", "project_state", () => mudar({ ligada: false }));
  assert.equal((await pedir("executor", entrega)).status, 423);
  assert.equal(linha.mission.artifact, undefined);
});

test("corrida: parar e voltar a ligar não deixa passar uma leitura antiga", async () => {
  const linha = criar();
  intercalar("PATCH", "command_missions", async () => {
    await mudar({ ligada: false, project: "teste" });
    await mudar({ ligada: true, project: "teste" });
  });
  assert.equal((await pedir("executor", { type: "claim" })).task, null);
  assert.equal(linha.mission.status, "queued");
  assert.equal((await pedir("executor", { type: "claim" })).task.id, linha.id, "a leitura seguinte já pode reservar");
});

test("corrida: uma entrega gravada durante a parada fica inteira e a seguinte é recusada", async () => {
  const { linha, entrega } = emExecucao();
  // O interruptor já foi desligado depois de o worker o ler; a entrega grava antes da barreira.
  intercalar("PATCH", "command_missions", () => ligar(false, "teste"));
  assert.equal((await pedir("executor", entrega)).status, 200);
  assert.equal((await mudar({ ligada: false, project: "teste" })).status, 200);
  assert.deepEqual([linha.mission.status, linha.mission.artifact], ["review", "Texto"]);
  assert.equal((await pedir("fiscal", { type: "claim" })).status, 423);
});

// Parar e religar ao mesmo tempo: a parada só responde 200 se ainda for ela a valer.
for (const project of ["teste", undefined]) {
  const nome = project ? "do projeto" : "geral";
  for (const [quando, metodo] of [["antes da barreira", "GET"], ["durante a barreira", "PATCH"]]) {
    test(`corrida: religar ${quando} não deixa confirmar a parada ${nome}`, async () => {
      criar();
      let religar;
      intercalar(metodo, "command_missions", async () => { religar = await mudar({ ligada: true, project }); });
      const parar = await mudar({ ligada: false, project });
      assert.deepEqual([religar.status, religar.ligada], [200, true]);
      assert.equal(parar.status, 409);
      assert.match(parar.error, /parada não está confirmada/);
      assert.equal("ligada" in parar || "aviso" in parar, false, "o conflito não traz estado de parada");
      assert.equal((await mudar({ ligada: false, project })).status, 200, "repetir o pedido confirma");
      assert.equal((await pedir("executor", { type: "claim" })).status, 423);
    });
  }

  test(`corrida: religar e parar outra vez não confirma a primeira parada ${nome} antes da barreira da segunda`, async () => {
    criar();
    let segunda;
    intercalar("PATCH", "command_missions", async () => {
      await mudar({ ligada: true, project });
      segunda = await mudar({ ligada: false, project });
    });
    assert.equal((await mudar({ ligada: false, project })).status, 409);
    assert.equal(segunda.status, 200);
    assert.equal((await pedir("executor", { type: "claim" })).status, 423);
  });

  test(`falha a confirmar a parada ${nome} no fim responde 503`, async () => {
    intercalar("GET", "command_missions", () => { estado.antes = async (m, t) => m === "GET" && t === "project_state" ? "falha" : undefined; });
    assert.equal((await mudar({ ligada: false, project })).status, 503);
  });
}

test("religar outro âmbito durante a parada não a impede nem a desfaz", async () => {
  criar();
  intercalar("GET", "command_missions", () => mudar({ ligada: true }));
  const doProjeto = await mudar({ ligada: false, project: "teste" });
  assert.deepEqual([doProjeto.status, doProjeto.geral, doProjeto.projeto, doProjeto.ligada], [200, true, false, false]);
  intercalar("GET", "command_missions", () => mudar({ ligada: true, project: "teste" }));
  const geral = await mudar({ ligada: false });
  assert.deepEqual([geral.status, geral.ligada], [200, false]);
  assert.equal((await pedir("executor", { type: "claim" })).status, 423);
});

test("a barreira cobre mais missões do que uma página e deixa as terminadas", async () => {
  const ativas = Array.from({ length: 230 }, () => criar());
  const fechada = criar({ status: "completed" });
  assert.equal((await mudar({ ligada: false })).status, 200);
  assert.ok(ativas.every(l => l.revision === 1));
  assert.equal(fechada.revision, 0);
});

test("se a barreira falhar, a resposta não diz que parou, mas o interruptor fica desligado", async () => {
  criar();
  estado.antes = async (m, t) => m === "PATCH" && t === "command_missions" ? "falha" : undefined;
  assert.equal((await mudar({ ligada: false, project: "teste" })).status, 503);
  estado.antes = null;
  assert.equal((await pedir("executor", { type: "claim" })).status, 423);
});

test("falha a ler o interruptor: o worker conta como parado, o painel recebe erro e nunca «parada»", async () => {
  criar();
  estado.antes = async (m, t) => t === "project_state" ? "falha" : undefined;
  assert.equal((await pedir("executor", { type: "claim" })).status, 423);
  for (const query of ["", "?project=teste"]) {
    const r = await consultar(query);
    assert.deepEqual([r.status, r.ligada, r.geral], [503, undefined, undefined]);
  }
});

test("parada de um projeto confirmada, com o geral ilegível: diz por confirmar, não parado", async () => {
  criar();
  let leituras = 0;
  estado.antes = async (m, t) => m === "GET" && t === "project_state" && ++leituras === 1 ? "falha" : undefined;
  const r = await mudar({ ligada: false, project: "teste" });
  assert.deepEqual([r.status, r.geral, r.projeto, r.ligada], [200, null, false, false]);
});

test("a parada exige sessão, mesma origem, dados válidos e um projeto do Command", async () => {
  assert.equal((await mudar({ ligada: false, project: "tseste" })).status, 404);
  assert.equal((await mudar({ ligada: true, project: "vianna-gestao" })).status, 403);
  assert.equal((await mudar({ ligada: "false" })).status, 400);
  assert.equal((await mudar({ ligada: false, projeto: "teste" })).status, 400, "campo errado não vira parada geral");
  assert.equal((await mudar({ ligada: false }, { "sec-fetch-site": "cross-site" })).status, 403);
  assert.equal((await consultar("?project=")).status, 400);
  estado.sessao = false;
  assert.equal((await mudar({ ligada: false })).status, 401);
  assert.equal((await consultar()).status, 401);
  assert.equal(estado.interruptores.get("command_execucao").ligada, true);
});
