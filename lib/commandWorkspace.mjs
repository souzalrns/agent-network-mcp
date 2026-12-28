import { z } from "zod";

export const categories = ["development","infrastructure","operations","marketing","tax","other"];
export const providers = ["openai","anthropic","gemini"];
const text = (max=4000) => z.string().trim().min(1).max(max);
const project = text(200);
const cents = z.number().int().min(0).max(100000000);
const evidence = z.array(text(1000)).min(1).max(20);
const base = { project, title: text(160), summary: text(), recommendation: text(1000), evidence };
const costs = { amountCents: cents, category: z.enum(categories), recurring: z.boolean() };
export const proposalSchema = z.discriminatedUnion("kind", [
  z.object({...base, kind:z.literal("opportunity"), nextStep:text(1000), amountCents:cents, timeframe:text(120), priority:z.number().int().min(0).max(100).default(0), risks:z.array(text(500)).max(10)}).strict(),
  z.object({...base, kind:z.literal("theme"), nextStep:text(1000), channels:z.array(text(80)).min(1).max(10), amountCents:z.literal(0)}).strict(),
  z.object({...base, kind:z.literal("content"), nextStep:text(1000), themeId:z.string().uuid(), artifact:text(12000), legalReviewRequired:z.boolean(), amountCents:z.literal(0)}).strict(),
  z.object({...base, kind:z.literal("cost"), ...costs, alternatives:z.array(text(500)).min(1).max(10), benefit:text(1000)}).strict(),
  z.object({...base, kind:z.literal("finance"), amountCents:cents.positive(), category:z.enum(categories), direction:z.enum(["income","expense"]), occurredOn:z.string().date(), sourceRef:text(250)}).strict()
]);
export const humanSchema = z.discriminatedUnion("type", [
  z.object({type:z.literal("direction"), project, body:text()}).strict(),
  z.object({type:z.literal("decide"), project, id:z.string().uuid(), approve:z.boolean()}).strict()
]);
export const workerWorkspaceSchema = z.discriminatedUnion("type", [
  z.object({type:z.literal("proposal"), proposal:proposalSchema}).strict(),
  z.object({type:z.literal("message"), project, body:text(), recipient:z.enum(["all",...providers]).default("all")}).strict()
]);
export function summarizeLedger(rows, month) {
  const valid = rows.filter(r=>r.status==="approved" && r.kind==="finance");
  const monthRows = valid.filter(r=>r.payload.occurredOn?.startsWith(month+"-"));
  const sum=(list,direction)=>list.filter(r=>r.payload.direction===direction).reduce((a,r)=>a+r.payload.amountCents,0);
  const income=sum(monthRows,"income"), expense=sum(monthRows,"expense");
  const groups=Object.fromEntries(categories.map(c=>[c,sum(valid.filter(r=>r.payload.category===c),"expense")]));
  const byProject={};
  for(const row of monthRows) byProject[row.project_id]=(byProject[row.project_id]||0)+(row.payload.direction==="income"?1:-1)*row.payload.amountCents;
  const authorized=rows.filter(r=>r.kind==="cost"&&r.status==="approved");
  const pending=rows.filter(r=>r.kind==="cost"&&r.status==="pending");
  return {hasData:monthRows.length>0, income, expense, net:income-expense, groups, byProject,
    accumulatedExpense:sum(valid,"expense"),
    approvedOneTime:authorized.filter(r=>!r.payload.recurring).reduce((a,r)=>a+r.payload.amountCents,0),
    approvedRecurring:authorized.filter(r=>r.payload.recurring).reduce((a,r)=>a+r.payload.amountCents,0),
    pendingOneTime:pending.filter(r=>!r.payload.recurring).reduce((a,r)=>a+r.payload.amountCents,0),
    pendingRecurring:pending.filter(r=>r.payload.recurring).reduce((a,r)=>a+r.payload.amountCents,0)};
}
