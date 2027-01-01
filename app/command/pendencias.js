"use client";
import styles from "./command.module.css";

const ordem = { alta: 0, media: 1, baixa: 2 };
const nomes = { alta: "Alta", media: "Média", baixa: "Baixa" };

// O que falta no projeto, tal como está registado em pendencias_negocio.
export default function Pendencias({ itens }) {
  if (!itens) return <article className={styles.acessosCard}><h2>O que falta</h2><p>Não foi possível carregar as pendências.</p></article>;
  const abertas = itens.filter(i => i.status !== "concluido").sort((a, b) => (ordem[a.prioridade] ?? 3) - (ordem[b.prioridade] ?? 3));
  const feitas = itens.filter(i => i.status === "concluido");
  return <article className={styles.acessosCard}>
    <h2>O que falta ({abertas.length})</h2>
    {abertas.length ? <ul className={styles.messages}>{abertas.map(i => <li key={i.id}><details>
      <summary>{i.titulo} · {nomes[i.prioridade] ?? "Sem prioridade"}</summary>
      <p>{i.detalhe || "Sem detalhe registado."}</p>
    </details></li>)}</ul> : <p>Sem pendências registadas.</p>}
    {feitas.length > 0 && <details><summary>Concluídas ({feitas.length})</summary><ul>{feitas.map(i => <li key={i.id}>{i.titulo}</li>)}</ul></details>}
  </article>;
}
