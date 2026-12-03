"use client";
import { useEffect, useState } from "react";
import styles from "./command.module.css";

const sections = ["Direção","Gabinete","Negócios","Projetos","Missões","Comunicação","Autorizações","Equipas (IA)","Conhecimento","Auditoria","Recursos e custos"];
const tabs = ["Visão geral","Missões","Execução (IA)","Ficheiros","Resultados","Histórico","Configurações"];
const stages = ["Planeamento","Execução","Revisão independente","Correções","Validação final","Entrega"];
export default function Command() {
  const [section,setSection]=useState("Projetos");
  const [tab,setTab]=useState("Visão geral");
  const [catalog, setCatalog] = useState({ projects: [] });
  const [project, setProject] = useState("");
  const [workspace, setWorkspace] = useState(null);
  const [revision, setRevision] = useState(0);
  const [draftOpen, setDraftOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [writeError, setWriteError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/command", { signal: controller.signal });
        const data = await response.json();
        if (!controller.signal.aborted) setCatalog(data);
      } catch {
        if (!controller.signal.aborted) setCatalog({ error: "Não foi possível carregar os projetos." });
      }
    }
    load();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!project) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/command?project=${encodeURIComponent(project)}`, { signal: controller.signal });
        const data = await response.json();
        if (!controller.signal.aborted) setWorkspace(data);
      } catch {
        if (!controller.signal.aborted) setWorkspace({ error: "Não foi possível carregar o projeto." });
      }
    }
    load();
    return () => controller.abort();
  }, [project, revision]);

  async function save(event, type) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const input = type === "draft"
      ? { objective: fields.get("objective"), criteria: fields.get("criteria").split("\n").map(line => line.trim()).filter(Boolean) }
      : { body: fields.get("body") };
    setSaving(true);
    setWriteError("");
    try {
      const response = await fetch("/api/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, project, ...input }),
      });
      const result = await response.json();
      if (!response.ok) {
        setWriteError(result.error || "Não foi possível guardar.");
        return;
      }
      form.reset();
      if (type === "draft") setDraftOpen(false);
      setRevision(value => value + 1);
    } catch {
      setWriteError("Não foi possível confirmar a gravação. Atualiza antes de tentar novamente.");
    } finally {
      setSaving(false);
    }
  }

  const selected = catalog.projects?.find(item => String(item.id) === project);
  const missions = workspace?.missions;
  const messages = workspace?.messages;
  const missionList = <article><h2>Missões recentes</h2>{missions?.length
    ? <ul>{missions.map(({ id, mission }) => <li key={id}>{mission.objective} · {mission.status === "draft" ? "Rascunho" : mission.status}</li>)}</ul>
    : <p>{missions ? "Ainda não há missões neste projeto." : "Sem missões carregadas."}</p>}</article>;

  return <div className={styles.shell}>
    <aside className={styles.sidebar}><div className={styles.brand}><span>◉</span><div>LRNS Command<small>Sala de Direção</small></div></div>
      <nav aria-label="Menu principal">{sections.map(s=><button key={s} aria-current={section===s?"page":undefined} onClick={()=>setSection(s)}>{s}</button>)}</nav>
      <footer>Sala de Direção</footer>
    </aside>
    <main className={styles.main}>
      <div className={styles.top}><span>LRNS Command / {section}</span><a href="/dashboard">Painel</a></div>
      <header className={styles.heading}><div><p>Área de trabalho</p><h1>{section}</h1><p>Gestão centralizada dos negócios e das equipas de IA</p></div><button disabled={!missions || saving} onClick={() => { setWriteError(""); setDraftOpen(value => !value); }}>+ Nova missão</button></header>
      {(catalog.error || workspace?.error || writeError) && <div role="alert" className={styles.notice}>{writeError || workspace?.error || catalog.error}</div>}
      {catalog.projects?.length > 0 && <label className={styles.field}>Projeto
        <select value={project} disabled={saving} onChange={event => {
          setWorkspace(null);
          setWriteError("");
          setProject(event.target.value);
        }}>
          <option value="">Seleciona um projeto</option>
          {catalog.projects.map(item => <option key={item.id} value={item.id}>{item.name || item.id}</option>)}
        </select>
      </label>}
      {project && !workspace && <p role="status">A carregar o projeto…</p>}
      {draftOpen && missions && <article><h2>Nova missão</h2>
        <form className={styles.form} onSubmit={event => save(event, "draft")}>
          <label>Objetivo<textarea name="objective" required maxLength={4000} /></label>
          <label>Critérios de aceitação, um por linha<textarea name="criteria" required maxLength={10020} /></label>
          <button disabled={saving}>Guardar rascunho</button>
        </form>
      </article>}
      {section==="Projetos"?<>
        <nav className={styles.tabs} aria-label="Áreas do projeto">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</nav>
        {tab==="Visão geral"?<>
          <div className={styles.metrics}>{["Progresso do projeto","Missões ativas","Concluídas","Em revisão","Aguardam decisão"].map(t=><article key={t}><h2>{t}</h2><strong>—</strong><small>Sem dados ligados</small></article>)}</div>
          <div className={styles.columns}>
            <div><article><h2>Resumo executivo</h2><p>{selected ? selected.name || selected.id : "Seleciona um projeto."}</p><dl>{["Responsável","Prazo","Prioridade","Orçamento autorizado","Autonomia"].map(t=><div key={t}><dt>{t}</dt><dd>—</dd></div>)}</dl></article><article><h2>Entregas recentes</h2><p>Sem entregas carregadas.</p></article></div>
            <div><article><h2>Pipeline de execução</h2><ol className={styles.pipeline}>{stages.map((s,i)=><li key={s}><span>{i+1}</span>{s}</li>)}</ol></article><article><h2>Execução pelas IAs</h2><p>Executor e fiscalizador serão apresentados a partir do estado real da missão.</p><dl><div><dt>Executor</dt><dd>—</dd></div><div><dt>Fiscalizador</dt><dd>—</dd></div></dl></article><article><h2>Evolução do projeto</h2><p>Sem histórico de progresso disponível.</p></article></div>
            <div><article><h2>Próximas ações</h2><p>Sem tarefas carregadas.</p></article><article><h2>Decisões pendentes</h2><p>Sem dados de autorizações disponíveis.</p><button disabled>Aprovar</button></article><article><h2>Indicadores do projeto</h2><p>Os indicadores serão calculados com base em evidências reais.</p></article></div>
          </div>
        </>:tab==="Missões"?missionList:<article><h2>{tab}</h2><p>Sem dados disponíveis nesta área.</p></article>}
      </>:section==="Missões"?missionList:section==="Comunicação"?<article>
        <h2>Comunicação do projeto</h2>
        {messages ? <>
          <form className={styles.form} onSubmit={event => save(event, "message")}>
            <label>Mensagem<textarea name="body" required maxLength={4000} /></label>
            <button disabled={saving}>Publicar mensagem</button>
          </form>
          {messages.length > 0 ? <ul className={styles.messages}>{messages.map(message => <li key={message.id}>
            <p>{message.body}</p><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString("pt-PT")}</time>
          </li>)}</ul> : <p>Ainda não há mensagens.</p>}
        </> : <p>Seleciona um projeto para consultar as mensagens.</p>}
      </article>:<article><h2>{section}</h2><p>Área prevista na navegação. Funcionalidade ainda não implementada.</p></article>}
    </main>
  </div>;
}
