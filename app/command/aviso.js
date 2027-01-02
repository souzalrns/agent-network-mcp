"use client";
import styles from "./command.module.css";

export default function Aviso({ falha }) {
  if (!falha) return null;
  return <div role="alert" className={styles.alerta}>{falha.erro}
    {falha.status === 401 && <> <button onClick={() => window.location.reload()}>Entrar de novo</button></>}
  </div>;
}
