"use client";
import { workOrder, portfolioGroups, planUrl, pendingUrl, matchPortfolioProject, outsidePortfolio } from './portfolio.mjs';
import styles from './command.module.css';
import Acessos from './acessos.js';
import { isApp } from '../../lib/commandProjects.js';
import { InventorySource, InventorySummary, Orphans } from './inventory-view.js';

const outrosTipos = ['negocio', 'produto', 'infraestrutura', 'agente', 'por_classificar'];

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

export function Portfolio({ projects, links = {}, inventory, onReload, businessOnly, preview, catalogError, onProject, onLogin }) {
  const realCatalog = preview ? [] : projects ?? [];
  const dados = preview ? null : inventory?.dados;
  const groups = portfolioGroups.filter(group => !businessOnly || group.id === 'business');
  const inventoryOf = item => dados?.itens.find(i => i.id === (item.operationalId ?? item.id));
  const others = outsidePortfolio(realCatalog);
  return <div className={styles.today}>
    <article className={styles.todayLead}>
      <h2>{businessOnly ? 'Negócios' : 'Organização do portfólio'}</h2>
      <p>{businessOnly ? 'A mesma vista do Portfólio, só com os negócios.' : 'Negócios, aplicações, infraestrutura e áreas de agentes, separados por tipo.'} «Próximo passo proposto» vem do plano; tarefas e bloqueios vêm do inventário. Nenhum prova que uma IA esteja a trabalhar. Os projetos privados só aparecem com sessão iniciada.</p>
      {!preview && <InventorySource inventory={inventory} onReload={onReload} />}
    </article>
    {groups.map(group => <section key={group.id} className={styles.portfolioGroup} aria-label={group.title}>
      <h2>{group.title}</h2>
      <div className={styles.portfolioGrid}>
        {group.items.map(item => {
          const real = inventoryOf(item);
          const operational = matchPortfolioProject(item, realCatalog) ?? realCatalog.find(p => String(p.id) === real?.id);
          return <article key={item.id} className={styles.portfolioCard}>
            <div className={styles.portfolioTitle}><h3>{item.title}</h3><span className={styles.portfolioTag}>{item.plan}</span></div>
            <p>{item.kind}</p>
            <p><strong>Próximo passo proposto</strong><br/>{item.next}</p>
            <InventorySummary item={real} />
            {!preview && <Acessos links={links[item.operationalId ?? item.id]} />}
            {operational && <button onClick={() => onProject(String(operational.id))}>Abrir projeto</button>}
            <a href={item.source} target="_blank" rel="noreferrer">Repositório público ↗</a>
          </article>;
        })}
        {group.id === 'products' && realCatalog.filter(p => isApp(p.id)).map(p => <article key={p.id} className={styles.portfolioCard}>
          <div className={styles.portfolioTitle}><h3>{p.name || p.id}</h3><span className={styles.portfolioTag}>{p.status === 'pausado' ? 'Em pausa' : p.status === 'ideia' ? 'Ideia' : 'Em desenvolvimento'}</span></div>
          <InventorySummary item={dados?.itens.find(i => i.id === String(p.id))} />
          <Acessos links={links[p.id]} />
          <button onClick={() => onProject(String(p.id))}>Abrir projeto</button>
        </article>)}
      </div>
    </section>)}
    {preview ? <article><h2>Catálogo operacional protegido</h2><p>Entre para consultar os projetos cadastrados na rede. Esta vista sem login não mostra nomes ou dados privados.</p><button onClick={onLogin}>Entrar na área operacional</button></article>
      : catalogError ? <article><h2>Outros registos do catálogo</h2><p>Catálogo indisponível: {catalogError}</p></article>
      : !dados ? <article><h2>Outros registos do catálogo</h2>
        <p>{others.length ? 'Sem o inventário não é possível separar por tipo nem mostrar tarefas.' : 'Sem outros registos.'}</p>
        <div className={styles.catalogList}>{others.map(p => <button key={p.id} onClick={() => onProject(String(p.id))}>{p.name || p.id} →</button>)}</div></article>
      : outrosTipos.filter(tipo => !businessOnly || tipo === 'negocio').map(tipo => {
        const itens = others.map(p => dados.itens.find(i => i.id === String(p.id)) ?? { id: String(p.id), nome: p.name || p.id, tipo: 'por_classificar', semDados: true }).filter(i => i.tipo === tipo);
        return itens.length > 0 && <section key={tipo} className={styles.portfolioGroup} aria-label={dados.tipos[tipo]}>
          <h2>Outros registos: {dados.tipos[tipo].toLowerCase()} ({itens.length})</h2>
          <div className={styles.portfolioGrid}>{itens.map(i => <article key={i.id} className={styles.portfolioCard}>
            <div className={styles.portfolioTitle}><h3>{i.nome}</h3></div>
            {i.semDados ? <p>Sem dados no inventário.</p> : <InventorySummary item={i} />}
            <Acessos links={links[i.id]} />
            <button onClick={() => onProject(i.id)}>Abrir projeto</button>
          </article>)}</div>
        </section>;
      })}
    {!businessOnly && !preview && <Orphans inventory={inventory} />}
  </div>;
}
