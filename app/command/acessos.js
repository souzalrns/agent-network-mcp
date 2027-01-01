"use client";
import styles from "./command.module.css";

export default function Acessos({ links }) {
  if (!links?.length) return null;
  return <div className={styles.acessos}>
    {links.map(l => l.url.endsWith("/redacao/entrar")
      // a redação abre já com sessão (lib/commandBilhetes.mjs), em vez de pedir a palavra-passe
      ? <form key={l.url} action="/api/command/redacao" method="post" target="_blank"><button>{l.nome}</button></form>
      : <a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.nome}</a>)}
  </div>;
}
