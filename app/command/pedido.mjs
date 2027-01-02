// Pedidos do painel ao servidor. Uma falha nunca passa por sucesso: sem resposta
// legível, uma gravação fica "por confirmar".
const textos = {
  401: "A sessão terminou. Volta a entrar.",
  403: "O servidor recusou este pedido.",
  409: "O estado mudou entretanto. Confirma a versão atual antes de repetir.",
  503: "O serviço está indisponível.",
};

export async function pedir(url, corpo, { signal, fetchImpl = fetch } = {}) {
  const incerto = corpo ? "Não foi possível confirmar a gravação. Atualiza antes de tentar novamente." : "Não foi possível carregar os dados.";
  try {
    const r = await fetchImpl(url, { cache: "no-store", signal, ...(corpo ? {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo),
    } : {}) });
    const dados = await r.json().catch(() => null);
    if (r.ok && dados && !dados.error) return { ok: true, status: r.status, dados };
    const erro = r.status === 401 ? textos[401] : dados?.error || textos[r.status] || incerto;
    return { ok: false, status: r.status, erro };
  } catch {
    return { ok: false, status: 0, erro: incerto };
  }
}
