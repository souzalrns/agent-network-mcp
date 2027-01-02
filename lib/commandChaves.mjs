// IAs que podem ter chave no Command e como a chave nasce. Corre no navegador: nada aqui pode ir a um servidor.
export const IAS = [{ id: "gemini", nome: "Gemini" }, { id: "openai", nome: "GPT" }, { id: "anthropic", nome: "Claude" }];
export const PROJETO_TESTE = "teste-command";
const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, "0")).join("");

export async function novaChave(cripto = globalThis.crypto) {
  const chave = hex(cripto.getRandomValues(new Uint8Array(32)));
  const resumo = hex(new Uint8Array(await cripto.subtle.digest("SHA-256", new TextEncoder().encode(chave))));
  return { chave, resumo };
}
