import {getClient} from "../../../../../lib/memory.js";
import {authenticateWorker,commandWorkers} from "../../../../../lib/commandWorkers.js";
import {isCommandProject} from "../../../../../lib/commandProjects.js";
import {workerWorkspaceSchema} from "../../../../../lib/commandWorkspace.mjs";
const json=(d,status=200)=>Response.json(d,{status,headers:{"Cache-Control":"no-store"}});
const identity=r=>authenticateWorker(commandWorkers(),r.headers.get("authorization"));
async function allowed(db,worker,project){
  if(!isCommandProject(project)||!worker.projects.includes(project))return false;
  const {data,error}=await db.from("projects").select("id").eq("id",project).maybeSingle();
  return !error&&Boolean(data);
}
export async function GET(request){
  const worker=identity(request); if(!worker)return json({error:"Não autorizado."},401);
  const db=getClient(), project=new URL(request.url).searchParams.get("project");
  if(!db)return json({error:"Base indisponível."},503);
  if(!await allowed(db,worker,project))return json({error:"Projeto fora do âmbito."},403);
  const [d,p,m]=await Promise.all([
    db.from("command_discussion").select("*").eq("project_id",project).order("created_at",{ascending:false}).limit(100),
    db.from("command_proposals").select("*").eq("project_id",project).order("created_at",{ascending:false}).limit(100),
    db.from("command_missions").select("id,project_id,mission,updated_at").eq("project_id",project).order("updated_at",{ascending:false}).limit(50)
  ]);
  if(d.error||p.error||m.error)return json({error:"Workspace indisponível."},503);
  return json({discussion:d.data,proposals:p.data,missions:m.data.map(r=>{const {lease,...mission}=r.mission;return {...r,mission};})});
}
export async function POST(request){
  const worker=identity(request); if(!worker)return json({error:"Não autorizado."},401);
  const v=workerWorkspaceSchema.safeParse(await request.json().catch(()=>null));
  if(!v.success)return json({error:"Pedido inválido."},400);
  const q=v.data, project=q.type==="proposal"?q.proposal.project:q.project, db=getClient();
  if(!db)return json({error:"Base indisponível."},503);
  if(!await allowed(db,worker,project))return json({error:"Projeto fora do âmbito."},403);
  if(q.type==="proposal"&&q.proposal.kind==="content"){
    const {data,error}=await db.from("command_proposals").select("id").eq("id",q.proposal.themeId).eq("project_id",project).eq("kind","theme").eq("status","approved").maybeSingle();
    if(error||!data)return json({error:"Tema aprovado obrigatório."},409);
  }
  const r=q.type==="message"?await db.from("command_discussion").insert({project_id:project,actor:worker.provider,recipient:q.recipient,body:q.body}):
    await db.from("command_proposals").insert({project_id:project,provider:worker.provider,kind:q.proposal.kind,payload:q.proposal});
  return r.error?json({error:"Não foi possível registar (ou origem duplicada)."},409):json({ok:true},201);
}
