import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {proposalSchema,workerWorkspaceSchema,humanSchema,summarizeLedger} from "../lib/commandWorkspace.mjs";
const base={project:"viannalegal",title:"Teste",summary:"Resumo",recommendation:"Avaliar",evidence:["Fonte de teste"]};
test("worker proposals require evidence and reject arbitrary fields",()=>{
 const p={...base,kind:"opportunity",nextStep:"Validar",amountCents:0,timeframe:"7 dias",risks:[]};
 assert.equal(proposalSchema.safeParse(p).success,true);
 assert.equal(proposalSchema.safeParse({...p,evidence:[]}).success,false);
 assert.equal(proposalSchema.safeParse({...p,approved:true}).success,false);
 assert.equal(proposalSchema.safeParse({...p,amountCents:-1}).success,false);
});
test("theme and content cannot carry paid amounts; content requires approved-theme reference",()=>{
 assert.equal(proposalSchema.safeParse({...base,kind:"theme",nextStep:"Produzir",channels:["site"],amountCents:100}).success,false);
 assert.equal(proposalSchema.safeParse({...base,kind:"content",nextStep:"Preparar",artifact:"Conteúdo",amountCents:0,legalReviewRequired:true}).success,false);
});
test("worker cannot decide on behalf of Luiz or spoof author",()=>{
 assert.equal(workerWorkspaceSchema.safeParse({type:"decide",project:"p",approve:true}).success,false);
 assert.equal(workerWorkspaceSchema.safeParse({type:"message",project:"p",body:"x",actor:"luiz"}).success,false);
 assert.equal(humanSchema.safeParse({type:"direction",project:"p",body:"pesquisar"}).success,true);
});
test("financial totals separate real approved receipts and costs from proposed or authorized costs",()=>{
 const rows=[
 {kind:"finance",status:"approved",project_id:"a",payload:{direction:"income",amountCents:90000,occurredOn:"2026-12-01",category:"other"}},
 {kind:"finance",status:"approved",project_id:"a",payload:{direction:"expense",amountCents:30000,occurredOn:"2026-12-02",category:"operations"}},
 {kind:"finance",status:"approved",project_id:"a",payload:{direction:"expense",amountCents:1000,occurredOn:"2026-11-02",category:"marketing"}},
 {kind:"finance",status:"pending",project_id:"a",payload:{direction:"income",amountCents:50000,occurredOn:"2026-12-01"}},
 {kind:"cost",status:"approved",payload:{amountCents:9000,recurring:true}},
 {kind:"cost",status:"pending",payload:{amountCents:500,recurring:false}}
 ];
 const r=summarizeLedger(rows,"2026-12");
 assert.equal(r.income,90000);assert.equal(r.expense,30000);assert.equal(r.net,60000);
 assert.equal(r.accumulatedExpense,31000);assert.equal(r.approvedRecurring,9000);assert.equal(r.pendingOneTime,500);
 assert.equal(r.groups.operations,30000);assert.equal(r.byProject.a,60000);
 assert.equal(summarizeLedger([],"2026-12").hasData,false);
});
test("SQL guards approval atomically, enforces zero additional budget and service role",()=>{
 const sql=readFileSync(new URL("../memory/command-workspace.sql",import.meta.url),"utf8");
 assert.match(sql,/for update/);assert.match(sql,/r.status<>'pending'/);assert.match(sql,/theme_required/);
 assert.match(sql,/'additionalBudget',0/);assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on function public.command_decide_proposal/);
});
