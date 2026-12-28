"use client";
import styles from "./command.module.css";

export default function Acessos({ links }) {
  if (!links?.length) return null;
  return <div className={styles.acessos}>
    {links.map(l => <a key={l.url} href={l.url} target="_blank" rel="noreferrer">{l.nome}</a>)}
  </div>;
}
