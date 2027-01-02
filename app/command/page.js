"use client";
import { useEffect, useRef, useState } from "react";
import styles from "./command.module.css";
import { missionFilters, filterMissions } from "./mission-filters.mjs";
import { Today, Portfolio } from "./portfolio-view.js";
import { groupProjects } from "./portfolio.mjs";
import CommandLogin from "./login-view.js";
import Acessos from "./acessos.js";
import RedacaoOBode from "./o-bode.js";
import Chaves from "./chaves.js";
import Aprovacoes, { AvisoAprovacoes } from "./aprovacoes.js";
import Pendencias from "./pendencias.js";
import TodosOsAcessos from "./acessos-view.js";
import { previewCatalog, previewProject, previewWorkspace, shouldShowPreview } from "./preview.mjs";

const sections = ["Hoje","Acessos","Aprovações","Chaves","Portfólio","Projetos","Direção","Gabinete","Negócios","Missões","Comunicação","Autorizações","Equipas (IA)","Conhecimento","Auditoria","Recursos e custos"];
const tabs = ["Visão geral","Missões","Execução (IA)","Ficheiros","Resultados","Histórico","Configurações"];
const stages = ["Planeamento","Execução","Revisão independente","Correções","Validação final","Entrega"];
const statusLabels = {
  draft: "Rascunho", queued: "Na fila", running: "Em execução", review: "Em revisão",
  correction: "Em correção", validated: "Validada", completed: "Entregue", blocked: "Bloqueada",
};

export default function Command() {
  const [section,setSection]=useState("Hoje");
  const [tab,setTab]=useState("Visão geral");
  const [missionFilter, setMissionFilter] = useState(null);
  const missionHeading = useRef(null);

  function openMissionFilter(id) {
    setMissionFilter(id);
    setSection("Projetos");
    setTab("Missões");
  }

  useEffect(() => {
    if (section === "Projetos" && tab === "Missões" && missionFilter) {
      missionHeading.current?.focus();
      missionHeading.current?.scrollIntoView({ block: "start" });
    }
  }, [section, tab, missionFilter]);
  const [preview, setPreview] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [loadingAccess, setLoadingAccess] = useState(true);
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
        if (shouldShowPreview(response.status)) {
          if (!controller.signal.aborted) {
            setPreview(true);
            setShowLogin(true);
            setCatalog(previewCatalog);
            setProject(previewProject.id);
            setWorkspace(previewWorkspace);
          }
          return;
        }
        const data = await response.json();
        if (!controller.signal.aborted) setCatalog(data);
      } catch {
        if (!controller.signal.aborted) setCatalog({ error: "Não foi possível carregar os projetos." });
      } finally {
        if (!controller.signal.aborted) setLoadingAccess(false);
      }
    }
    load();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!project) return;
    if (preview) { setWorkspace(previewWorkspace); return; }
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
  }, [project, revision, preview]);

  async function save(event, type) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const input = type === "draft"
      ? { objective: fields.get("objective"), criteria: fields.get("criteria").split("\n").map(line => line.trim()).filter(Boolean) }
      : { body: fields.get("body") };
    if (await write({ type, ...input })) {
      form.reset();
      if (type === "draft") setDraftOpen(false);
    }
  }

  async function write(input) {
    if (preview) return false;
    setSaving(true);
    setWriteError("");
    try {
      const response = await fetch("/api/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ project, ...input }),
      });
      const result = await response.json();
      if (!response.ok) {
        setWriteError(result.error || "Não foi possível guardar.");
        if (response.status === 409) setRevision(value => value + 1);
        return false;
      }
      setRevision(value => value + 1);
      return true;
    } catch {
      setWriteError("Não foi possível confirmar a gravação. Atualiza antes de tentar novamente.");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    setWriteError("");
    const response = await fetch("/api/dashboard/logout", { method: "POST", cache: "no-store" }).catch(() => null);
    if (response?.ok) window.location.reload();
    else setWriteError("Não foi possível terminar a sessão. Tente novamente.");
  }

  const isOverview = section === "Hoje" || section === "Aprovações" || section === "Acessos" || section === "Chaves" || section === "Portfólio" || section === "Negócios";
  function openProject(id) {
    setMissionFilter(null);
    setTab("Visão geral");
    setSection("Projetos");
    window.scrollTo(0, 0);
    if (id && id !== project) {
      setWorkspace(null);
      setProject(id);
    }
  }
  const selected = catalog.projects?.find(item => String(item.id) === project);
  const missions = workspace?.missions;
  const messages = workspace?.messages;
  const selectedFilter = section === "Projetos" && tab === "Missões" ? missionFilters.find(item => item.id === missionFilter) : null;
  const visibleMissions = section === "Autorizações" ? filterMissions(missions, "draft")
    : section === "Auditoria" ? missions?.filter(({ mission }) => mission.history?.length)
    : filterMissions(missions, selectedFilter?.id);
  const missionList = <article>
    <div className={styles.missionListHeader}>
      <h2 ref={missionHeading} tabIndex={-1}>{selectedFilter?.label ?? (section === "Autorizações" ? "Missões por autorizar" : section === "Auditoria" ? "Histórico de missões" : "Missões recentes")}{visibleMissions && ` (${visibleMissions.length})`}</h2>
      {selectedFilter && <button onClick={() => { setMissionFilter(null); setTab("Visão geral"); }}>← Voltar à visão geral</button>}
    </div>
    {section === "Projetos" && tab === "Missões" && <nav className={styles.missionFilters} aria-label="Filtrar missões">
      <button aria-pressed={!selectedFilter} onClick={() => setMissionFilter(null)}>Todas</button>
      {missionFilters.map(filter => <button key={filter.id} aria-pressed={selectedFilter?.id === filter.id} onClick={() => setMissionFilter(filter.id)}>{filter.label}</button>)}
    </nav>}
    {missions && <button disabled={saving} onClick={() => setRevision(value => value + 1)}>Atualizar</button>}
    {visibleMissions?.length ? <ul className={styles.messages}>{visibleMissions.map(({ id, mission, revision }) => (
      <li key={`${selectedFilter?.id ?? "all"}-${id}`}><details open={selectedFilter && visibleMissions.length === 1 ? true : undefined}>
        <summary>{mission.objective} · {statusLabels[mission.status] ?? mission.status}</summary>
        <ul>{mission.criteria.map((criterion, index) => <li key={index}>{criterion}</li>)}</ul>
        {mission.executor && <p>Executor · {mission.executor}</p>}
        {mission.artifact && <p>{mission.artifact}</p>}
        {mission.review && <>
          <p>Fiscalizador · {mission.review.provider}</p>
          <p>Conformidade {mission.review.conformity ? "SIM" : "NÃO"} · Qualidade {mission.review.quality ? "SIM" : "NÃO"}</p>
          <ul>{mission.review.evidence.map((item, index) => <li key={index}>{item}</li>)}</ul>
        </>}
        {mission.proof && <p>Prova de entrega · {mission.proof}</p>}
        {mission.reason && <p>{mission.reason}</p>}
        {mission.status === "draft" && <button disabled={preview || saving || !workspace.executionAvailable}
          onClick={() => write({ type: "queue", missionId: id, revision })}>Autorizar execução</button>}
        {!preview && mission.status === "draft" && !workspace.executionAvailable && <p>São necessários dois fornecedores autorizados para este projeto.</p>}
        {!preview && section !== "Auditoria" && mission.status === "validated" && <form className={styles.form} onSubmit={event => {
          event.preventDefault();
          write({ type: "complete", missionId: id, revision, proof: new FormData(event.currentTarget).get("proof") });
        }}>
          <label>Prova de entrega<textarea name="proof" required maxLength={4000} /></label>
          <button disabled={saving}>Registar entrega</button>
        </form>}
        {!preview && section === "Missões" && !["blocked", "completed"].includes(mission.status) && <details>
          <summary>Bloquear missão</summary>
          <form className={styles.form} onSubmit={event => {
            event.preventDefault();
            write({ type: "block", missionId: id, revision, reason: new FormData(event.currentTarget).get("reason") });
          }}>
            <label>Motivo<textarea name="reason" required maxLength={1000} /></label>
            <button disabled={saving}>Confirmar bloqueio</button>
          </form>
        </details>}
        {mission.history?.length > 0 && <details open={section === "Auditoria"}><summary>Histórico</summary><ul>
          {mission.history.map((item, index) => <li key={index}>
            <time dateTime={item.at}>{new Date(item.at).toLocaleString("pt-PT")}</time> · {item.actor} · {statusLabels[item.status]}
          </li>)}
        </ul></details>}
      </details></li>
    ))}</ul> : <p>{missions ? "Sem registos nesta vista." : "Sem missões carregadas."}</p>}
  </article>;

  if (loadingAccess) return <div className={styles.loginPage}><main className={styles.loginCard}><h1>LRNS Command</h1><p role="status">A verificar o acesso…</p></main></div>;
  if (showLogin) return <CommandLogin onDemo={() => setShowLogin(false)} onAuthenticated={() => window.location.reload()} />;
  return <div className={styles.shell}>
    <aside className={styles.sidebar}><div className={styles.brand}><span>◉</span><div>LRNS Command<small>Sala de Direção</small></div></div>
      <nav aria-label="Menu principal">{sections.map(s=><button key={s} aria-current={section===s?"page":undefined} onClick={()=>{setMissionFilter(null);setSection(s);}}>{s}</button>)}</nav>
      <footer>Sala de Direção</footer>
    </aside>
    <main className={styles.main}>
      <div className={styles.top}><span>LRNS Command / {section}</span>{preview ? <button className={styles.accessButton} onClick={() => setShowLogin(true)}>Entrar</button> : <span className={styles.topActions}><a href="/dashboard">Painel</a><button className={styles.accessButton} onClick={signOut}>Sair</button></span>}</div>
      <header className={styles.heading}><div><p>Área de trabalho</p><h1>{section}</h1><p>Gestão centralizada dos negócios e das equipas de IA</p></div>{!isOverview && <button disabled={preview || !missions || saving} onClick={() => { setWriteError(""); setDraftOpen(value => !value); }}>+ Nova missão</button>}</header>
      {preview && <div role="status" className={styles.notice}>Consulta sem login · plano e referências públicas. As missões de demonstração são fictícias; operações reais permanecem protegidas.</div>}
      {(catalog.error || workspace?.error || writeError) && <div role="alert" className={styles.notice}>{writeError || workspace?.error || catalog.error}</div>}
      {!isOverview && catalog.projects?.length > 0 && <label className={styles.field}>Projeto
        <select value={project} disabled={saving} onChange={event => {
          setWorkspace(null);
          setWriteError("");
          setProject(event.target.value);
        }}>
          <option value="">Seleciona um projeto</option>
          {groupProjects(catalog.projects).map(group => <optgroup key={group.title} label={group.title}>
            {group.projects.map(item => <option key={item.id} value={item.id}>{item.name || item.id}</option>)}
          </optgroup>)}
        </select>
      </label>}
      {!isOverview && project && !workspace && <p role="status">A carregar o projeto…</p>}
      {!isOverview && !preview && draftOpen && missions && <article><h2>Nova missão</h2>
        <form className={styles.form} onSubmit={event => save(event, "draft")}>
          <label>Objetivo<textarea name="objective" required maxLength={4000} /></label>
          <label>Critérios de aceitação, um por linha<textarea name="criteria" required maxLength={10020} /></label>
          <button disabled={saving}>Guardar rascunho</button>
        </form>
      </article>}
      {section === "Hoje" && <AvisoAprovacoes preview={preview} onAbrir={() => setSection("Aprovações")} />}
      {section === "Hoje" ? <Today preview={preview} onPortfolio={() => setSection("Portfólio")} onMissions={() => openProject()} />
        : section === "Aprovações" ? <Aprovacoes preview={preview} onLogin={() => setShowLogin(true)} />
        : section === "Acessos" ? <TodosOsAcessos projects={catalog.projects} links={catalog.links} preview={preview} catalogError={catalog.error} onLogin={() => setShowLogin(true)} />
        : section === "Chaves" ? <Chaves preview={preview} onLogin={() => setShowLogin(true)} />
        : (section === "Portfólio" || section === "Negócios") ? <Portfolio projects={catalog.projects} links={catalog.links} preview={preview} catalogError={catalog.error} onProject={openProject} onLogin={() => setShowLogin(true)} />
        : section==="Projetos"?<>
        <nav className={styles.tabs} aria-label="Áreas do projeto">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{setMissionFilter(null);setTab(t);}}>{t}</button>)}</nav>
        {tab==="Visão geral"?<>
          {project && !preview && <article className={styles.acessosCard}><h2>Acessos</h2>
            {catalog.links?.[project] ? <Acessos links={catalog.links[project]} /> : <p>Sem endereço registado para este projeto.</p>}
          </article>}
          {project === "o-bode" && !preview && <RedacaoOBode />}
          {project && !preview && workspace && !workspace.error && <Pendencias itens={workspace.pending} />}
          <div className={styles.metrics}>
            <article><h2>Estado do projeto</h2><p>{selected?.status || "—"}</p></article>
            {missionFilters.map(({ id, label }) => <button type="button" className={styles.metricButton} key={id} disabled={!missions} onClick={() => openMissionFilter(id)}>
              <span className={styles.metricLabel}>{label}<span aria-hidden="true"> →</span></span>
              <strong>{missions ? filterMissions(missions, id).length : "—"}</strong>
              {missions && <small>Nas últimas {Math.min(missions.length, 50)} missões</small>}
            </button>)}
          </div>
          <div className={styles.columns}>
            <div><article><h2>Resumo executivo</h2><p>{selected ? selected.name || selected.id : "Seleciona um projeto."}</p><dl>{["Responsável","Prazo","Prioridade","Orçamento autorizado","Autonomia"].map(t=><div key={t}><dt>{t}</dt><dd>—</dd></div>)}</dl></article><article><h2>Entregas recentes</h2><p>{missions ? `${filterMissions(missions, "completed").length} entregues` : "Sem entregas carregadas."}</p><button disabled={!missions} onClick={() => openMissionFilter("completed")}>Consultar entregas</button></article></div>
            <div><article><h2>Pipeline de execução</h2><ol className={styles.pipeline}>{stages.map((s,i)=><li key={s}><span>{i+1}</span>{s}</li>)}</ol></article><article><h2>Execução pelas IAs</h2><p>Executor e fiscalizador serão apresentados a partir do estado real da missão.</p><dl><div><dt>Executor</dt><dd>—</dd></div><div><dt>Fiscalizador</dt><dd>—</dd></div></dl></article><article><h2>Evolução do projeto</h2><p>Sem histórico de progresso disponível.</p></article></div>
            <div><article><h2>Decisões pendentes</h2><p>{missions ? `${filterMissions(missions, "draft").length} por autorizar` : "Sem dados de autorizações disponíveis."}</p><button disabled={!missions} onClick={() => openMissionFilter("draft")}>Consultar autorizações</button></article><article><h2>Indicadores do projeto</h2><p>Os indicadores serão calculados com base em evidências reais.</p></article></div>
          </div>
        </>:tab==="Missões"?missionList:<article><h2>{tab}</h2><p>Sem dados disponíveis nesta área.</p></article>}
      </>:["Missões","Autorizações","Auditoria"].includes(section)?missionList:section==="Comunicação"?<article>
        <h2>Comunicação do projeto</h2>
        {messages ? <>
          {!preview && <form className={styles.form} onSubmit={event => save(event, "message")}>
            <label>Mensagem<textarea name="body" required maxLength={4000} /></label>
            <button disabled={saving}>Publicar mensagem</button>
          </form>}
          {messages.length > 0 ? <ul className={styles.messages}>{messages.map(message => <li key={message.id}>
            <p>{message.body}</p><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString("pt-PT")}</time>
          </li>)}</ul> : <p>Ainda não há mensagens.</p>}
        </> : <p>Seleciona um projeto para consultar as mensagens.</p>}
      </article>:<article><h2>{section}</h2><p>Área prevista na navegação. Funcionalidade ainda não implementada.</p></article>}
    </main>
  </div>;
}
