import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AREAS_REDACAO } from "../lib/commandAreasRedacao.mjs";
import { areaValida, criarBilhete, gastarBilhete, REDACAO_URL, VALIDADE_MS } from "../lib/commandBilhetes.mjs";

function fakeDb() {
  const linhas = [];
  const apagar = () => {
    const f = []; const q = {
      eq: (c, v) => (f.push(l => l[c] === v), q), gt: (c, v) => (f.push(l => l[c] > v), q),
      lt: async (c, v) => { for (let i = linhas.length; i--;) if (linhas[i][c] < v) linhas.splice(i, 1); return { error: null }; },
      select: async () => { const fora = linhas.filter(l => f.every(x => x(l))); for (const l of fora) linhas.splice(linhas.indexOf(l), 1); return { data: fora, error: null }; },
    }; return q;
  };
  return { linhas, from: () => ({ insert: async l => (linhas.push(l), { error: null }), delete: apagar }) };
}

test("o bilhete serve uma só vez e a base só guarda o hash", async () => {
  const db = fakeDb(), b = await criarBilhete(db, "o-bode");
  assert.ok(!JSON.stringify(db.linhas).includes(b));
  assert.equal(await gastarBilhete(db, "o-bode", b), true);
  assert.equal(await gastarBilhete(db, "o-bode", b), false);
});
test("expirado, inventado, mal formado ou de outro destino é recusado", async () => {
  const db = fakeDb(), agora = Date.now(), b = await criarBilhete(db, "o-bode", agora);
  assert.equal(await gastarBilhete(db, "outro", b, agora), false);
  assert.equal(await gastarBilhete(db, "o-bode", b, agora + VALIDADE_MS + 1), false);
  for (const x of ["a".repeat(43), "curto", null, {}]) assert.equal(await gastarBilhete(db, "o-bode", x, agora), false);
});
test("só abre áreas conhecidas da redação", () => {
  for (const [, c] of AREAS_REDACAO) assert.equal(areaValida(c), c);
  for (const c of [null, "https://x.test", "//x.test", "/outro"]) assert.equal(areaValida(c), "/redacao");
});
test("a rota exige sessão e mesma origem antes de criar o bilhete; a demonstração não mostra o botão", async () => {
  const rota = readFileSync(new URL("../app/api/command/redacao/route.js", import.meta.url), "utf8");
  assert.ok(rota.indexOf("mesmaOrigem(request)") < rota.indexOf("sessaoValida(request") && rota.indexOf("sessaoValida(request") < rota.indexOf("await criarBilhete("));
  const page = readFileSync(new URL("../app/command/page.js", import.meta.url), "utf8");
  assert.match(page, /project === "o-bode" && !preview && <RedacaoOBode/);
  const csp = (await (await import("../next.config.js")).default.headers())[0].headers.at(-1).value;
  assert.match(csp, new RegExp(`form-action 'self' ${REDACAO_URL}$`));
});
