"use client";
import { useState } from "react";
import styles from "./command.module.css";

const sections = ["Direção","Gabinete","Negócios","Projetos","Missões","Comunicação","Autorizações","Equipas (IA)","Conhecimento","Auditoria","Recursos e custos"];
const tabs = ["Visão geral","Missões","Execução (IA)","Ficheiros","Resultados","Histórico","Configurações"];
const stages = ["Planeamento","Execução","Revisão independente","Correções","Validação final","Entrega"];
export default function Command() {
  const [section,setSection]=useState("Projetos");
  const [tab,setTab]=useState("Visão geral");
  return <div className={styles.shell}>
    <aside className={styles.sidebar}><div className={styles.brand}><span>◉</span><div>LRNS Command<small>Sala de Direção</small></div></div>
      <nav aria-label="Menu principal">{sections.map(s=><button key={s} aria-current={section===s?"page":undefined} onClick={()=>setSection(s)}>{s}</button>)}</nav>
      <footer>Pré-visualização · Sem dados privados</footer>
    </aside>
    <main className={styles.main}>
      <div className={styles.top}><span>LRNS Command / {section}</span><span className={styles.tag}>Ambiente de desenvolvimento</span></div>
      <header className={styles.heading}><div><p>Área de trabalho</p><h1>{section}</h1><p>Gestão centralizada dos negócios e das equipas de IA</p></div><button disabled title="Requer integração autenticada">+ Nova missão</button></header>
      <div role="status" className={styles.notice}>Interface inicial. A ligação autenticada aos dados e aos workers ainda não está ativa. Nenhum trabalho ou autorização é executado nesta página.</div>
      {section==="Projetos"?<>
        <nav className={styles.tabs} aria-label="Áreas do projeto">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</nav>
        {tab==="Visão geral"?<>
          <div className={styles.metrics}>{["Progresso do projeto","Missões ativas","Concluídas","Em revisão","Aguardam decisão"].map(t=><article key={t}><h2>{t}</h2><strong>—</strong><small>Sem dados ligados</small></article>)}</div>
          <div className={styles.columns}>
            <div><article><h2>Resumo executivo</h2><p>Seleciona um projeto após a integração com o catálogo autenticado.</p><dl>{["Responsável","Prazo","Prioridade","Orçamento autorizado","Autonomia"].map(t=><div key={t}><dt>{t}</dt><dd>—</dd></div>)}</dl></article><article><h2>Entregas recentes</h2><p>Sem entregas carregadas.</p></article></div>
            <div><article><h2>Pipeline de execução</h2><ol className={styles.pipeline}>{stages.map((s,i)=><li key={s}><span>{i+1}</span>{s}</li>)}</ol></article><article><h2>Execução pelas IAs</h2><p>Executor e fiscalizador serão apresentados a partir do estado real da missão.</p><dl><div><dt>Executor</dt><dd>—</dd></div><div><dt>Fiscalizador</dt><dd>—</dd></div></dl></article><article><h2>Evolução do projeto</h2><p>Sem histórico de progresso disponível.</p></article></div>
            <div><article><h2>Próximas ações</h2><p>Sem tarefas carregadas.</p></article><article><h2>Decisões pendentes</h2><p>Sem dados de autorizações disponíveis.</p><button disabled>Aprovar</button></article><article><h2>Indicadores do projeto</h2><p>Os indicadores serão calculados com base em evidências reais.</p></article></div>
          </div>
        </>:<article><h2>{tab}</h2><p>Área reservada à integração autenticada. Não existem dados carregados.</p></article>}
      </>:<article><h2>{section}</h2><p>Área prevista na navegação. Funcionalidade ainda não implementada.</p></article>}
    </main>
  </div>;
}
