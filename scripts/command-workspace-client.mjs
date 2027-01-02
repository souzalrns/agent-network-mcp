#!/usr/bin/env node
// Lightweight one-shot bridge: no model calls, no scheduler, no paid API.
// Reads one JSON request from stdin ("read" with project, or validated proposal/message).
import {workerWorkspaceSchema} from "../lib/commandWorkspace.mjs";
const {COMMAND_URL,COMMAND_WORKER_TOKEN}=process.env;
if(!COMMAND_URL||!COMMAND_WORKER_TOKEN||process.env.COMMAND_ZERO_COST_CONFIRMED!=="1"){
  console.error("Configuração da central e custo adicional zero obrigatórios.");process.exit(1);
}
try{
  let raw=""; for await(const chunk of process.stdin){raw+=chunk;if(raw.length>64000)throw Error("Pedido demasiado grande.");}
  const job=JSON.parse(raw);
  const base=new URL("/api/command/workspace/worker",COMMAND_URL);
  if(base.protocol!=="https:"&&!(base.protocol==="http:"&&["localhost","127.0.0.1"].includes(base.hostname)))throw Error("HTTPS obrigatório.");
  const read=job.type==="read";
  if(read){if(typeof job.project!=="string"||!job.project.trim())throw Error("Projeto obrigatório.");base.searchParams.set("project",job.project);}
  else if(!workerWorkspaceSchema.safeParse(job).success)throw Error("Pedido inválido.");
  const result=await fetch(base,{method:read?"GET":"POST",headers:{Authorization:"Bearer "+COMMAND_WORKER_TOKEN,"Content-Type":"application/json"},body:read?undefined:JSON.stringify(job),signal:AbortSignal.timeout(20000),redirect:"error"});
  const data=await result.json();console.log(JSON.stringify(data));if(!result.ok)process.exitCode=1;
}catch(e){console.error(e.message);process.exitCode=1;}
