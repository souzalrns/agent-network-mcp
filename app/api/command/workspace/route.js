import {getClient} from "../../../../lib/memory.js";
import {sessaoValida} from "../../dashboard/_lib/session.js";
import {isCommandProject} from "../../../../lib/commandProjects.js";
import {commandWorkers,eligibleWorkers} from "../../../../lib/commandWorkers.js";
import {humanSchema} from "../../../../lib/commandWorkspace.mjs";
const json=(data,status=200)=>Response.json(data,{status,headers:{"Cache-Control":"no-store"}});
async function dbFor(request) {
  try { if(!await sessaoValida(request.headers.get("cookie"))) return json({error:"Inicia sessão no painel."},401); }
  catch{return json({error:"Autenticação indisponível."},503);}
  return getClient()??json({error:"Base de dados indisponível."},503);
}
async function projects(db) {
  const {data,error}=await db.from("projects").select("id,name,status").order("name");
  if(error) throw Error("projects");
  return data.filter(p=>isCommandProject(p.id));
}
export async function GET(request){
  const db=await dbFor(request); if(db instanceof Response)return db;
  try {
    const list=await projects(db); const ids=list.map(p=>p.id);
    if(!ids.length)return json({projects:list,proposals:[],discussion:[],missions:[]});
    const [p,d,m,legacy]=await Promise.all([
      db.from("command_proposals").select("*").in("project_id",ids).order("created_at",{ascending:false}).limit(1000),
      db.from("command_discussion").select("*").in("project_id",ids).order("created_at",{ascending:false}).limit(300),
      db.from("command_missions").select("id,project_id,mission,revision,created_at,updated_at").in("project_id",ids).order("updated_at",{ascending:false}).limit(300),
      db.from("command_messages").select("id,project_id,body,created_at").in("project_id",ids).order("created_at",{ascending:false}).limit(100)
    ]);
    if(m.error||legacy.error)return json({error:"Missões ou mensagens indisponíveis."},503);
    const workspaceUnavailable=Boolean(p.error||d.error);
    const proposals=p.data??[], discussion=[...(d.data??[]),...legacy.data.map(r=>({...r,actor:"luiz",recipient:"all"}))].sort((a,b)=>b.created_at.localeCompare(a.created_at));
    return json({projects:list,proposals,discussion,workspaceUnavailable,missions:m.data.map(r=>{const {lease,...mission}=r.mission;return {...r,mission};}),truncated:{proposals:workspaceUnavailable||proposals.length===1000,discussion:discussion.length>=300,missions:m.data.length===300},ready:Object.fromEntries(ids.map(id=>[id,eligibleWorkers(commandWorkers(),id).length>=2]))});
  }catch{return json({error:"Workspace indisponível."},503);}
}
export async function POST(request){
  const db=await dbFor(request); if(db instanceof Response)return db;
  const origin=request.headers.get("origin"), site=request.headers.get("sec-fetch-site");
  const protocol=request.headers.get("x-forwarded-proto")??new URL(request.url).protocol.slice(0,-1);
  const host=request.headers.get("host");
  if(!origin||(site?site!=="same-origin":origin!==protocol+"://"+host))return json({error:"Origem inválida."},403);
  const parsed=humanSchema.safeParse(await request.json().catch(()=>null));
  if(!parsed.success)return json({error:"Pedido inválido."},400);
  const v=parsed.data;
  try {
    if(!(await projects(db)).some(p=>p.id===v.project))return json({error:"Projeto indisponível."},403);
    const ready=eligibleWorkers(commandWorkers(),v.project).length>=2;
    const r=v.type==="direction"?await db.rpc("command_send_direction",{p_project:v.project,p_body:v.body,p_workers_ready:ready}):
      await db.rpc("command_decide_proposal",{p_id:v.id,p_project:v.project,p_approve:v.approve,p_workers_ready:ready});
    if(r.error)return json({error:"Não foi possível registar a decisão."},503);
    if(v.type==="decide"&&r.data!=="ok")return json({error:r.data==="theme_required"?"Aprova primeiro o tema correspondente.":"A decisão já foi alterada."},409);
    return json({ok:true});
  }catch{return json({error:"Workspace indisponível."},503);}
}
