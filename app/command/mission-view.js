"use client";
import { useState } from "react";
import styles from "./command.module.css";

export const statusLabels = {
  draft: "Rascunho", queued: "Na fila", running: "Em execução", review: "Em revisão",
  correction: "Em correção", validated: "Validada", completed: "Entregue", blocked: "Bloqueada",
};
const quando = at => new Date(at).toLocaleString("pt-PT");

// Uma missão "em execução" só o está de facto enquanto a reserva não expirar.
function reserva(mission) {
  if (!mission.lease) return null;
  const fim = quando(mission.lease.expiresAt);
  return mission.lease.expiresAt > Date.now() ? `Reservada por uma IA até ${fim}.` : `A reserva expirou em ${fim}. Sem prova de trabalho em curso; será retomada na próxima consulta de um worker.`;
}

export function MissionDetails({ mission, truncated }) {
  const { review } = mission;
  return <>
    <h3>Critérios de aceitação</h3>
    <ul>{mission.criteria.map((criterion, index) => <li key={index}>{criterion}</li>)}</ul>
    {mission.executor && <p>Executor · {mission.executor}</p>}
    {reserva(mission) && <p>{reserva(mission)}</p>}
    {mission.artifact && <><h3>Entrega</h3><p>{mission.artifact}{truncated && "…"}</p>
      {truncated && <p><strong>Texto cortado.</strong> Abre a missão no projeto para ler a entrega completa e volta aqui para decidir.</p>}</>}
    {review && <>
      <h3>Fiscalização</h3>
      <p>Fiscalizador · {review.provider}</p>
      <p>Conformidade {review.conformity ? "SIM" : "NÃO"} · Qualidade {review.quality ? "SIM" : "NÃO"}</p>
      <ul>{review.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul>
    </>}
    {mission.proof && <p>Prova de entrega · {mission.proof}</p>}
    {mission.reason && <p>Motivo · {mission.reason}</p>}
    {mission.history?.length > 0 && <details><summary>Histórico</summary><ul>
      {mission.history.map((item, index) => <li key={index}>
        <time dateTime={item.at}>{quando(item.at)}</time> · {item.actor === "dashboard" ? "painel" : item.actor} · {statusLabels[item.status]}
      </li>)}
    </ul></details>}
  </>;
}

const textos = {
  draft: ["Rejeitar", "Rejeitar bloqueia a missão. Não há forma de a reabrir: cria-se outra."],
  validated: ["Rejeitar entrega", "Rejeitar bloqueia a missão, mesmo já validada pelo fiscalizador. Não há forma de a reabrir."],
};

// As únicas ações humanas que o servidor aceita: autorizar, registar entrega e bloquear.
// Fiscalizar não está aqui: é sempre de um fornecedor diferente do executor.
export function MissionActions({ id, revision, mission, available, busy, onWrite, onDecidir }) {
  const [ultima, setUltima] = useState("");
  const { status } = mission;
  // Fora de «Aprovações» não se decide: encaminha-se para lá.
  if (onDecidir && ["draft", "validated"].includes(status)) return <div className={styles.acoes}><p>{status === "draft" ? "À espera da tua autorização." : "Entrega à espera do teu registo."}</p><button onClick={onDecidir}>Decidir em Aprovações</button></div>;
  if (["blocked", "completed"].includes(status)) return null;
  const [rejeitar, aviso] = textos[status] ?? ["Bloquear missão", "Bloquear é definitivo. Um processo de IA já em curso não é interrompido, mas a entrega dele é recusada."];
  const enviar = (type, extra) => { setUltima(type); return onWrite({ type, missionId: id, revision, ...extra }); };
  return <div className={styles.acoes}>
    {status === "draft" && <>
      <p>Autorizar só coloca a missão na fila. Executar depende dos interruptores e de um worker ligado.</p>
      {mission.additionalBudget !== 0 && <p><strong>O orçamento adicional não está confirmado a zero: não é possível autorizar.</strong></p>}
      {!available && <p><strong>Falta um executor e um fiscalizador de fornecedores diferentes neste projeto: não é possível autorizar.</strong></p>}
      <button className={styles.principal} disabled={busy || !available || mission.additionalBudget !== 0} onClick={() => enviar("queue")}>
        {busy && ultima === "queue" ? "A autorizar…" : "Autorizar e colocar na fila"}</button>
    </>}
    {status === "validated" && <form className={styles.form} onSubmit={event => {
      event.preventDefault();
      enviar("complete", { proof: new FormData(event.currentTarget).get("proof") });
    }}>
      <label>Prova de entrega (link ou referência)<textarea name="proof" required maxLength={4000} /></label>
      <button className={styles.principal} disabled={busy}>Aprovar e registar entrega</button>
    </form>}
    <details>
      <summary>{rejeitar}</summary>
      <form className={styles.form} onSubmit={event => {
        event.preventDefault();
        enviar("block", { reason: new FormData(event.currentTarget).get("reason") });
      }}>
        <p>{aviso}</p>
        <label>Motivo<textarea name="reason" required maxLength={1000} /></label>
        <button disabled={busy}>Confirmar: {rejeitar.toLowerCase()}</button>
      </form>
    </details>
  </div>;
}
