"use client";
import { workOrder, portfolioGroups, planUrl, pendingUrl, matchPortfolioProject } from './portfolio.mjs';
import styles from './command.module.css';
import Acessos from './acessos.js';
import { isApp } from '../../lib/commandProjects.js';

export function Today({ onPortfolio, onMissions, preview }) {
  return <div className={styles.today}>
    <article className={styles.todayLead}>
      <h2>Ordem de atuação</h2>
      <p>Trabalho preparado pelas IAs; decisões humanas só quando necessárias. Os passos abaixo são o plano registado, não uma fila de execução automática.</p>
      <div className={styles.todayActions}>
        <button onClick={onPortfolio}>Ver portfólio de projetos →</button>
        <button onClick={onMissions}>{preview ? 'Ver missões de demonstração' : 'Ver missões e autorizações'}</button>
      </div>
      <a href={planUrl} target="_blank" rel="noreferrer">Plano operacional no GitHub</a>
    </article>
    <ol className={styles.workOrder} aria-label="Próximos passos por ordem">
      {workOrder.map((step, index) => <li key={step.id}>
        <article className={styles.workCard}>
          <span className={styles.orderNumber}>{index + 1}</span>
          <div>
            <span className={styles.workScope}>{step.scope}</span>
            <h2>{step.title}</h2>
            <p>{step.next}</p>
            <p><strong>Responsabilidade proposta:</strong> {step.owner}</p>
            <a href={step.source} target="_blank" rel="noreferrer">Consultar fonte e estado</a>
          </div>
        </article>
      </li>)}
    </ol>
    <article><h2>Pendências da rede</h2><p>Os identificadores e estados continuam no documento canónico. A vista não cria uma lista duplicada.</p><a href={pendingUrl} target="_blank" rel="noreferrer">Abrir pendências originais →</a></article>
  </div>;
}

export function Portfolio({ projects, links = {}, preview, catalogError, onProject, onLogin }) {
  const realCatalog = preview ? [] : projects ?? [];
  const matchedIds = new Set(portfolioGroups.flatMap(group => group.items.map(item => matchPortfolioProject(item, realCatalog)?.id).filter(Boolean)));
  return <div className={styles.today}>
    <article className={styles.todayLead}>
      <h2>Organização do portfólio</h2>
      <p>Referências públicas verificadas, agrupadas por tipo. A ordem comercial é uma proposta, não estado de execução. Os projetos privados e os negócios sem repositório ainda exigem inventário autenticado e validação.</p>
    </article>
    {portfolioGroups.map(group => <section key={group.id} className={styles.portfolioGroup} aria-label={group.title}>
      <h2>{group.title}</h2>
      <div className={styles.portfolioGrid}>
        {group.items.map(item => {
          const operational = matchPortfolioProject(item, realCatalog);
          return <article key={item.id} className={styles.portfolioCard}>
            <div className={styles.portfolioTitle}><h3>{item.title}</h3><span className={styles.portfolioTag}>{item.plan}</span></div>
            <p>{item.kind}</p>
            <p><strong>Próximo passo proposto</strong><br/>{item.next}</p>
            {!preview && <Acessos links={links[item.operationalId ?? item.id]} />}
            {operational && <button onClick={() => onProject(String(operational.id))}>Abrir projeto operacional</button>}
            <a href={item.source} target="_blank" rel="noreferrer">Repositório público ↗</a>
          </article>;
        })}
        {group.id === 'products' && realCatalog.filter(p => isApp(p.id)).map(p => <article key={p.id} className={styles.portfolioCard}>
          <div className={styles.portfolioTitle}><h3>{p.name || p.id}</h3><span className={styles.portfolioTag}>{p.status === 'pausado' ? 'Em pausa' : p.status === 'ideia' ? 'Ideia' : 'Em desenvolvimento'}</span></div>
          <Acessos links={links[p.id]} />
          <button onClick={() => onProject(String(p.id))}>Abrir projeto operacional</button>
        </article>)}
      </div>
    </section>)}
    <article><h2>Catálogo operacional protegido</h2>
      {preview ? <div><p>Entre para consultar os projetos cadastrados na rede. Esta vista sem login não mostra nomes ou dados privados.</p><button onClick={onLogin}>Entrar na área operacional</button></div>
        : catalogError ? <p>Catálogo indisponível: {catalogError}</p>
        : !realCatalog.length ? <p>A carregar ou sem registos operacionais.</p>
        : <><p>Os itens abaixo estão registados no catálogo, mas ainda não têm classificação validada como negócio, aplicação ou área técnica. Não são contados como organizações distintas.</p>
          <div className={styles.catalogList}>{realCatalog.filter(p => !matchedIds.has(p.id) && !isApp(p.id)).map(p => <button key={p.id} onClick={() => onProject(String(p.id))}>{p.name || p.id} →</button>)}</div></>}
    </article>
  </div>;
}
