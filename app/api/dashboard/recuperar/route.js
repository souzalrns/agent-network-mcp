import {
  SENHA_MAXIMA, SENHA_MINIMA, dbAcesso, gerarHashPassword, mesmaOrigem, origemAnonima, reservarTentativa, resposta, sha256,
} from "../_lib/session.js";

// Consome uma ligação emitida por command_recuperar_acesso() (memory/dashboard-acesso.sql).
// Este endpoint não emite ligações: a prova de identidade é o acesso à conta Supabase.
export async function POST(request) {
  if (!mesmaOrigem(request)) return resposta({ error: "Origem do pedido inválida" }, 403);
  const { token, password } = (await request.json().catch(() => null)) ?? {};
  if (typeof token !== "string" || !/^[0-9a-f]{64}$/.test(token)) return resposta({ error: "Ligação inválida." }, 400);
  if (typeof password !== "string" || password.length < SENHA_MINIMA || password.length > SENHA_MAXIMA) {
    return resposta({ error: `A senha deve ter entre ${SENHA_MINIMA} e ${SENHA_MAXIMA} caracteres.` }, 400);
  }
  try {
    const db = dbAcesso();
    if (!(await reservarTentativa(db, "recuperacao", origemAnonima(request.headers)))) {
      return resposta({ error: "Demasiadas tentativas. Aguarda 15 minutos." }, 429, { "Retry-After": "900" });
    }
    const { data, error } = await db.rpc("dashboard_redefinir_senha", {
      p_token_hash: sha256(token), p_password_hash: gerarHashPassword(password),
    });
    if (error) throw new Error("Recuperação indisponível");
    return data === true ? resposta({ ok: true }) : resposta({ error: "Esta ligação já foi usada ou expirou. Pede uma nova." }, 410);
  } catch {
    return resposta({ error: "Serviço de recuperação indisponível" }, 503);
  }
}
