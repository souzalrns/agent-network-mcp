"use client";
import { useEffect, useState } from "react";
import styles from "./command.module.css";

export default function DecisionsToday({ preview, onProject }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(null);
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    setData(null);
    setError("");
    fetch("/api/command/decisions", { signal: controller.signal, cache: "no-store" })
      .then(async r => {
        if (!r.ok) throw new Error(r.status === 401 ? "Sessão terminou. Volta a entrar." : "Não foi possível carregar as decisões.");
        return r.json();
      }).then(d => { if (!controller.signal.aborted) setData(d); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  }, [preview, version]);

  async function approve(d) {
    if (busy || d.additionalBudget !== 0) return;
    setBusy(d.id);
    setError("");
    try {
      const r = await fetch("/api/command", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "queue", project: d.project, missionId: d.id, revision: d.revision }),
      });
      const response = await r.json();
      if (!r.ok) {
        setError(response.error || "Não foi possível confirmar a autorização. Atualiza antes de tentar novamente.");
        return;
      }
      setData(previous => previous ? { ...previous, decisions: previous.decisions.filter(item => item.id !== d.id) } : previous);
    } catch {
      setError("Não foi possível confirmar a autorização. Atualiza antes de tentar novamente.");
    } finally { setBusy(null); }
  }

  return <article className={styles.todayLead}>
    <h2>Decisões que aguardam por ti</h2>
    {preview ? <p>Entra para ver as missões reais de todos os projetos. A demonstração não consulta decisões privadas.</p> : <>
      <p>Missões em rascunho nos projetos operacionais. Autorizar coloca uma missão na fila; não confirma que uma IA esteja ligada ou que tenha executado.</p>
      <button disabled={busy !== null} onClick={() => setVersion(v => v + 1)}>Atualizar decisões</button>
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">A carregar…</p>}
      {data && <>
        <p><strong>{data.decisions.length} {data.partial ? "visíveis — lista parcial" : "por autorizar"}</strong></p>
        {data.decisions.length === 0 && <p>{data.partial ? "Não há decisões visíveis nesta página; podem existir outras." : "Não há missões em rascunho."}</p>}
        <ul className={styles.messages}>{data.decisions.map(d => <li key={d.id}>
          <details>
            <summary>{d.projectName} · {d.objective}</summary>
            <ul>{d.criteria.map((c,i) => <li key={i}>{c}</li>)}</ul>
            {d.additionalBudget === 0 ? <p>Orçamento adicional autorizado pelo rascunho: 0 €.</p> : <p>O orçamento não está confirmado a zero. Esta vista não permite autorizar.</p>}
            {!d.executionAvailable && <p>Faltam dois fornecedores registados para o projeto. A autorização está bloqueada.</p>}
            <div className={styles.todayActions}>
              <button disabled={busy !== null || !d.executionAvailable || d.additionalBudget !== 0} onClick={() => approve(d)}>{busy === d.id ? "A autorizar…" : "Autorizar e colocar na fila"}</button>
              <button onClick={() => onProject(d.project)}>Abrir projeto</button>
            </div>
          </details>
        </li>)}</ul>
        {data.partial && <p>A consulta tem limite de segurança. Atualiza após tratar decisões; não é uma contagem total.</p>}
      </>}
    </>}
  </article>;
}
