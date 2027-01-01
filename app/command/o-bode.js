"use client";
import { AREAS_REDACAO } from "../../lib/commandAreasRedacao.mjs";
import styles from "./command.module.css";

// Todas as áreas da redação, já com sessão de direção.
export default function RedacaoOBode() {
  return <article className={styles.acessosCard}>
    <h2>Redação do jornal</h2>
    <p>Entras já com a tua conta de direção, sem palavra-passe. Aqui aprovas, editas e publicas.</p>
    <form className={styles.acessos} action="/api/command/redacao" method="post" target="_blank">
      {AREAS_REDACAO.map(([nome, caminho]) => <button key={caminho} name="para" value={caminho}>{nome}</button>)}
    </form>
  </article>;
}
