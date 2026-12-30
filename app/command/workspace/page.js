"use client";
import {useEffect,useState} from "react";
import {summarizeLedger,categories} from "../../../lib/commandWorkspace.mjs";
import styles from "./workspace.module.css";

const sections=["Direção","Oportunidades","Projetos","Marketing","Decisões","Resultados"];
const names={openai:"ChatGPT",anthropic:"Claude",gemini:"Gemini",luiz:"Luiz"};
const ai=["openai","anthropic","gemini"];
const labels={draft:"Por autorizar",queued:"Na fila",running:"Em execução",review:"Em revisão",correction:"Em correção",validated:"Validada",completed:"Entregue",blocked:"Bloqueada"};
const kinds={opportunity:"Oportunidade",theme:"Tema de marketing",content:"Conteúdo final",cost:"Autorização de custo",finance:"Registo financeiro"};
const catLabels={development:"Desenvolvimento",infrastructure:"Infraestrutura",operations:"Operação",marketing:"Comercialização",tax:"Impostos / provisões",other:"Outros"};
const money=c=>new Intl.NumberFormat("pt-PT",{style:"currency",currency:"EUR"}).format(c/100);
const date=d=>d?new Date(d).toLocaleString("pt-PT"):"—";
const currentMonth=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Lisbon",year:"numeric",month:"2-digit"}).format(new Date());
const stages=["Planeamento","Execução","Revisão","Validação","Entrega"];
function stage(s){return {draft:0,queued:0,running:1,correction:1,review:2,validated:3,completed:4}[s]??-1;}
function Tag({children,tone="neutral"}){return <span className={styles.tag} data-tone={tone}>{children}</span>;}
function Empty({children}){return <p className={styles.empty}>{children}</p>;}
function Panel({title,children}){return <article className={styles.panel}>{title&&<h2>{title}</h2>}{children}</article>;}
function Metric({label,value}){return <div className={styles.metric}><span>{label}</span><strong>{value}</strong></div>;}
function Actions({approve,reject,busy,disabled,approveLabel="Aprovar"}){return <div className={styles.actions}><button className={styles.primary} onClick={approve} disabled={busy||disabled}>{approveLabel}</button><button className={styles.reject} onClick={reject} disabled={busy}>Rejeitar</button></div>;}
function Evidence({items=[]}){return <details><summary>Ver análise e evidências</summary><ul className={styles.evidence}>{items.map((e,i)=><li key={i}>{e}</li>)}</ul></details>;}

export default function Command(){
 const [section,setSection]=useState("Direção"),[data,setData]=useState(null),[project,setProject]=useState(""),[selected,setSelected]=useState(""),[body,setBody]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[reload,setReload]=useState(0),[month,setMonth]=useState(currentMonth),[financeProject,setFinanceProject]=useState("");
 useEffect(()=>{
   let active=true;const controller=new AbortController();
   async function load(){
     try{
       const r=await fetch("/api/command/workspace",{signal:controller.signal,cache:"no-store"});
       const d=await r.json();if(!active)return;
       if(!r.ok){setError(d.error||"Não foi possível carregar.");setData(null);return;}
       setData(d);setProject(p=>d.projects.some(x=>x.id===p)?p:(d.projects.find(x=>x.id==="viannalegal")?.id||d.projects[0]?.id||""));
     }catch(e){if(active&&e.name!=="AbortError"){setError("Não foi possível carregar o painel.");setData(null);}}
   }
   load();const timer=setInterval(()=>{if(!document.hidden)load();},30000);
   return()=>{active=false;controller.abort();clearInterval(timer);};
 },[reload]);
 const projects=data?.projects||[],proposals=data?.proposals||[],missions=data?.missions||[],discussion=data?.discussion||[];
 const name=id=>projects.find(p=>p.id===id)?.name||id;
 const current=projects.find(p=>p.id===project);
 const pending=proposals.filter(p=>p.status==="pending");
 const opportunity=pending.filter(p=>p.kind==="opportunity").sort((a,b)=>(b.payload.priority??0)-(a.payload.priority??0));
 const selectedOpp=opportunity.find(p=>p.id===selected)||opportunity[0];
 const active=missions.filter(r=>["queued","running","review","correction"].includes(r.mission.status));
 const projectMissions=missions.filter(r=>r.project_id===project);
 const projectDiscussion=[...discussion.filter(r=>r.project_id===project),...projectMissions.flatMap(r=>[...(r.mission.artifact&&r.mission.executor?[{id:r.id+"-artifact",actor:r.mission.executor,recipient:"all",body:r.mission.artifact,created_at:r.updated_at}]:[]),...(r.mission.review?[{id:r.id+"-review",actor:r.mission.review.provider,recipient:"all",body:"Revisão independente · Conformidade: "+(r.mission.review.conformity?"SIM":"NÃO")+" · Qualidade: "+(r.mission.review.quality?"SIM":"NÃO")+"\n"+r.mission.review.evidence.join("\n"),created_at:r.updated_at}]:[])])].sort((a,b)=>b.created_at.localeCompare(a.created_at));
 const projectLatest=projectMissions[0];
 const reviewRows=missions.filter(r=>["draft","validated"].includes(r.mission.status));
 const costs=proposals.filter(r=>!financeProject||r.project_id===financeProject);
 const total=summarizeLedger(costs,month);
 const completeFinance=!data?.truncated?.proposals && total.hasData;
 const globalTotal=summarizeLedger(proposals,month);
 const financeComplete=!data?.truncated?.proposals&&globalTotal.hasData;
 const amount=v=>completeFinance?money(v):"—";
 function switchProject(id){setProject(id);setSelected("");}
 async function send(input,endpoint="/api/command/workspace"){
   setBusy(true);setError("");
   try{const r=await fetch(endpoint,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(input)});const d=await r.json();if(!r.ok){setError(d.error||"Não foi possível guardar.");return false;}setReload(x=>x+1);return true;}
   catch{setError("Não foi possível confirmar a operação. Atualiza antes de repetir.");return false;}
   finally{setBusy(false);}
 }
 const decide=(r,approve)=>send({type:"decide",project:r.project_id,id:r.id,approve});
 function missionDecision(r,approve){
   const type=approve?(r.mission.status==="draft"?"queue":"complete"):"block";
   const payload={type,project:r.project_id,missionId:r.id,revision:r.revision};
   if(type==="complete")payload.proof="Aceitação humana da entrega apresentada no Command: "+(r.mission.artifactDigest||r.id);
   if(type==="block")payload.reason="Rejeição humana no Command.";
   return send(payload,"/api/command");
 }
 function proposalCard(r){const p=r.payload;return <Panel key={r.id} title={p.title}><div className={styles.row}><Tag>{kinds[r.kind]}</Tag><small>{name(r.project_id)} · {names[r.provider]||r.provider}</small></div><p>{p.summary}</p><p><b>Recomendação:</b> {p.recommendation}</p>{r.kind==="opportunity"&&<><div className={styles.metrics}><Metric label="Prazo do teste" value={p.timeframe}/><Metric label="Custo previsto" value={money(p.amountCents)}/><Metric label="Receita" value="A validar"/></div>{p.risks?.length>0&&<p><b>Riscos:</b> {p.risks.join(" · ")}</p>}</>}
 {r.kind==="theme"&&<p>Canais: {p.channels.join(", ")}</p>}
 {r.kind==="content"&&<><details><summary>Ver conteúdo final</summary><div className={styles.artifact}>{p.artifact}</div></details><p>Publicação bloqueada até integrar o canal{p.legalReviewRequired||r.project_id==="viannalegal"?" e obter validação jurídica da Kathia":""}.</p></>}
 {r.kind==="cost"&&<><p><b>{money(p.amountCents)} · {p.recurring?"Recorrente":"Único"}</b> · {catLabels[p.category]}</p><p>Alternativas: {p.alternatives.join(" · ")}</p><p>Benefício: {p.benefit}</p><small>A aprovação regista o limite; não efetua compras.</small></>}
 {r.kind==="finance"&&<><p>{p.direction==="income"?"Receita":"Despesa"} · {money(p.amountCents)} · {p.occurredOn}</p><p>Origem: {p.sourceRef}</p><small>Confirma apenas após verificar o comprovativo e a disponibilidade para a meta familiar.</small></>}
 <Evidence items={p.evidence}/>{p.nextStep&&<p><b>Próximo passo:</b> {p.nextStep}</p>}{r.status==="pending"?<Actions busy={busy} approve={()=>decide(r,true)} reject={()=>decide(r,false)} approveLabel={r.kind==="opportunity"?"Aprovar teste":"Aprovar"}/>:<Tag tone={r.status==="approved"?"good":"bad"}>{r.status==="approved"?"Aprovado":"Rejeitado"}</Tag>}</Panel>;}
 function missionCard(r){const m=r.mission;return <Panel key={r.id} title={m.objective.slice(0,160)}><div className={styles.row}><Tag tone={m.status==="blocked"?"bad":"neutral"}>{labels[m.status]}</Tag><small>{name(r.project_id)} · {date(r.updated_at)}</small></div><details><summary>Ver missão e critérios</summary><div className={styles.artifact}>{m.objective}</div><ul>{m.criteria.map((c,i)=><li key={i}>{c}</li>)}</ul>{m.artifact&&<div className={styles.artifact}>{m.artifact}</div>}{m.review&&<><p>Fiscalizador: {names[m.review.provider]||m.review.provider} · Conformidade: {m.review.conformity?"SIM":"NÃO"} · Qualidade: {m.review.quality?"SIM":"NÃO"}</p><Evidence items={m.review.evidence}/></>}{m.proof&&<p>Prova: {m.proof}</p>}{m.reason&&<p>Motivo: {m.reason}</p>}</details>
 {["draft","validated"].includes(m.status)&&<Actions busy={busy} disabled={m.status==="draft"&&!data?.ready?.[r.project_id]} approve={()=>missionDecision(r,true)} reject={()=>missionDecision(r,false)} approveLabel={m.status==="validated"?"Aceitar entrega":"Aprovar missão"}/>}</Panel>;}
 return <div className={styles.shell}><aside className={styles.sidebar}><h1>LRNS <span>Command</span></h1><nav aria-label="Menu principal">{sections.map(s=><button key={s} aria-current={section===s?"page":undefined} onClick={()=>setSection(s)}>{s}{s==="Decisões"&&data&&<span className={styles.count}>{pending.length+reviewRows.length}</span>}</button>)}</nav><div className={styles.projectNav}><h2>Negócios</h2>{projects.map(p=><button key={p.id} aria-pressed={p.id===project} onClick={()=>{switchProject(p.id);setSection("Direção");}}>{p.name||p.id}</button>)}</div><a href="/dashboard">Painel existente</a></aside>
 <main className={styles.main}><header className={styles.heading}><div><h1>{section}</h1><p>{section==="Direção"?"Sala de trabalho das IAs":section==="Oportunidades"?"Pesquisa e avaliação pelas IAs":section==="Projetos"?"Acompanhamento das execuções":section==="Marketing"?"Aprovação de temas e conteúdos":section==="Decisões"?"Tudo o que precisa de uma decisão, num só lugar":"Acompanhar a independência do TVDE"}</p></div><button onClick={()=>{setError("");setReload(x=>x+1);}} disabled={busy}>Atualizar</button></header>
 {error&&<div className={styles.notice} role="alert">{error}{!data&&<> · <a href="/command">Entrar no Command</a></>}</div>}
 {!data&&!error&&<Empty>A carregar…</Empty>}
 {data&&<>
 {data.workspaceUnavailable&&<div className={styles.notice}>A nova central aguarda a migração da base de dados. As missões anteriores continuam acessíveis.</div>}
 {Object.values(data.truncated||{}).some(Boolean)&&<div className={styles.notice}>Limite de consulta atingido. Alguns registos antigos não estão visíveis; totais financeiros ficam indisponíveis se incompletos.</div>}
 {["Direção","Projetos","Marketing"].includes(section)&&<label className={styles.field}>Negócio<select value={project} onChange={e=>switchProject(e.target.value)}>{projects.map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></label>}
 {section==="Direção"&&<>
 <Panel title="Luiz · Direção"><form onSubmit={async e=>{e.preventDefault();if(await send({type:"direction",project,body}))setBody("");}}><textarea aria-label="Mensagem do Luiz" placeholder="Escreva sua ideia ou orientação…" value={body} onChange={e=>setBody(e.target.value)} maxLength={4000} required/><div className={styles.row}><small>{data.ready?.[project]?"Fila disponível; execução depende dos workers conectados.":"Sem dois fornecedores autorizados: a missão fica em rascunho."}</small><button className={styles.primary} disabled={busy||data.workspaceUnavailable||!project||!body.trim()}>Enviar às IAs</button></div></form></Panel>
 <div className={styles.aiGrid}>{[...new Set([...ai,...projectDiscussion.map(x=>x.actor).filter(a=>a!=="luiz")])].map(a=><Panel key={a} title={names[a]||a}><div className={styles.thread}>{projectDiscussion.filter(x=>x.actor===a||x.recipient===a||x.actor==="luiz").slice(0,15).reverse().map(x=><div key={x.id} className={styles.bubble}><b>{names[x.actor]||x.actor}</b><small>{date(x.created_at)}</small><p>{x.body}</p></div>)}{!projectDiscussion.some(x=>x.actor===a)&&<Empty>Ainda sem resposta registada desta IA.</Empty>}</div></Panel>)}</div>
 <Panel title="Conclusão conjunta">{projectLatest?.mission.review&&projectLatest.mission.status==="validated"?<><div className={styles.artifact}>{projectLatest.mission.artifact}</div><Evidence items={projectLatest.mission.review.evidence}/><Actions busy={busy} approve={()=>missionDecision(projectLatest,true)} reject={()=>missionDecision(projectLatest,false)} approveLabel="Aceitar entrega"/></>:<Empty>Uma conclusão só é apresentada após entrega e revisão independente.</Empty>}</Panel></>}
 {section==="Oportunidades"&&<div className={styles.split}><Panel title="Oportunidades para decidir">{opportunity.length?opportunity.map(r=><button className={styles.selection} aria-pressed={selectedOpp?.id===r.id} key={r.id} onClick={()=>setSelected(r.id)}><b>{r.payload.title}</b><small>{name(r.project_id)}</small></button>):<Empty>Nenhuma oportunidade enviada pelas IAs.</Empty>}</Panel><div>{selectedOpp?proposalCard(selectedOpp):<Panel title="Avaliação"><Empty>As propostas recebidas aparecerão aqui. A pesquisa recorrente ainda depende da ligação dos workers.</Empty></Panel>}</div></div>}
 {section==="Projetos"&&<><div className={styles.metrics}><Metric label="Em execução / fila" value={active.length}/><Metric label="Aguardam decisão" value={reviewRows.length+pending.length}/><Metric label="Bloqueados" value={missions.filter(r=>r.mission.status==="blocked").length}/></div><div className={styles.split}><Panel title="Projetos">{projects.map(p=><button className={styles.selection} aria-pressed={p.id===project} key={p.id} onClick={()=>switchProject(p.id)}><b>{p.name||p.id}</b><small>{labels[missions.find(r=>r.project_id===p.id)?.mission.status]||"Sem missão registada"}</small></button>)}</Panel><div><Panel title={current?.name||"Projeto"}>{projectLatest?<><ol className={styles.pipeline}>{stages.map((s,i)=><li key={s} data-active={i<=stage(projectLatest.mission.status)}>{s}</li>)}</ol><p>Estado: {labels[projectLatest.mission.status]}</p><p>Executor: {names[projectLatest.mission.executor]||projectLatest.mission.executor||"Não atribuído"} · Revisor: {names[projectLatest.mission.review?.provider]||projectLatest.mission.review?.provider||"Não atribuído"}</p></>:<Empty>Sem missão registada.</Empty>}</Panel>{projectMissions.map(missionCard)}</div></div></>}
 {section==="Marketing"&&<><div className={styles.aiGrid}><Panel title="1. Aprovar temas">{pending.filter(r=>r.kind==="theme"&&r.project_id===project).length?pending.filter(r=>r.kind==="theme"&&r.project_id===project).map(proposalCard):<Empty>Sem temas pendentes.</Empty>}</Panel><Panel title="2. Aprovar conteúdo final">{pending.filter(r=>r.kind==="content"&&r.project_id===project).length?pending.filter(r=>r.kind==="content"&&r.project_id===project).map(proposalCard):<Empty>Sem conteúdo pendente.</Empty>}</Panel></div><Panel title="Distribuição e resultados"><p>Pesquisa → Produção → Revisão → Publicação → Medição</p><Tag tone="warn">Conexões de publicação ainda não verificadas</Tag><div className={styles.metrics}><Metric label="Contactos qualificados" value="—"/><Metric label="Consultas agendadas" value="—"/><Metric label="Contratos celebrados" value="—"/></div></Panel></>}
 {section==="Decisões"&&<><Panel title={pending.length+reviewRows.length+" decisões pendentes"}>{!pending.length&&!reviewRows.length&&<Empty>Nenhuma ação necessária neste momento.</Empty>}</Panel>{pending.map(proposalCard)}{reviewRows.map(missionCard)}<Panel title="Histórico de decisões">{proposals.filter(r=>r.status!=="pending").slice(0,30).map(r=><div key={r.id} className={styles.row}><p>{r.payload.title} · {name(r.project_id)}</p><Tag tone={r.status==="approved"?"good":"bad"}>{r.status==="approved"?"Aprovado":"Rejeitado"}</Tag></div>)}</Panel></>}
 {section==="Resultados"&&<><Panel title="Meta mensal de rendimento líquido"><div className={styles.goal}><strong>€1.800</strong><div><b>Rendimento líquido apurado: {financeComplete?money(globalTotal.net):"—"}</b><progress value={financeComplete?Math.max(0,Math.min(globalTotal.net,180000)):0} max={180000}/><small>{financeComplete?money(Math.max(0,180000-globalTotal.net))+" restantes":"Sem dados confirmados no período (ou consulta incompleta)."}</small></div></div></Panel>
 <div className={styles.row}><label className={styles.field}>Mês<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label><label className={styles.field}>Detalhar negócio<select value={financeProject} onChange={e=>setFinanceProject(e.target.value)}><option value="">Todos os negócios</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name||p.id}</option>)}</select></label></div>
 <div className={styles.metrics}><Metric label="Receita recebida" value={amount(total.income)}/><Metric label="Despesas e provisões" value={amount(total.expense)}/><Metric label="Rendimento líquido" value={amount(total.net)}/></div>
 <Panel title="Resultado por negócio">{financeComplete?Object.entries(globalTotal.byProject).map(([id,v])=><div className={styles.row} key={id}><span>{name(id)}</span><b>{money(v)}</b></div>):<Empty>Sem receita ou despesa confirmada neste mês.</Empty>}</Panel>
 <Panel title="Detalhamento de custos"><p>Valores em EUR. Autorizações não são despesas; mensalidades das IAs já contratadas ficam fora dos custos adicionais do projeto.</p><div className={styles.metrics}><Metric label="Investimento acumulado confirmado" value={!data.truncated?.proposals&&proposals.some(r=>r.kind==="finance"&&r.status==="approved"&&(!financeProject||r.project_id===financeProject))?money(total.accumulatedExpense):"—"}/><Metric label="Autorizado único" value={data.truncated?.proposals?"—":money(total.approvedOneTime)}/><Metric label="Autorizado recorrente" value={data.truncated?.proposals?"—":money(total.approvedRecurring)}/><Metric label="Pendente único" value={data.truncated?.proposals?"—":money(total.pendingOneTime)}/><Metric label="Pendente recorrente" value={data.truncated?.proposals?"—":money(total.pendingRecurring)}/></div>
 <table><thead><tr><th>Categoria</th><th>Despesa confirmada acumulada</th></tr></thead><tbody>{categories.map(c=><tr key={c}><td>{catLabels[c]}</td><td>{data.truncated?.proposals||!costs.some(r=>r.kind==="finance"&&r.status==="approved")?"—":money(total.groups[c])}</td></tr>)}</tbody></table><h3>Registos e comprovativos</h3>{costs.filter(r=>["cost","finance"].includes(r.kind)).map(proposalCard)}{!costs.some(r=>["cost","finance"].includes(r.kind))&&<Empty>Ainda não existem registos de custos ou receitas. Nenhum valor é inventado.</Empty>}</Panel></>}
 </>}
 </main></div>;
}
