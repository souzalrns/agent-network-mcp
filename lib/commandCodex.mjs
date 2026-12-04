// Corre o Codex CLI (conta ChatGPT, quota do plano) como fiscalizador.
// Nunca usa chave de API: se OPENAI_API_KEY ou CODEX_API_KEY existirem no
// ambiente, recusa-se, porque o Codex passaria a faturar pela API.
import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const VERDICT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["criteria", "quality"],
  properties: {
    criteria: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["criterion", "met", "evidence"],
        properties: { criterion: { type: "string" }, met: { type: "boolean" }, evidence: { type: "string" } },
      },
    },
    quality: {
      type: "object",
      additionalProperties: false,
      required: ["ok", "evidence"],
      properties: { ok: { type: "boolean" }, evidence: { type: "string" } },
    },
  },
};

const LIMIT = /usage limit|rate limit|quota|out of credits|credits? (balance|exhausted)|limit reached/i;
const API_KEY_VARS = ["OPENAI_API_KEY", "CODEX_API_KEY"];
const PASS_ENV = ["PATH", "HOME", "USERPROFILE", "CODEX_HOME", "APPDATA", "LOCALAPPDATA", "SystemRoot", "ComSpec", "TEMP", "TMP", "LANG"];

export function apiKeyInEnv(env) {
  return API_KEY_VARS.filter(name => env[name]);
}

// Variáveis mínimas para o Codex: nunca o segredo do worker nem chaves de API.
export function codexEnv(env) {
  return Object.fromEntries(PASS_ENV.filter(name => env[name]).map(name => [name, env[name]]));
}

export function execArgs({ model } = {}) {
  // No Windows o spawn usa shell: só aceita nomes de modelo simples (sem metacaracteres).
  if (model && !/^[A-Za-z0-9._:-]+$/.test(model)) throw new Error("CODEX_MODEL inválido.");
  return [
    "exec", "--sandbox", "read-only", "--ephemeral", "--skip-git-repo-check",
    "--output-schema", "schema.json", "-o", "out.json",
    ...(model ? ["--model", model] : []),
    "-",
  ];
}

export function run(command, args, { cwd, env, input, timeoutMs }) {
  return new Promise(resolve => {
    const win = process.platform === "win32";
    const child = spawn(command, args, { cwd, env, shell: win, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    const timer = setTimeout(() => child.kill(), timeoutMs);
    child.stdout.on("data", chunk => { output += chunk; });
    child.stderr.on("data", chunk => { output += chunk; });
    child.on("error", error => { clearTimeout(timer); resolve({ code: -1, output: String(error.message) }); });
    child.on("close", code => { clearTimeout(timer); resolve({ code, output }); });
    child.stdin.on("error", () => {}); // o processo pode terminar sem ler o stdin (EPIPE)
    child.stdin.end(input ?? "");
  });
}

// Confirma sessão da conta ChatGPT. Recusa chave de API (fatura à parte).
export async function checkLogin(env, runner = run) {
  const found = apiKeyInEnv(env);
  if (found.length) return { ok: false, reason: `Remove ${found.join(", ")} do ambiente: com chave de API o Codex fatura pela API.` };
  const { code, output } = await runner("codex", ["login", "status"], { env: codexEnv(env), timeoutMs: 30000 });
  if (code !== 0) return { ok: false, reason: "Codex sem sessão. Corre 'codex login' e entra com a conta ChatGPT." };
  // Falha fechado: só passa com confirmação explícita de sessão ChatGPT.
  // Saída vazia, desconhecida ou que mencione chave de API é recusada.
  if (/api[ _-]?key/i.test(output)) {
    return { ok: false, reason: "O Codex está ligado a uma chave de API. Faz 'codex logout' e 'codex login' com a conta ChatGPT." };
  }
  if (!/chatgpt/i.test(output)) {
    return { ok: false, reason: "Não foi possível confirmar sessão ChatGPT na saída de 'codex login status'. Recusado para não arriscar faturação pela API." };
  }
  return { ok: true };
}

// Devolve { status: "ok", text } | { status: "limite" } | { status: "erro", reason }.
export async function runCodex(prompt, env, { runner = run, model, timeoutMs = 5 * 60 * 1000 } = {}) {
  const dir = await mkdtemp(join(tmpdir(), "command-fiscal-"));
  try {
    await writeFile(join(dir, "schema.json"), JSON.stringify(VERDICT_SCHEMA));
    const { code, output } = await runner("codex", execArgs({ model }), { cwd: dir, env: codexEnv(env), input: prompt, timeoutMs });
    if (code !== 0) return LIMIT.test(output) ? { status: "limite" } : { status: "erro", reason: `codex saiu com código ${code}` };
    const text = await readFile(join(dir, "out.json"), "utf8").catch(() => null);
    return text ? { status: "ok", text } : { status: "erro", reason: "O Codex não escreveu parecer." };
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
