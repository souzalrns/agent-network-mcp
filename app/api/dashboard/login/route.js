import {
  SENHA_MAXIMA, criarSessao, dbAcesso, mesmaOrigem, origemAnonima, reservarTentativa, resposta, verificarPassword,
} from "../_lib/session.js";

export async function POST(request) {
  if (!mesmaOrigem(request)) return resposta({ error: "Origem do pedido inválida" }, 403);
  const corpo = await request.json().catch(() => null);
  const password = corpo?.password;
  if (typeof password !== "string" || !password) return resposta({ error: "Password em falta" }, 400);

  try {
    const db = dbAcesso();
    const ip = origemAnonima(request.headers);
    if (!(await reservarTentativa(db, "login", ip))) {
      return resposta({ error: "Demasiadas tentativas. Aguarda 15 minutos." }, 429, { "Retry-After": "900" });
    }
    const { data, error } = await db.from("dashboard_auth").select("password_hash").eq("id", 1).maybeSingle();
    if (error) throw new Error("Autenticação indisponível");
    if (!data || password.length > SENHA_MAXIMA || !verificarPassword(password, data.password_hash)) {
      return resposta({ error: "Password incorreta" }, 401);
    }
    const cookie = await criarSessao(db);
    await db.from("dashboard_tentativas").delete().eq("tipo", "login").eq("ip_hash", ip);
    return resposta({ ok: true }, 200, { "Set-Cookie": cookie });
  } catch {
    return resposta({ error: "Serviço de autenticação indisponível" }, 503);
  }
}
