-- Additive, service-role-only. Apply AFTER command.sql. No data migration or secret.
create table if not exists public.command_proposals (
  id uuid primary key default gen_random_uuid(),
  project_id text not null,
  provider text not null,
  kind text not null check (kind in ('opportunity','theme','content','cost','finance')),
  payload jsonb not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists command_proposals_project_idx on public.command_proposals(project_id,created_at desc);
create unique index if not exists command_finance_source_idx on public.command_proposals(project_id,(payload->>'sourceRef')) where kind='finance' and status <> 'rejected';
create table if not exists public.command_discussion (
  id uuid primary key default gen_random_uuid(),
  project_id text not null,
  actor text not null,
  recipient text not null default 'all',
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index if not exists command_discussion_project_idx on public.command_discussion(project_id,created_at desc);
alter table public.command_proposals enable row level security;
alter table public.command_discussion enable row level security;
revoke all on public.command_proposals,public.command_discussion from public,anon,authenticated;
grant select,insert,update on public.command_proposals to service_role;
grant select,insert on public.command_discussion to service_role;

-- Atomic approval: one decision can enqueue at most one mission.
-- Content approval never unlocks actual publishing or spends money.
create or replace function public.command_decide_proposal(p_id uuid,p_project text,p_approve boolean,p_workers_ready boolean)
returns text language plpgsql security invoker set search_path=public as $$
declare r public.command_proposals%rowtype; objective text;
begin
  select * into r from public.command_proposals where id=p_id and project_id=p_project for update;
  if not found or r.status<>'pending' then return 'conflict'; end if;
  if p_approve and r.kind='content' and not exists (
    select 1 from public.command_proposals t where t.id::text=r.payload->>'themeId' and t.project_id=p_project and t.kind='theme' and t.status='approved'
  ) then return 'theme_required'; end if;
  update public.command_proposals set status=case when p_approve then 'approved' else 'rejected' end,decided_at=now() where id=p_id;
  if p_approve and r.kind in ('opportunity','theme','content') then
    objective := case r.kind when 'opportunity' then 'Validar oportunidade comercial: ' when 'theme' then 'Produzir materiais (não publicar): ' else 'Preparar pacote de publicação (não publicar sem integração autorizada e validação jurídica quando aplicável): ' end || (r.payload->>'title') || E'\n' || coalesce(r.payload->>'nextStep','') || E'\n' || coalesce(r.payload->>'artifact','');
    insert into public.command_missions(project_id,mission) values(p_project,jsonb_build_object(
      'status',case when p_workers_ready then 'queued' else 'draft' end,
      'objective',left(objective,16000),'criteria',jsonb_build_array('Entregar evidência verificável e limites','Não contratar serviços, gastar, publicar ou transferir dados sem autorização específica','Indicar próximo passo e bloqueios'),
      'additionalBudget',0,'proposalId',p_id));
  end if;
  return 'ok';
end $$;
revoke all on function public.command_decide_proposal(uuid,text,boolean,boolean) from public,anon,authenticated;
grant execute on function public.command_decide_proposal(uuid,text,boolean,boolean) to service_role;

create or replace function public.command_send_direction(p_project text,p_body text,p_workers_ready boolean)
returns void language plpgsql security invoker set search_path=public as $$
begin
  insert into public.command_discussion(project_id,actor,recipient,body) values(p_project,'luiz','all',p_body);
  insert into public.command_missions(project_id,mission) values(p_project,jsonb_build_object(
    'status',case when p_workers_ready then 'queued' else 'draft' end,
    'objective','Deliberar sobre a instrução do Luiz (proposta apenas, sem alterações externas): '||p_body,
    'criteria',jsonb_build_array('Avaliar alternativas e discordâncias com evidência','Explicar distribuição, custos e riscos','Propor próximo passo para decisão humana; não executar ações externas'),
    'additionalBudget',0));
end $$;
revoke all on function public.command_send_direction(text,text,boolean) from public,anon,authenticated;
grant execute on function public.command_send_direction(text,text,boolean) to service_role;
