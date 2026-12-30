"use client";
import { useState } from "react";
import styles from "./command.module.css";

// Usa a autenticação existente; não cria credenciais em paralelo.
export default function CommandLogin({ onDemo, onAuthenticated }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/dashboard/login", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        setError(response.status === 401 ? "Senha incorreta." : response.status === 429 ? "Demasiadas tentativas. Aguarde 15 minutos." : "Não foi possível iniciar sessão.");
        return;
      }
      setPassword("");
      onAuthenticated();
    } catch {
      setError("Não foi possível ligar ao servidor. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  return <div className={styles.loginPage}>
    <main className={styles.loginCard}>
      <div className={styles.loginMark} aria-hidden="true">LRNS</div>
      <h1>LRNS Command</h1>
      <p>Entre para consultar os projetos e operações protegidos.</p>
      <form className={styles.loginForm} onSubmit={submit}>
        <label htmlFor="command-password">Senha do painel</label>
        <input id="command-password" type="password" autoComplete="current-password" required value={password} onChange={event => setPassword(event.target.value)} disabled={busy} />
        {error && <p role="alert" className={styles.loginError}>{error}</p>}
        <button type="submit" disabled={busy || !password}>{busy ? "A entrar…" : "Entrar"}</button>
      </form>
      <a className={styles.loginBack} href="/command/recuperar">Esqueci a senha</a>
      <button type="button" className={styles.loginDemo} onClick={onDemo} disabled={busy}>Consultar demonstração sem login</button>
    </main>
  </div>;
}
