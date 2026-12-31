"use client";
import { groupProjects } from "./portfolio.mjs";
import styles from "./command.module.css";
import Acessos from "./acessos.js";

// Todos os acessos num só ecrã. Os endereços vêm da base de dados, só com sessão (lib/commandLinks.mjs).
export default function TodosOsAcessos({ projects, links = {}, preview, catalogError, onLogin }) {
  if (preview) return <article><h2>Acessos protegidos</h2><p>Entra para veres os endereços dos projetos.</p><button onClick={onLogin}>Entrar</button></article>;
  if (catalogError) return <article><h2>Acessos</h2><p>Acessos indisponíveis: {catalogError}</p></article>;
  const grupos = groupProjects(projects)
    .map(grupo => ({ ...grupo, projects: grupo.projects.filter(p => links[p.id]?.length) }))
    .filter(grupo => grupo.projects.length);
  if (!grupos.length) return <article><h2>Acessos</h2><p>A carregar ou sem endereços registados.</p></article>;
  return <div className={styles.today}>
    <p>Cada botão abre num separador novo. As palavras-passe não ficam guardadas aqui.</p>
    {grupos.map(grupo => <section key={grupo.title} className={styles.portfolioGroup} aria-label={grupo.title}>
      <h2>{grupo.title}</h2>
      <div className={styles.portfolioGrid}>
        {grupo.projects.map(p => <article key={p.id} className={styles.portfolioCard}>
          <h3>{p.name || p.id}</h3>
          <Acessos links={links[p.id]} />
        </article>)}
      </div>
    </section>)}
  </div>;
}
