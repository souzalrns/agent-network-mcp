import crypto from "crypto";
import { createClient } from "@supabase/supabase-js";

export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 dias
export const SENHA_MINIMA = 12;
export const SENHA_MAXIMA = 200;
const MIN_SECRET_LENGTH = 16;
const TOKEN = /^[0-9a-f]{64}$/;

/**
 * Fail-closed: sem a chave do servidor não há base de dados nem autenticação.
 * Lança em vez de devolver false, para o caller distinguir
 * "mal configurado" (503) de "sessão inválida" (401).
 */
export function assertSecret() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error("Autenticação do dashboard indisponível (fail-closed).");
  }
  return secret;
}

export function dbAcesso() {
  return createClient(process.env.SUPABASE_URL, assertSecret());
}

export const sha256 = (texto) => crypto.createHash("sha256").update(texto).digest("hex");

export function verificarPassword(password, armazenado) {
  const [salt, hashHex] = armazenado.split(":");
  const derivado = crypto.scryptSync(password, salt, 64);
  const esperado = Buffer.from(hashHex, "hex");
  if (derivado.length !== esperado.length) return false;
  return crypto.timingSafeEqual(derivado, esperado);
}

export function gerarHashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `${salt}:${crypto.scryptSync(password, salt, 64).toString("hex")}`;
}

function tokenDoCookie(cookieHeader) {
  const token = cookieHeader?.match(/(?:^|;\s*)dash_session=([^;]+)/)?.[1];
  return token && TOKEN.test(token) ? token : null;
}

/** Cria uma sessão aleatória no servidor e devolve o cabeçalho Set-Cookie. */
export async function criarSessao(db) {
  const token = crypto.randomBytes(32).toString("hex");
  const agora = Date.now();
  await db.from("dashboard_sessoes").delete().lt("expira_em", new Date(agora).toISOString());
  const { error } = await db.from("dashboard_sessoes").insert({
    token_hash: sha256(token),
    expira_em: new Date(agora + SESSION_MAX_AGE_SECONDS * 1000).toISOString(),
  });
  if (error) throw new Error("Sessões indisponíveis");
  return `dash_session=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${SESSION_MAX_AGE_SECONDS}`;
}

export async function terminarSessao(cookieHeader, db) {
  const token = tokenDoCookie(cookieHeader);
  if (token) {
    const { error } = await db.from("dashboard_sessoes").delete().eq("token_hash", sha256(token));
    if (error) throw new Error("Sessões indisponíveis");
  }
  return "dash_session=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0";
}

/** A sessão só vale enquanto existir na base de dados (revogável). */
export async function sessaoValida(cookieHeader, db) {
  assertSecret();
  const token = tokenDoCookie(cookieHeader);
  if (!token) return false;
  const { data, error } = await (db ?? dbAcesso()).from("dashboard_sessoes")
    .select("expira_em").eq("token_hash", sha256(token)).maybeSingle();
  if (error) throw new Error("Sessões indisponíveis");
  return Boolean(data) && Date.parse(data.expira_em) > Date.now();
}

/** Na Vercel, x-real-ip é escrito pela plataforma. Guarda-se só um HMAC. */
export function origemAnonima(headers) {
  const ip = headers.get("x-real-ip") || headers.get("x-forwarded-for")?.split(",")[0].trim() || "desconhecido";
  return crypto.createHmac("sha256", assertSecret()).update(`tentativas:${ip}`).digest("hex");
}

export async function reservarTentativa(db, tipo, ipHash) {
  const { data, error } = await db.rpc("dashboard_reservar_tentativa", { p_tipo: tipo, p_ip_hash: ipHash });
  if (error) throw new Error("Limite de tentativas indisponível");
  return data === true;
}

/** Recusa pedidos lançados por outro site. */
export function mesmaOrigem(request) {
  const site = request.headers.get("sec-fetch-site");
  if (site) return site === "same-origin";
  const origin = request.headers.get("origin");
  const protocolo = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol.slice(0, -1);
  return Boolean(origin) && origin === `${protocolo}://${request.headers.get("host")}`;
}

export function resposta(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });
}
