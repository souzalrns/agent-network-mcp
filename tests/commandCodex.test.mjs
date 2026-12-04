import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { apiKeyInEnv, checkLogin, codexEnv, execArgs, runCodex, VERDICT_SCHEMA } from "../lib/commandCodex.mjs";

test("o Codex corre só-leitura, efémero, com esquema e sem chave de API nem rede de segredos", () => {
  const args = execArgs();
  assert.deepEqual(args.slice(0, 5), ["exec", "--sandbox", "read-only", "--ephemeral", "--skip-git-repo-check"]);
  assert.ok(args.includes("--output-schema") && args.includes("-o") && args.at(-1) === "-");
  assert.ok(!args.some(arg => /api|key|token|full-auto|danger/i.test(arg)));
  assert.deepEqual(execArgs({ model: "m" }).slice(-3), ["--model", "m", "-"]);
});

test("o Codex não recebe o segredo do worker nem chaves de API", () => {
  const env = codexEnv({ PATH: "/bin", HOME: "/h", COMMAND_WORKER_TOKEN: "segredo", OPENAI_API_KEY: "sk", CODEX_API_KEY: "ck", SUPABASE_SERVICE_ROLE_KEY: "s" });
  assert.deepEqual(Object.keys(env).sort(), ["HOME", "PATH"]);
});

test("com chave de API no ambiente, recusa (fatura pela API)", async () => {
  assert.deepEqual(apiKeyInEnv({ OPENAI_API_KEY: "x" }), ["OPENAI_API_KEY"]);
  const result = await checkLogin({ CODEX_API_KEY: "x" }, async () => assert.fail("não devia chamar o codex"));
  assert.equal(result.ok, false);
});

test("login: sem sessão ou ligado a chave de API é recusado; sessão ChatGPT passa", async () => {
  const run = (code, output) => async () => ({ code, output });
  assert.equal((await checkLogin({}, run(1, "not logged in"))).ok, false);
  assert.equal((await checkLogin({}, run(0, "Logged in using an API key"))).ok, false);
  assert.equal((await checkLogin({}, run(0, "Logged in using ChatGPT"))).ok, true);
  // ambíguo: vazio, desconhecido ou chave de API mesmo com a palavra ChatGPT
  assert.equal((await checkLogin({}, run(0, ""))).ok, false);
  assert.equal((await checkLogin({}, run(0, "ok"))).ok, false);
  assert.equal((await checkLogin({}, run(0, "Logged in using an API key (not ChatGPT)"))).ok, false);
});

test("runCodex devolve o parecer escrito, deteta o limite do plano e limpa a pasta temporária", async () => {
  let dir;
  const okRunner = async (cmd, args, opts) => {
    dir = opts.cwd;
    assert.equal(cmd, "codex");
    assert.equal(JSON.parse(await readFile(join(dir, "schema.json"), "utf8")).required.join(), VERDICT_SCHEMA.required.join());
    assert.match(opts.input, /artefacto/);
    const { writeFile } = await import("node:fs/promises");
    await writeFile(join(dir, "out.json"), "{\"ok\":true}");
    return { code: 0, output: "" };
  };
  assert.deepEqual(await runCodex("<artefacto>x</artefacto>", {}, { runner: okRunner }), { status: "ok", text: "{\"ok\":true}" });
  await assert.rejects(readFile(join(dir, "schema.json")));
  assert.equal((await runCodex("p", {}, { runner: async () => ({ code: 1, output: "You've hit your usage limit" }) })).status, "limite");
  assert.equal((await runCodex("p", {}, { runner: async () => ({ code: 2, output: "boom" }) })).status, "erro");
  assert.equal((await runCodex("p", {}, { runner: async () => ({ code: 0, output: "" }) })).status, "erro");
});

test("run não rebenta com EPIPE quando o processo sai sem ler o stdin", async () => {
  const { run } = await import("../lib/commandCodex.mjs");
  const big = "x".repeat(5_000_000);
  const result = await run(process.execPath, ["-e", "process.exit(0)"], { env: process.env, input: big, timeoutMs: 10000 });
  assert.equal(result.code, 0);
});

test("CODEX_MODEL com metacaracteres é recusado (o spawn no Windows usa shell)", () => {
  assert.throws(() => execArgs({ model: "x & calc" }));
  assert.doesNotThrow(() => execArgs({ model: "gpt-5.1-codex" }));
});
