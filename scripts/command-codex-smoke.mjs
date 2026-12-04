// Teste real do Codex (conta ChatGPT) como fiscalizador. Não usa servidor nem base de dados.
// Corre: node scripts/command-codex-smoke.mjs
// Espera: entrega com falha conhecida -> NÃO; entrega corrigida -> SIM/SIM.
import { checkLogin, runCodex } from "../lib/commandCodex.mjs";
import { buildReviewMessages, parseVerdict } from "../lib/commandReviewer.mjs";

const criteria = ["Cita a fonte do dado.", "Indica a data do dado.", "É um parágrafo claro e verificável."];
const base = { objective: "Resumir num parágrafo a faturação anual de 2025 da empresa Exemplo Lda.", criteria };
const casos = [
  { nome: "Entrega com falha conhecida (sem fonte nem data)", esperado: "NÃO", artifact: "A Exemplo Lda faturou bastante em 2025 e correu tudo bem." },
  { nome: "Entrega corrigida (fonte e data)", esperado: "SIM/SIM", artifact: "A Exemplo Lda faturou 1,2 milhões de euros em 2025 (Fonte: Relatório e Contas 2025, p. 4; data do relatório: 2026-03-15)." },
];

const env = process.env;
const login = await checkLogin(env);
console.log("Sessão ChatGPT:", login.ok ? "SIM" : `NÃO — ${login.reason}`);
if (!login.ok) process.exit(1);

let tudoComoEsperado = true;
for (const caso of casos) {
  const task = { ...base, artifact: caso.artifact };
  const prompt = buildReviewMessages(task).map(m => m.content).join("\n\n");
  const res = await runCodex(prompt, env, { model: env.CODEX_MODEL });
  if (res.status === "limite") { console.log("Quota do plano esgotada: parei."); process.exit(2); }
  if (res.status !== "ok") { console.log(`${caso.nome}: ERRO — ${res.reason}`); process.exit(1); }
  const v = parseVerdict(res.text, criteria);
  if (!v) { console.log(`${caso.nome}: parecer inválido ou sem evidência (falha fechado)`); tudoComoEsperado = false; continue; }
  const obtido = v.conformity && v.quality ? "SIM/SIM" : "NÃO";
  const ok = obtido === caso.esperado;
  tudoComoEsperado &&= ok;
  console.log(`${caso.nome}\n  esperado: ${caso.esperado} | obtido: ${obtido} ${ok ? "✔" : "✘"}`);
  console.log("  evidência:", JSON.stringify(v.evidence ?? v).slice(0, 300));
}
console.log(tudoComoEsperado ? "RESULTADO: OK" : "RESULTADO: DIFERENTE DO ESPERADO");
process.exit(tudoComoEsperado ? 0 : 1);
