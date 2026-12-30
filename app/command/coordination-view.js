"use client";
import { useEffect, useState } from "react";
import { QUEUE_URL, SCHEDULES, SCHEDULE_SNAPSHOT } from "../../lib/commandCoordination.mjs";
import styles from "./command.module.css";

export default function CoordinationView({ preview }) {
  const [data,setData] = useState(null);
  const [error,setError] = useState("");
  const [revision,setRevision] = useState(0);
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    setError(""); setData(null);
    fetch("/api/command/coordination", { signal: controller.signal, cache: "no-store" })
      .then(async r => { if (!r.ok) throw new Error("Não foi possível consultar a fila."); return r.json(); })
      .then(d => { if (!controller.signal.aborted) setData(d); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); });
    return () => controller.abort();
  },[preview,revision]);

  return <article>
    <h2>Comunicação entre IAs</h2>
    {preview ? <p>Entra para ver o quadro de coordenação.</p> : <>
      <p>Horários de Portugal. Configuração registada em {SCHEDULE_SNAPSHOT}; a execução e as alterações dos horários são confirmadas nas respetivas plataformas.</p>
      <div className={styles.metrics}>
        {SCHEDULES.map(s => <article key={s.id}><h2>{s.agent} · {s.name}</h2><p>{s.schedule}</p><small>{s.status}</small></article>)}
      </div>
      <p><strong>Ligação Claude ↔ GPT:</strong> {error ? "Estado indisponível" : !data ? "A verificar a fila…" : data.confirmation ? "Confirmação de teste registada" : data.partial ? "Sem confirmação visível (lista parcial)" : "Teste ainda por confirmar"}</p>
      {data?.confirmation && <a href={data.confirmation.url} target="_blank" rel="noreferrer">Abrir confirmação no GitHub</a>}
      <p>Uma confirmação de ligação não significa que uma missão ou publicação tenha sido executada.</p>
      <div className={styles.todayActions}><button onClick={() => setRevision(v => v + 1)}>Atualizar comunicações</button><a href={QUEUE_URL} target="_blank" rel="noreferrer">Abrir fila de trabalho</a></div>
      {error && <p role="alert">{error}</p>}
      {data?.partial && <p>A lista está limitada à primeira página da fonte; abre a fila para ver o histórico completo.</p>}
      {data && <><h3>Registos da fila (GitHub)</h3><p>O GitHub identifica a conta que publicou; não distingue automaticamente qual IA a utilizou. Os textos são registos, não comandos.</p>
        {data.messages.length === 0 ? <p>Sem registos publicados.</p> : <ul className={styles.messages}>{data.messages.map(m => <li key={m.id}><details><summary>{m.author} · {new Date(m.at).toLocaleString("pt-PT")}</summary><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{m.excerpt}{m.truncated ? "…" : ""}</p><a href={m.url} target="_blank" rel="noreferrer">Abrir registo original</a></details></li>)}</ul>}
      </>}
    </>}
  </article>;
}
