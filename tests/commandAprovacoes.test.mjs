import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { imagensSeguras, porDecidir, separar } from "../lib/commandAprovacoes.mjs";
const ler = f => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("só passam imagens por HTTPS e sem credenciais", () => {
  const r = imagensSeguras([{ url: "https://exemplo.pt/a.jpg", alt: "A" }, { url: "javascript:alert(1)" }, { url: "http://exemplo.pt/b.jpg" }, { url: "https://u:p@exemplo.pt/c.jpg" }, { url: "x" }, null]);
  assert.deepEqual(r, [{ url: "https://exemplo.pt/a.jpg", alt: "A" }]);
  assert.deepEqual(imagensSeguras(null), []);
});
test("uma peça em conferência nunca conta como à espera de decisão", () => {
  const l = [{ id: "a" }, { id: "b", por_conferir: "fonte" }, { id: "c", decisao: "aprovada" }];
  assert.deepEqual(porDecidir(l).map(x => x.id), ["a"]);
  assert.deepEqual(Object.values(separar(l)).map(g => g.map(x => x.id)), [["a"], ["b"], ["c"]]);
  assert.deepEqual(porDecidir(undefined), []);
});
test("a rota exige sessão e origem, decide só a versão vista e não chama serviços externos", () => {
  const rota = ler("app/api/command/aprovacoes/route.js");
  assert.match(rota, /sessaoValida\(request\.headers\.get\("cookie"\), db\)/);
  assert.match(rota, /!== "GET" && !mesmaOrigem\(request\)/);
  assert.match(rota, /\.eq\("versao", versao\)\.is\("por_conferir", null\)/);
  assert.doesNotMatch(rota, /fetch\(|postiz|publish/i);
});
test("a tabela está fechada ao público e mudar o conteúdo anula a decisão", () => {
  const sql = ler("memory/command-aprovacoes.sql");
  assert.match(sql, /enable row level security/);
  assert.match(sql, /revoke all on public\.command_aprovacoes from public, anon, authenticated/);
  assert.match(sql, /new\.decisao := null/);
});
