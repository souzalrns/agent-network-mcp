"use client";
import { useEffect, useState } from "react";
import styles from "./command.module.css";
import Aviso from "./aviso.js";
import { pedir } from "./pedido.mjs";
import { descreverExecucao } from "./execucao.mjs";

// Interruptores de /api/command/pausa. Usar com key={project}: cada projeto tem o seu estado.
export default function ExecutionControl({ preview, project = "", projectName, available, onChange }) {
  const [estado, setEstado] = useState(null);
  const [carregado, setCarregado] = useState(false);
  const [versao, setVersao] = useState(0);
  const [aLigar, setALigar] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const [falha, setFalha] = useState(null);
  const [falhaLeitura, setFalhaLeitura] = useState(null);
  const [sucesso, setSucesso] = useState("");

  useEffect(() => {
    if (preview) return;
    const controller = new AbortController();
    pedir(`/api/command/pausa${project ? `?project=${encodeURIComponent(project)}` : ""}`, null, { signal: controller.signal }).then(r => {
      if (controller.signal.aborted) return;
      setEstado(r.ok ? r.dados : null);
      setFalhaLeitura(r.ok ? null : r);
      setCarregado(true);
    });
    return () => controller.abort();
  }, [preview, project, versao]);

  async function mudar(ligada, alvo) {
    setOcupado(true);
    setFalha(null);
    setSucesso("");
    setALigar(null);
    const r = await pedir("/api/command/pausa", alvo ? { ligada, project: alvo } : { ligada });
    if (r.ok) {
      const onde = alvo ? "neste projeto" : "no geral";
      setSucesso(ligada ? `Interruptor ligado ${onde}. Nenhuma IA foi iniciada por este botão.` : `Parada confirmada ${onde}. ${r.dados.aviso ?? ""}`);
    } else setFalha(ligada ? r : { ...r, erro: `Parada não confirmada. ${r.erro}` });
    // O estado mostrado vem sempre de uma leitura nova, nunca do botão carregado.
    setEstado(null);
    setCarregado(false);
    setVersao(v => v + 1);
    setOcupado(false);
    onChange?.();
  }

  if (preview) return <article><h2>Execução pelas IAs</h2><p>Desligada na demonstração. Entra para ver e mudar os interruptores.</p></article>;
  const { titulo, nota } = carregado ? descreverExecucao(estado, project, available) : { titulo: "A verificar…", nota: "" };
  const linhas = [
    { alvo: "", nome: "Geral (todos os projetos)", ligada: project ? estado?.geral : estado?.ligada },
    ...(project ? [{ alvo: project, nome: `Só ${projectName || project}`, ligada: estado?.projeto }] : []),
  ];
  return <article aria-busy={ocupado}>
    <h2>Execução pelas IAs</h2>
    <p role="status"><strong className={styles.estado}>{titulo}</strong>{nota}</p>
    <Aviso falha={falha} />
    {falhaLeitura && <Aviso falha={falhaLeitura} />}
    {sucesso && <p role="status" className={styles.sucesso}>{sucesso}</p>}
    <ul className={styles.interruptores}>{linhas.map(({ alvo, nome, ligada }) => <li key={alvo || "geral"}>
      <span>{nome}<small>{!estado ? "Por confirmar" : ligada ? "Ligado" : "Parado"}</small></span>
      <span className={styles.botoes}>
        {/* Parar está sempre disponível, mesmo sem se conhecer o estado. */}
        <button className={styles.parar} disabled={ocupado} onClick={() => mudar(false, alvo)}>{alvo ? "Parar projeto" : "Parar tudo"}</button>
        {estado && !ligada && <button disabled={ocupado} onClick={() => setALigar(alvo)}>Ligar…</button>}
      </span>
      {aLigar === alvo && estado && <div className={styles.confirmar} role="group" aria-label="Confirmar ligação">
        <p>Ao ligar, os workers registados passam a poder assumir missões que já estejam na fila {alvo ? "deste projeto" : "dos projetos ligados"}, usando a quota deles. Só ligues com o custo adicional zero confirmado.</p>
        <button disabled={ocupado} onClick={() => mudar(true, alvo)}>Confirmo: ligar</button>
        <button disabled={ocupado} onClick={() => setALigar(null)}>Cancelar</button>
      </div>}
    </li>)}</ul>
    <p>Parar recusa novas reservas e entregas. Não mata um processo de IA que já tenha começado: esse termina na máquina onde corre e o resultado é recusado.</p>
    <button disabled={ocupado} onClick={() => { setFalha(null); setSucesso(""); setVersao(v => v + 1); }}>Atualizar estado</button>
  </article>;
}
