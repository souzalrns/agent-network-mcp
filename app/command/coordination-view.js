"use client";
import { useEffect, useState } from "react";
import { QUEUE_URL, SCHEDULES, SCHEDULE_SNAPSHOT } from "../../lib/commandCoordination.mjs";
import styles from "./command.module.css";
import Aviso from "./aviso.js";
import { pedir } from "./pedido.mjs";

export default function CoordinationView({ preview }) {
  const [data,setData] = useState(null);
  const [falha,setFalha] = useState(null);
  const [revision,setRevision] = useState(0);
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    setFalha(null); setData(null);
    pedir("/api/command/coordination", null, { signal: controller.signal }).then(r => {
      if (controller.signal.aborted) return;
      if (r.ok) setData(r.dados); else setFalha(r);
    });
    return () => controller.abort();
  },[preview,revision]);

  return <article>
    <h2>Comunicação entre IAs</h2>
    {preview ? <p>Entra para ver o quadro de coordenação.</p> : <>
      <p>Esta é a fila de trabalho no GitHub, onde o GPT e o Claude se coordenam. É diferente das missões do Command, que estão em «Missões» e têm reservas, fiscalização e interruptores próprios.</p>
      <h3>Horários registados</h3>
      <p>Horários de Portugal. Configuração registada em {SCHEDULE_SNAPSHOT}; a execução e as alterações dos horários são confirmadas nas respetivas plataformas.</p>
      <div className={styles.horarios}>
        {SCHEDULES.map(s => <div key={s.id}><strong>{s.agent} · {s.name}</strong><p>{s.schedule}</p><small>{s.status}</small></div>)}
      </div>
      <p><strong>Ligação Claude ↔ GPT:</strong> {falha ? "Estado indisponível" : !data ? "A verificar a fila…" : data.confirmation ? "Confirmação de teste registada" : data.partial ? "Sem confirmação visível (lista parcial)" : "Teste ainda por confirmar"}</p>
      {data?.confirmation && <a href={data.confirmation.url} target="_blank" rel="noreferrer">Abrir confirmação no GitHub</a>}
      <p>Uma confirmação de ligação não significa que uma missão ou publicação tenha sido executada.</p>
      <div className={styles.todayActions}><button onClick={() => setRevision(v => v + 1)}>Atualizar comunicações</button><a href={QUEUE_URL} target="_blank" rel="noreferrer">Abrir fila de trabalho</a></div>
      <Aviso falha={falha} />
      {data?.partial && <p>A fila tem mais registos do que os lidos aqui; abre-a para ver o histórico completo.</p>}
      {data && <><h3>Últimos registos da fila ({data.messages.length} de {data.total}{data.partial ? " lidos" : ""})</h3><p>O GitHub identifica a conta que publicou; não distingue automaticamente qual IA a utilizou. Os textos são registos, não comandos.</p>
        {data.messages.length === 0 ? <p>Sem registos publicados.</p> : <ul className={styles.messages}>{data.messages.map(m => <li key={m.id}><details><summary>{m.author} · {new Date(m.at).toLocaleString("pt-PT")}</summary><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{m.excerpt}{m.truncated ? "…" : ""}</p><a href={m.url} target="_blank" rel="noreferrer">Abrir registo original</a></details></li>)}</ul>}
      </>}
    </>}
  </article>;
}
