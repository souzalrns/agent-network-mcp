"use client";
import { useEffect, useState } from "react";
import Aviso from "./aviso.js";
import { pedir } from "./pedido.mjs";
import { urgentes } from "./urgente.mjs";
import styles from "./command.module.css";

const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** O que espera pelo dono. Só conta e encaminha: decide-se num único sítio, «Aprovações». */
function EsperaPorTi({ onAprovacoes }) {
  const [missoes, setMissoes] = useState(null);
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    pedir("/api/command/decisions", null, { signal: controller.signal }).then(r => { if (!controller.signal.aborted) setMissoes(r); });
    return () => controller.abort();
  }, [versao]);
  const dados = missoes?.ok ? missoes.dados : null;
  const n = dados?.decisions.length ?? 0;
  return <article className={styles.todayLead}>
    <h2>À espera da tua decisão</h2>
    {!missoes && <p role="status">A carregar…</p>}
    <Aviso falha={missoes && !missoes.ok ? missoes : null} />
    {n > 0 && <p><strong>{conta(n, "missão das IAs para decidir", "missões das IAs para decidir")}{dados.partial && " (lista parcial)"}</strong></p>}
    {dados && !n && <p>{dados.partial ? "Nada visível; a lista está incompleta." : "Nada à tua espera."}</p>}
    <div className={styles.todayActions}>
      <button onClick={onAprovacoes}>{n ? "Ver e decidir" : "Abrir Aprovações"}</button>
      <button onClick={() => { setMissoes(null); setVersao(v => v + 1); }}>Atualizar</button>
    </div>
  </article>;
}

function Urgente({ inventory, onReload, onProject }) {
  const { dados, falha } = inventory ?? {};
  const lista = urgentes(dados?.itens);
  return <article>
    <h2>Mais urgente em cada projeto{lista.length > 0 && ` (${lista.length})`}</h2>
    {!inventory && <p role="status">A carregar…</p>}
    {falha && <><Aviso falha={{ ...falha, erro: `Pendências indisponíveis. ${falha.erro}` }} /><button onClick={onReload}>Tentar outra vez</button></>}
    {dados && !dados.completo && <p role="alert"><strong>Dados parciais.</strong> Pode haver mais do que o mostrado.</p>}
    {dados && !lista.length && <p>Nenhuma tarefa de prioridade alta em aberto.</p>}
    <ul className={styles.tarefas}>{lista.map(({ id, nome, tarefa, altas }) => <li key={id}>
      <strong>{nome}</strong><p>{tarefa.titulo}</p>
      {tarefa.bloqueada && <small className={styles.bloqueio}>Bloqueada: {tarefa.bloqueio || "depende de terceiros"}</small>}
      {altas > 1 && <small>E mais {conta(altas - 1, "de prioridade alta", "de prioridade alta")}</small>}
      <button onClick={() => onProject(id)}>Abrir projeto</button>
    </li>)}</ul>
  </article>;
}

export default function Hoje({ preview, inventory, onReload, onAprovacoes, onProject }) {
  if (preview) return <article className={styles.todayLead}><h2>À espera da tua decisão</h2><p>Entra para ver as decisões e pendências reais. A demonstração não consulta dados privados.</p></article>;
  return <div className={styles.today}><EsperaPorTi onAprovacoes={onAprovacoes} /><Urgente inventory={inventory} onReload={onReload} onProject={onProject} /></div>;
}
