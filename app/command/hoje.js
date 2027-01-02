"use client";
import { useEffect, useState } from "react";
import { porDecidir } from "../../lib/commandAprovacoes.mjs";
import Aviso from "./aviso.js";
import { pedir } from "./pedido.mjs";
import { urgentes } from "./urgente.mjs";
import styles from "./command.module.css";

const conta = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/** O que espera pelo dono. Só conta e encaminha: decide-se num único sítio, «Aprovações». */
function EsperaPorTi({ onAprovacoes }) {
  const [pecas, setPecas] = useState(null);
  const [missoes, setMissoes] = useState(null);
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const ler = (url, guardar) => pedir(url, null, { signal: controller.signal }).then(r => { if (!controller.signal.aborted) guardar(r); });
    ler("/api/command/aprovacoes", setPecas);
    ler("/api/command/decisions", setMissoes);
    return () => controller.abort();
  }, [versao]);
  const falha = [pecas, missoes].find(r => r && !r.ok);
  const nPecas = pecas?.ok ? porDecidir(pecas.dados.aprovacoes).length : 0;
  const nMissoes = missoes?.ok ? missoes.dados.decisions.length : 0;
  const lido = pecas?.ok && missoes?.ok;
  return <article className={styles.todayLead}>
    <h2>À espera da tua decisão</h2>
    {falha && <Aviso falha={{ ...falha, erro: `Não foi possível ler tudo. ${falha.erro}` }} />}
    {!pecas || !missoes ? <p role="status">A carregar…</p> : null}
    {nPecas > 0 && <p><strong>{conta(nPecas, "peça para aprovar", "peças para aprovar")}</strong></p>}
    {nMissoes > 0 && <p><strong>{conta(nMissoes, "missão das IAs para decidir", "missões das IAs para decidir")}{missoes.dados.partial && " (lista parcial)"}</strong></p>}
    {lido && !nPecas && !nMissoes && <p>{missoes.dados.partial ? "Nada visível; a lista está incompleta." : "Nada à tua espera."}</p>}
    <div className={styles.todayActions}>
      <button onClick={onAprovacoes}>{nPecas + nMissoes ? "Ver e decidir" : "Abrir Aprovações"}</button>
      <button onClick={() => { setPecas(null); setMissoes(null); setVersao(v => v + 1); }}>Atualizar</button>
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
