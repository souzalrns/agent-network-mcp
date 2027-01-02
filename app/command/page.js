"use client";
import { useEffect, useRef, useState } from "react";
import styles from "./command.module.css";
import { missionFilters, filterMissions } from "./mission-filters.mjs";
import { Portfolio } from "./portfolio-view.js";
import DecisionsToday from "./decisions-view.js";
import CoordinationView from "./coordination-view.js";
import { groupProjects } from "./portfolio.mjs";
import CommandLogin from "./login-view.js";
import Acessos from "./acessos.js";
import RedacaoOBode from "./o-bode.js";
import Chaves from "./chaves.js";
import Hoje from "./hoje.js";
import TodosOsAcessos from "./acessos-view.js";
import Aviso from "./aviso.js";
import ExecutionControl from "./execution-view.js";
import { ProjectOverview } from "./inventory-view.js";
import { MissionActions, MissionDetails, statusLabels } from "./mission-view.js";
import { pedir } from "./pedido.mjs";
import { previewCatalog, previewInventory, previewProject, previewWorkspace, shouldShowPreview } from "./preview.mjs";

// Só entra no menu o que já funciona. Cada coisa tem um só lugar: decide-se em «Aprovações».
const sections = ["Hoje","Aprovações","Acessos","Projetos","Portfólio","Comunicação","Chaves"];
const comProjeto = ["Projetos", "Comunicação"];
const tabs = ["Visão geral","Missões"];

const feito = {
  draft: "Rascunho guardado.", message: "Mensagem publicada.", complete: "Entrega registada.", block: "Missão bloqueada.",
  queue: "Missão autorizada e colocada na fila. Ainda não foi executada.",
};

export default function Command() {
  const [section,setSection]=useState("Hoje");
  const [tab,setTab]=useState("Visão geral");
  const [missionFilter, setMissionFilter] = useState(null);
  const [focusMission, setFocusMission] = useState(null);
  const [oldMission, setOldMission] = useState(null);
  const missionHeading = useRef(null);

  function openMissionFilter(id) {
    setMissionFilter(id);
    setSection("Projetos");
    setTab("Missões");
    setFocusMission(null);
  }

  useEffect(() => {
    if (section === "Projetos" && tab === "Missões" && (missionFilter || focusMission)) {
      missionHeading.current?.focus();
      missionHeading.current?.scrollIntoView({ block: "start" });
    }
  }, [section, tab, missionFilter, focusMission]);
  const [preview, setPreview] = useState(false);
  const [showLogin, setShowLogin] = useState(false);
  const [loadingAccess, setLoadingAccess] = useState(true);
  const [catalog, setCatalog] = useState({ projects: [] });
  const [project, setProject] = useState("");
  const [workspace, setWorkspace] = useState(null);
  const [revision, setRevision] = useState(0);
  const [draftOpen, setDraftOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [writeError, setWriteError] = useState(null);
  const [saved, setSaved] = useState("");
  const [inventory, setInventory] = useState(null);
  const [inventoryRevision, setInventoryRevision] = useState(0);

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
            setInventory(previewInventory);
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
    pedir(`/api/command?project=${encodeURIComponent(project)}`, null, { signal: controller.signal }).then(r => {
      if (!controller.signal.aborted) setWorkspace(r.ok ? r.dados : { falha: r });
    });
    return () => controller.abort();
  }, [project, revision, preview]);

  // «Abrir missão no projeto» pode apontar para uma missão que já não cabe nas 50 mais recentes.
  // Relê sempre que o projeto é relido, para mostrar o estado real e não o que Hoje tinha.
  useEffect(() => {
    if (preview || !focusMission || !workspace?.missions || workspace.missions.some(item => item.id === focusMission)) return;
    const controller = new AbortController();
    pedir(`/api/command?project=${encodeURIComponent(project)}&mission=${encodeURIComponent(focusMission)}`, null, { signal: controller.signal }).then(r => {
      if (!controller.signal.aborted) setOldMission(r.ok ? { id: focusMission, dados: r.dados.mission } : { id: focusMission, falha: r });
    });
    return () => controller.abort();
  }, [project, workspace, focusMission, preview]);

  useEffect(() => {
    if (loadingAccess || preview) return;
    const controller = new AbortController();
    pedir("/api/command/inventory", null, { signal: controller.signal }).then(r => {
      if (!controller.signal.aborted) setInventory(r.ok ? { dados: r.dados } : { falha: r });
    });
    return () => controller.abort();
  }, [loadingAccess, preview, inventoryRevision]);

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
    setWriteError(null);
    setSaved("");
    const r = await pedir("/api/command", { project, ...input });
    setSaving(false);
    if (r.ok) setSaved(feito[input.type]);
    else setWriteError(r);
    // Num conflito, ou sem confirmação, relê para mostrar o estado real.
    if (r.ok || r.status === 409 || r.status === 0) setRevision(value => value + 1);
    return r.ok;
  }

  async function signOut() {
    setWriteError(null);
    const response = await fetch("/api/dashboard/logout", { method: "POST", cache: "no-store" }).catch(() => null);
    if (response?.ok) window.location.reload();
    else setWriteError({ erro: "Não foi possível terminar a sessão. Tente novamente." });
  }

  const isOverview = !comProjeto.includes(section);
  const reloadWorkspace = () => setRevision(value => value + 1);
  function openProject(id, missionId) {
    setMissionFilter(null);
    setFocusMission(missionId ?? null);
    setOldMission(null);
    setTab(missionId ? "Missões" : "Visão geral");
    setSection("Projetos");
    setWriteError(null);
    setSaved("");
    window.scrollTo(0, 0);
    if (id && id !== project) {
      setWorkspace(null);
      setProject(id);
    } else reloadWorkspace();
  }
  function abrir(s) {
    setMissionFilter(null);
    setFocusMission(null);
    setSaved("");
    setWriteError(null);
    setSection(s);
    window.scrollTo(0, 0);
  }
  const reloadInventory = () => { if (!preview) { setInventory(null); setInventoryRevision(value => value + 1); } };
  const selected = catalog.projects?.find(item => String(item.id) === project);
  const missions = workspace?.missions;
  const messages = workspace?.messages;
  const selectedFilter = section === "Projetos" && tab === "Missões" ? missionFilters.find(item => item.id === missionFilter) : null;
  const visibleMissions = filterMissions(missions, selectedFilter?.id);
  const missionItem = ({ id, mission, revision }) => (
    <li key={`${selectedFilter?.id ?? "all"}-${id}`}><details open={focusMission === id || (selectedFilter && visibleMissions.length === 1) ? true : undefined}>
      <summary>{mission.objective} · {statusLabels[mission.status] ?? mission.status}</summary>
      <MissionDetails mission={mission} />
      {!preview && <MissionActions key={revision} id={id} revision={revision} mission={mission} busy={saving} onWrite={write} onDecidir={() => abrir("Aprovações")} />}
    </details></li>
  );
  // Só na lista sem filtro, e só enquanto a missão escolhida não estiver já nas recentes.
  const showOld = section === "Projetos" && tab === "Missões" && !selectedFilter && focusMission && missions && !missions.some(item => item.id === focusMission);
  const old = oldMission?.id === focusMission ? oldMission : null;
  const missionList = <article>
    <div className={styles.missionListHeader}>
      <h2 ref={missionHeading} tabIndex={-1}>{selectedFilter?.label ?? "Missões recentes"}{visibleMissions && ` (${visibleMissions.length})`}</h2>
      {selectedFilter && <button onClick={() => { setMissionFilter(null); setTab("Visão geral"); }}>← Voltar à visão geral</button>}
    </div>
    <nav className={styles.missionFilters} aria-label="Filtrar missões">
      <button aria-pressed={!selectedFilter} onClick={() => setMissionFilter(null)}>Todas</button>
      {missionFilters.map(filter => <button key={filter.id} aria-pressed={selectedFilter?.id === filter.id} onClick={() => setMissionFilter(filter.id)}>{filter.label}</button>)}
    </nav>
    {showOld && <section aria-label="Missão escolhida">
      <h3>Missão escolhida</h3>
      {!old && <p role="status">A carregar a missão…</p>}
      <Aviso falha={old?.falha} />
      {old?.dados && <><p>Mais antiga do que as missões mostradas abaixo.</p><ul className={styles.messages}>{missionItem(old.dados)}</ul></>}
    </section>}
    {workspace?.partial?.missions && <p><strong>Lista parcial:</strong> só as 50 missões mais recentes deste projeto.</p>}
    {missions && <button disabled={saving} onClick={() => setRevision(value => value + 1)}>Atualizar</button>}
    {visibleMissions?.length ? <ul className={styles.messages}>{visibleMissions.map(missionItem)}</ul> : <p>{missions ? "Sem registos nesta vista." : "Sem missões carregadas."}</p>}
  </article>;

  // A chave reinicia o componente: o estado de um projeto nunca aparece noutro.
  const executionControl = <ExecutionControl key={project} preview={preview} project={project} projectName={selected?.name} available={workspace?.executionAvailable} onChange={reloadWorkspace} />;

  if (loadingAccess) return <div className={styles.loginPage}><main className={styles.loginCard}><h1>LRNS Command</h1><p role="status">A verificar o acesso…</p></main></div>;
  if (showLogin) return <CommandLogin onDemo={() => setShowLogin(false)} onAuthenticated={() => window.location.reload()} />;
  return <div className={styles.shell}>
    <aside className={styles.sidebar}><div className={styles.brand}><span>◉</span><div>LRNS Command<small>Sala de Direção</small></div></div>
      <nav aria-label="Menu principal">{sections.map(s=><button key={s} aria-current={section===s?"page":undefined} onClick={()=>abrir(s)}>{s}</button>)}</nav>
      <footer>Sala de Direção</footer>
    </aside>
    <main className={styles.main}>
      <div className={styles.top}><span>LRNS Command / {section}</span>{preview ? <button className={styles.accessButton} onClick={() => setShowLogin(true)}>Entrar</button> : <span className={styles.topActions}><a href="/dashboard">Painel</a><button className={styles.accessButton} onClick={signOut}>Sair</button></span>}</div>
      <header className={styles.heading}><div><p>Área de trabalho</p><h1>{section}</h1><p>Gestão centralizada dos negócios e das equipas de IA</p></div>{section === "Projetos" && <button disabled={preview || !missions || saving} onClick={() => { setWriteError(null); setDraftOpen(value => !value); }}>+ Nova missão</button>}</header>
      {preview && <div role="status" className={styles.notice}>Consulta sem login · plano e referências públicas. As missões de demonstração são fictícias; operações reais permanecem protegidas.</div>}
      <Aviso falha={writeError ?? (isOverview ? null : workspace?.falha) ?? (catalog.error ? { erro: catalog.error } : null)} />
      {saved && !isOverview && <p role="status" className={styles.sucesso}>{saved}</p>}
      {!isOverview && catalog.projects?.length > 0 && <label className={styles.field}>Projeto
        <select value={project} disabled={saving} onChange={event => {
          setWorkspace(null);
          setWriteError(null);
          setSaved("");
          setFocusMission(null);
          setProject(event.target.value);
        }}>
          <option value="">Seleciona um projeto</option>
          {groupProjects(catalog.projects).map(group => <optgroup key={group.title} label={group.title}>
            {group.projects.map(item => <option key={item.id} value={item.id}>{item.name || item.id}</option>)}
          </optgroup>)}
        </select>
      </label>}
      {!isOverview && project && !workspace && <p role="status">A carregar o projeto…</p>}
      {section === "Projetos" && !preview && draftOpen && missions && <article><h2>Nova missão</h2>
        <form className={styles.form} onSubmit={event => save(event, "draft")}>
          <label>Objetivo<textarea name="objective" required maxLength={4000} /></label>
          <label>Critérios de aceitação, um por linha<textarea name="criteria" required maxLength={10020} /></label>
          <button disabled={saving}>Guardar rascunho</button>
        </form>
      </article>}
      {section === "Hoje" ? <Hoje preview={preview} inventory={inventory} onReload={reloadInventory} onAprovacoes={() => abrir("Aprovações")} onProject={openProject} />
        : section === "Aprovações" ? preview ? <article><h2>Aprovações protegidas</h2><p>Entra para veres e decidires.</p><button onClick={() => setShowLogin(true)}>Entrar</button></article> : <div className={styles.today}><DecisionsToday onProject={openProject} onChange={reloadWorkspace} /></div>
        : section === "Acessos" ? <TodosOsAcessos projects={catalog.projects} links={catalog.links} preview={preview} catalogError={catalog.error} onLogin={() => setShowLogin(true)} />
        : section === "Portfólio" ? <Portfolio projects={catalog.projects} links={catalog.links} inventory={inventory} onReload={reloadInventory} preview={preview} catalogError={catalog.error} onProject={openProject} onLogin={() => setShowLogin(true)} />
        : section === "Chaves" ? <div className={styles.today}><Chaves preview={preview} onLogin={() => setShowLogin(true)} /><ExecutionControl preview={preview} /></div>
        : section==="Projetos"?<>
        <nav className={styles.tabs} aria-label="Áreas do projeto">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>{setMissionFilter(null);setFocusMission(null);setTab(t);}}>{t}</button>)}</nav>
        {tab==="Visão geral"?<>
          {project && !preview && <article className={styles.acessosCard}><h2>Acessos</h2>
            {catalog.links?.[project] ? <Acessos links={catalog.links[project]} /> : <p>Sem endereço registado para este projeto.</p>}
          </article>}
          {project === "o-bode" && !preview && <RedacaoOBode />}
          <div className={styles.metrics}>
            <article><h2>Registo no catálogo</h2><p>{selected?.status || "—"}</p></article>
            {missionFilters.map(({ id, label }) => <button type="button" className={styles.metricButton} key={id} disabled={!missions} onClick={() => openMissionFilter(id)}>
              <span className={styles.metricLabel}>{label}<span aria-hidden="true"> →</span></span>
              <strong>{missions ? filterMissions(missions, id).length : "—"}</strong>
              {missions && <small>{workspace.partial?.missions ? "Nas 50 missões mais recentes" : "Em todas as missões"}</small>}
            </button>)}
          </div>
          <ProjectOverview project={selected} inventory={inventory} onReload={reloadInventory} missions={missions} missionsPartial={workspace?.partial?.missions} onFilter={openMissionFilter} />
        </>:<div className={styles.today}>{(project||preview)&&executionControl}{missionList}</div>}
      </>:<><CoordinationView preview={preview}/><article>
        <h2>Comunicação do projeto</h2>
        {workspace?.partial?.messages && <p>Só as 50 mensagens mais recentes.</p>}
        {messages ? <>
          {!preview && <form className={styles.form} onSubmit={event => save(event, "message")}>
            <label>Mensagem<textarea name="body" required maxLength={4000} /></label>
            <button disabled={saving}>Publicar mensagem</button>
          </form>}
          {messages.length > 0 ? <ul className={styles.messages}>{messages.map(message => <li key={message.id}>
            <p>{message.body}</p><time dateTime={message.created_at}>{new Date(message.created_at).toLocaleString("pt-PT")}</time>
          </li>)}</ul> : <p>Ainda não há mensagens.</p>}
        </> : <p>Seleciona um projeto para consultar as mensagens.</p>}
      </article></>}
    </main>
  </div>;
}
