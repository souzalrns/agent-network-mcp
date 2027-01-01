// Entrada na redação d'O Bode a partir do Command. Quem tem sessão no Command recebe um bilhete de uso
// único (60 s); a redação confirma-o aqui, de servidor para servidor, antes de abrir a sessão dela.
// Não há segredo partilhado nem palavra-passe a circular. Tabela: memory/command-bilhetes.sql.
import crypto from "node:crypto";
import { AREAS_REDACAO } from "./commandAreasRedacao.mjs";

export const VALIDADE_MS = 60_000;
export const REDACAO_URL = process.env.EDITORIAL_URL ?? "https://editorial-teste.vercel.app";
const BILHETE = /^[A-Za-z0-9_-]{43}$/;
const hash = bilhete => crypto.createHash("sha256").update(bilhete).digest("hex");

export const areaValida = caminho => AREAS_REDACAO.some(([, c]) => c === caminho) ? caminho : "/redacao";

export async function criarBilhete(db, destino, agora = Date.now()) {
  const bilhete = crypto.randomBytes(32).toString("base64url");
  await db.from("command_bilhetes").delete().lt("expira_em", new Date(agora).toISOString());
  const { error } = await db.from("command_bilhetes")
    .insert({ token_hash: hash(bilhete), destino, expira_em: new Date(agora + VALIDADE_MS).toISOString() });
  if (error) throw new Error("Bilhetes indisponíveis");
  return bilhete;
}

/** Gasta o bilhete: apagar e confirmar é uma só operação, por isso só o primeiro pedido passa. */
export async function gastarBilhete(db, destino, bilhete, agora = Date.now()) {
  if (typeof bilhete !== "string" || !BILHETE.test(bilhete)) return false;
  const { data, error } = await db.from("command_bilhetes").delete()
    .eq("token_hash", hash(bilhete)).eq("destino", destino).gt("expira_em", new Date(agora).toISOString()).select("destino");
  if (error) throw new Error("Bilhetes indisponíveis");
  return data.length === 1;
}
