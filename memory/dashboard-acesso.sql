-- Acesso do proprietário: sessões revogáveis, limite de tentativas e recuperação
-- de senha por ligação de uso único. Pode ser reaplicada. Só o servidor
-- (service_role) lê estas tabelas; nunca guardam tokens, só o SHA-256 deles.
create table if not exists public.dashboard_sessoes (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  criada_em timestamptz not null default now(),
  expira_em timestamptz not null
);
create table if not exists public.dashboard_tentativas (
  id bigint generated always as identity primary key,
  tipo text not null check (tipo in ('login', 'recuperacao')),
  ip_hash text not null check (ip_hash ~ '^[0-9a-f]{64}$'),
  criada_em timestamptz not null default now()
);
create index if not exists dashboard_tentativas_idx on public.dashboard_tentativas (tipo, criada_em);
create table if not exists public.dashboard_recuperacoes (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  criada_em timestamptz not null default now(),
  expira_em timestamptz not null,
  usada_em timestamptz
);

alter table public.dashboard_auth enable row level security;
alter table public.dashboard_sessoes enable row level security;
alter table public.dashboard_tentativas enable row level security;
alter table public.dashboard_recuperacoes enable row level security;
revoke all on public.dashboard_auth, public.dashboard_sessoes, public.dashboard_tentativas, public.dashboard_recuperacoes
  from public, anon, authenticated;
grant select, insert, delete on public.dashboard_sessoes to service_role;
grant select, insert, delete on public.dashboard_tentativas to service_role;
grant select, insert, update, delete on public.dashboard_recuperacoes to service_role;
grant select, insert, update on public.dashboard_auth to service_role;

-- Reserva uma tentativa ANTES de verificar a senha, com lock, para que pedidos
-- simultâneos não ultrapassem o limite: 5 por origem e 100 no total, em 15 min.
create or replace function public.dashboard_reservar_tentativa(p_tipo text, p_ip_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare v_ip int; v_total int;
begin
  perform pg_catalog.pg_advisory_xact_lock(727401);
  delete from public.dashboard_tentativas where criada_em < pg_catalog.now() - interval '1 day';
  select count(*) filter (where ip_hash = p_ip_hash), count(*) into v_ip, v_total
    from public.dashboard_tentativas
    where tipo = p_tipo and criada_em > pg_catalog.now() - interval '15 minutes';
  if v_ip >= 5 or v_total >= 100 then return false; end if;
  insert into public.dashboard_tentativas (tipo, ip_hash) values (p_tipo, p_ip_hash);
  return true;
end $$;

-- Consome o token e troca a senha na mesma transação. Termina todas as sessões.
create or replace function public.dashboard_redefinir_senha(p_token_hash text, p_password_hash text)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if p_password_hash !~ '^[0-9a-f]{32}:[0-9a-f]{128}$' then raise exception 'hash invalido'; end if;
  update public.dashboard_recuperacoes set usada_em = pg_catalog.now()
    where token_hash = p_token_hash and usada_em is null and expira_em > pg_catalog.now();
  if not found then return false; end if;
  insert into public.dashboard_auth (id, password_hash, updated_at) values (1, p_password_hash, pg_catalog.now())
    on conflict (id) do update set password_hash = excluded.password_hash, updated_at = excluded.updated_at;
  delete from public.dashboard_sessoes where true;
  delete from public.dashboard_tentativas where true;
  return true;
end $$;

-- Prova de identidade: só quem entra na conta Supabase do projeto consegue
-- executar isto (SQL Editor, papel postgres). Nem a API nem o servidor podem.
create or replace function public.command_recuperar_acesso()
returns text language plpgsql security invoker set search_path = '' as $$
declare v_token text;
begin
  v_token := pg_catalog.replace(pg_catalog.gen_random_uuid()::text || pg_catalog.gen_random_uuid()::text, '-', '');
  delete from public.dashboard_recuperacoes where true;
  insert into public.dashboard_recuperacoes (token_hash, expira_em)
    values (pg_catalog.encode(pg_catalog.sha256(pg_catalog.convert_to(v_token, 'UTF8')), 'hex'), pg_catalog.now() + interval '15 minutes');
  return 'https://agent-network-mcp-oddn.vercel.app/command/recuperar#t=' || v_token;
end $$;

revoke all on function public.dashboard_reservar_tentativa(text, text) from public, anon, authenticated;
revoke all on function public.dashboard_redefinir_senha(text, text) from public, anon, authenticated;
revoke all on function public.command_recuperar_acesso() from public, anon, authenticated, service_role;
grant execute on function public.dashboard_reservar_tentativa(text, text) to service_role;
grant execute on function public.dashboard_redefinir_senha(text, text) to service_role;
