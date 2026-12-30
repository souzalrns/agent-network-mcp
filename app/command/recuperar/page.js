"use client";
import { useEffect, useState } from "react";
import styles from "../command.module.css";

// O SQL Editor abre já preenchido; só quem entra na conta Supabase o pode executar.
const PROVA = "https://supabase.com/dashboard/project/mpsuurqilnhsvbnjmrpm/sql/new?content="
  + encodeURIComponent("select public.command_recuperar_acesso();");

export default function Recuperar() {
  const [token, setToken] = useState(null);
  const [senha, setSenha] = useState("");
  const [repetida, setRepetida] = useState("");
  const [ver, setVer] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState(false);

  useEffect(() => {
    function ler() {
      const lido = window.location.hash.match(/^#t=([0-9a-f]{64})$/)?.[1] ?? "";
      // O token sai logo da barra de endereço e do histórico.
      if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
      if (lido) { setErro(""); setFeito(false); }
      setToken(atual => lido || atual || "");
    }
    ler();
    window.addEventListener("hashchange", ler);
    return () => window.removeEventListener("hashchange", ler);
  }, []);

  async function guardar(event) {
    event.preventDefault();
    if (ocupado) return;
    if (senha !== repetida) { setErro("As duas senhas não são iguais."); return; }
    setOcupado(true);
    setErro("");
    try {
      const res = await fetch("/api/dashboard/recuperar", {
        method: "POST", credentials: "same-origin", cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password: senha }),
      });
      const dados = await res.json().catch(() => ({}));
      if (!res.ok) { setErro(dados.error || "Não foi possível guardar a senha."); if (res.status === 410) setToken(""); return; }
      setSenha(""); setRepetida(""); setToken(""); setFeito(true);
    } catch {
      setErro("Não foi possível ligar ao servidor. Tente novamente.");
    } finally {
      setOcupado(false);
    }
  }

  return <div className={styles.loginPage}>
    <main className={styles.loginCard}>
      <div className={styles.loginMark} aria-hidden="true">LRNS</div>
      {feito ? <>
        <h1>Senha guardada</h1>
        <p role="status">As sessões anteriores foram terminadas. Entre agora com a senha nova.</p>
        <a className={styles.loginLink} href="/command">Entrar no Command</a>
      </> : token ? <>
        <h1>Nova senha</h1>
        <p>Escolha uma senha com pelo menos 12 caracteres. Só fica guardada de forma cifrada.</p>
        <form className={styles.loginForm} onSubmit={guardar}>
          <input type="text" name="username" autoComplete="username" value="LRNS Command" readOnly hidden />
          <label htmlFor="nova">Nova senha</label>
          <input id="nova" type={ver ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={200} required value={senha} onChange={e => setSenha(e.target.value)} disabled={ocupado} />
          <label htmlFor="repetida">Repita a senha</label>
          <input id="repetida" type={ver ? "text" : "password"} autoComplete="new-password" minLength={12} maxLength={200} required value={repetida} onChange={e => setRepetida(e.target.value)} disabled={ocupado} />
          <label className={styles.loginCheck}><input type="checkbox" checked={ver} onChange={e => setVer(e.target.checked)} /> Mostrar a senha</label>
          {erro && <p role="alert" className={styles.loginError}>{erro}</p>}
          <button type="submit" disabled={ocupado || !senha || !repetida}>{ocupado ? "A guardar…" : "Guardar senha"}</button>
        </form>
      </> : <>
        <h1>Recuperar acesso</h1>
        {erro && <p role="alert" className={styles.loginError}>{erro}</p>}
        <p>Para confirmar que é o proprietário, entre na sua conta Supabase.</p>
        <ol className={styles.loginSteps}>
          <li>Abra a verificação e entre na sua conta, se for pedido.</li>
          <li>Toque em <strong>Run</strong>. Aparece uma ligação.</li>
          <li>Copie a ligação e abra-a neste telemóvel. Vale 15 minutos e só uma vez.</li>
        </ol>
        <a className={styles.loginLink} href={PROVA} target="_blank" rel="noreferrer">Abrir a verificação</a>
        <a className={styles.loginBack} href="/command">Voltar ao início</a>
      </>}
    </main>
  </div>;
}
