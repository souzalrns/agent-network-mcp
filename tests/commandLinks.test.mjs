import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { carregarLinks, lerLinks } from "../lib/commandLinks.mjs";

test("só passam endereços https com nome", () => {
  assert.deepEqual(lerLinks({ a: [{ nome: "Site", url: "https://exemplo.test/" }, { nome: "x", url: "javascript:alert(1)" }, { nome: "x", url: "http://exemplo.test" }, { nome: "", url: "https://exemplo.test" }], b: "texto", c: [] }),
    { a: [{ nome: "Site", url: "https://exemplo.test/" }] });
  for (const v of [null, "x", [1]]) assert.deepEqual(lerLinks(v), {});
});
test("falha a ler os acessos não derruba o catálogo", async () => {
  const db = { from: () => ({ select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { message: "x" } }) }) }) }) }) };
  assert.deepEqual(await carregarLinks(db), {});
});
test("a demonstração sem login não mostra acessos", () => {
  const page = readFileSync(new URL("../app/command/page.js", import.meta.url), "utf8");
  const view = readFileSync(new URL("../app/command/portfolio-view.js", import.meta.url), "utf8");
  assert.match(page, /project && !preview && <article className=\{styles\.acessosCard\}/);
  assert.match(view, /!preview && <Acessos/);
});
