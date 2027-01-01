"use client";
import styles from "./command.module.css";
import Aviso from "./aviso.js";
import { filterMissions } from "./mission-filters.mjs";
import { statusLabels } from "./mission-view.js";

const dia = valor => valor ? new Date(valor).toLocaleDateString("pt-PT") : null;
const fontes = { projects: "catálogo de projetos", pendencias_negocio: "pendências" };

// `inventory`: null a carregar, { falha } indisponível, ou { dados } com o contrato v2.
export function InventorySource({ inventory, onReload }) {
  const { dados, falha } = inventory ?? {};
  const cortadas = dados && Object.entries(dados.completoPorFonte).filter(([, ok]) => !ok).map(([nome]) => fontes[nome] ?? nome);
  return <div className={styles.fonte}>
    {!inventory ? <p role="status">A carregar o inventário…</p>
      : falha ? <Aviso falha={{ ...falha, erro: `Tarefas e bloqueios indisponíveis. ${falha.erro}` }} />
      : dados.completo ? <p>Fonte: catálogo de projetos e pendências da rede, lidos por inteiro.</p>
      : <p role="alert"><strong>Dados parciais.</strong> A leitura parou no limite em: {cortadas.join(" e ")}. Listas e contagens estão incompletas.</p>}
    {inventory && <button onClick={onReload}>Atualizar inventário</button>}
  </div>;
}

export function InventorySummary({ item }) {
  if (!item) return null;
  const acao = item.proximaAcao;
  return <>
    <p className={styles.contagens}><span>{item.abertas} abertas</span><span>{item.bloqueadas} bloqueadas</span><span>{item.decisoesHumanas} pedem decisão</span></p>
    <p><strong>Próxima ação registada</strong><br/>{acao ? `${acao.titulo}${acao.bloqueada ? " (bloqueada)" : ""}` : "Nenhuma registada."}</p>
  </>;
}

function Tarefas({ lista }) {
  return <ul className={styles.tarefas}>{lista.map(p => <li key={p.id}>
    {p.detalhe ? <details><summary>{p.titulo}</summary><p>{p.detalhe}</p></details> : p.titulo}
    <small>{[p.estado, p.prioridade && `prioridade ${p.prioridade}`, p.responsavel, p.prazo && `prazo ${dia(p.prazo)}`, p.atualizadaEm && `atualizada ${dia(p.atualizadaEm)}`].filter(Boolean).join(" · ")}</small>
    {p.bloqueada && <small className={styles.bloqueio}>Bloqueada: {p.bloqueio || "depende de terceiros; motivo não registado"}</small>}
  </li>)}</ul>;
}

export function Orphans({ inventory }) {
  const abertas = inventory?.dados?.semProjeto.filter(p => p.aberta) ?? [];
  if (!abertas.length) return null;
  return <article><h2>Pendências sem projeto associado ({abertas.length})</h2>
    <p>A área registada não corresponde a nenhum projeto do catálogo. Ficam à parte para não serem atribuídas por suposição.</p>
    <details><summary>Ver pendências</summary><Tarefas lista={abertas.map(p => ({ ...p, titulo: `${p.area ?? "sem área"} · ${p.titulo}` }))} /></details>
  </article>;
}

const LIMITE = 8;
export function ProjectOverview({ project, inventory, onReload, missions, missionsPartial, onFilter }) {
  const item = inventory?.dados?.itens.find(i => i.id === String(project?.id));
  const abertas = item?.pendencias.filter(p => p.aberta) ?? [];
  const fechadas = item?.pendencias.filter(p => !p.aberta) ?? [];
  const bloqueadas = abertas.filter(p => p.bloqueada);
  const ativa = missions?.find(({ mission }) => ["running", "review", "correction"].includes(mission.status))?.mission;
  const semDados = !project ? "Seleciona um projeto." : !inventory ? "A carregar…" : inventory.falha ? "Indisponível: a fonte não respondeu." : !item ? "Este projeto não aparece no inventário." : null;
  return <>
    {project && <InventorySource inventory={inventory} onReload={onReload} />}
    <div className={styles.columns}>
      <div>
        <article><h2>Resumo</h2><p>{project ? project.name || project.id : "Seleciona um projeto."}</p>
          {semDados ? project && <p>{semDados}</p> : <dl>
            <div><dt>Tipo</dt><dd>{inventory.dados.tipos[item.tipo] ?? item.tipo}</dd></div>
            <div><dt>No catálogo</dt><dd>{item.estadoCatalogo ?? "—"}</dd></div>
            <div><dt>Estado comprovado</dt><dd>{item.estadoComprovado}</dd></div>
            <div><dt>Tarefas abertas</dt><dd>{item.abertas}</dd></div>
            <div><dt>Bloqueadas</dt><dd>{item.bloqueadas}</dd></div>
            <div><dt>Pedem decisão tua</dt><dd>{item.decisoesHumanas}</dd></div>
          </dl>}
          {item && <p>O estado do catálogo só diz que a área existe. Não prova que esteja em produção nem a ser executada.</p>}
        </article>
        <article><h2>Entregas</h2><p>{missions ? `${filterMissions(missions, "completed").length} entregues${missionsPartial ? " nas 50 missões mais recentes" : ""}` : "Sem missões carregadas."}</p><button disabled={!missions} onClick={() => onFilter("completed")}>Consultar entregas</button></article>
      </div>
      <div>
        <article><h2>Próxima ação</h2>{semDados ? <p>{semDados}</p> : item.proximaAcao ? <Tarefas lista={[item.proximaAcao]} /> : <p>Nenhuma ação registada.</p>}</article>
        <article><h2>O que falta{item && ` (${abertas.length})`}</h2>
          {semDados ? <p>{semDados}</p> : abertas.length ? <Tarefas lista={abertas.slice(0, LIMITE)} /> : <p>Sem tarefas abertas nesta fonte.</p>}
          {abertas.length > LIMITE && <details><summary>Ver mais {abertas.length - LIMITE}</summary><Tarefas lista={abertas.slice(LIMITE)} /></details>}
          {fechadas.length > 0 && <details><summary>Fechadas ({fechadas.length})</summary><Tarefas lista={fechadas} /></details>}
        </article>
      </div>
      <div>
        <article><h2>Bloqueios</h2>{semDados ? <p>{semDados}</p> : bloqueadas.length ? <Tarefas lista={bloqueadas.slice(0, LIMITE)} /> : <p>Sem bloqueios registados.</p>}
          {bloqueadas.length > LIMITE && <p>E mais {bloqueadas.length - LIMITE}, na lista de tarefas abertas.</p>}</article>
        <article><h2>Missões por autorizar</h2><p>{missions ? `${filterMissions(missions, "draft").length} por autorizar` : "Sem missões carregadas."}</p><button disabled={!missions} onClick={() => onFilter("draft")}>Consultar autorizações</button></article>
        <article><h2>Missão em curso</h2>{ativa ? <><p>{ativa.objective}</p><dl>
          <div><dt>Etapa</dt><dd>{statusLabels[ativa.status]}</dd></div>
          <div><dt>Executor</dt><dd>{ativa.executor ?? "—"}</dd></div>
          <div><dt>Último fiscalizador</dt><dd>{ativa.review?.provider ?? "—"}</dd></div>
        </dl></> : <p>{missions ? "Nenhuma missão reservada por uma IA." : "Sem missões carregadas."}</p>}</article>
      </div>
    </div>
  </>;
}
