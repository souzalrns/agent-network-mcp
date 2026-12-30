"use client";
import { useEffect, useState } from "react";
import styles from "./command.module.css";
import Aviso from "./aviso.js";
import { pedir } from "./pedido.mjs";
import { MissionActions, MissionDetails } from "./mission-view.js";

const feito = {
  queue: "Missão autorizada e colocada na fila. Ainda não foi executada.",
  complete: "Entrega registada.", block: "Missão rejeitada e bloqueada.",
};

export default function DecisionsToday({ preview, onProject, onChange }) {
  const [data, setData] = useState(null);
  const [falha, setFalha] = useState(null);
  const [falhaAcao, setFalhaAcao] = useState(null);
  const [sucesso, setSucesso] = useState("");
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(null);
  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    pedir("/api/command/decisions", null, { signal: controller.signal }).then(r => {
      if (controller.signal.aborted) return;
      setData(r.ok ? r.dados : null);
      setFalha(r.ok ? null : r);
    });
    return () => controller.abort();
  }, [preview, version]);

  async function decide(d, input) {
    if (busy) return;
    setBusy(d.id);
    setFalhaAcao(null);
    setSucesso("");
    const r = await pedir("/api/command", { project: d.project, ...input });
    if (r.ok) setSucesso(`${d.objective.slice(0, 80)}: ${feito[input.type]}`);
    else setFalhaAcao(r);
    // Relê sempre: em conflito ou dúvida, mostra o estado real e não o que se tentou.
    setVersion(v => v + 1);
    setBusy(null);
    onChange?.();
  }

  return <article className={styles.todayLead}>
    <h2>Decisões que aguardam por ti</h2>
    {preview ? <p>Entra para ver as missões reais de todos os projetos. A demonstração não consulta decisões privadas.</p> : <>
      <p>Missões por autorizar e entregas já fiscalizadas à espera do teu registo, em todos os projetos.</p>
      <button disabled={busy !== null} onClick={() => { setFalhaAcao(null); setSucesso(""); setVersion(v => v + 1); }}>Atualizar decisões</button>
      <Aviso falha={falhaAcao} />
      <Aviso falha={falha} />
      {sucesso && <p role="status" className={styles.sucesso}>{sucesso}</p>}
      {!data && !falha && <p role="status">A carregar…</p>}
      {data && <>
        <p><strong>{data.decisions.length} {data.partial ? "visíveis (lista parcial)" : data.decisions.length === 1 ? "decisão pendente" : "decisões pendentes"}</strong></p>
        {data.decisions.length === 0 && <p>{data.partial ? "Não há decisões visíveis; podem existir outras." : "Nada à tua espera."}</p>}
        <ul className={styles.decisoes}>{data.decisions.map(d => <li key={`${d.id}-${d.revision}`}>
          <details>
            <summary>{d.objective}<small>{d.projectName} · {d.status === "draft" ? "Por autorizar" : "Entrega por registar"}</small></summary>
            <MissionDetails mission={d} truncated={d.artifactTruncated} />
            {d.additionalBudget === 0 && <p>Orçamento adicional: 0 €.</p>}
            <MissionActions id={d.id} revision={d.revision} mission={d} available={d.executionAvailable} busy={busy !== null} onWrite={input => decide(d, input)} />
            <button onClick={() => onProject(d.project, d.id)}>Abrir missão no projeto</button>
          </details>
        </li>)}</ul>
        {data.partial && <p>A consulta parou no limite de segurança. Trata estas e atualiza; não é uma contagem total.</p>}
      </>}
    </>}
  </article>;
}
