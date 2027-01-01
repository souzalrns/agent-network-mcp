-- Bilhetes de entrada: o Command abre a redação do jornal já com sessão, sem palavras-passe.
-- Uso único, 60 segundos, guardados só como hash. Só o servidor (service_role) lhes chega.
create table if not exists public.command_bilhetes (
  token_hash text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  destino    text not null check (destino in ('o-bode')),
  criado_em  timestamptz not null default now(),
  expira_em  timestamptz not null
);
alter table public.command_bilhetes enable row level security;
revoke all on public.command_bilhetes from public, anon, authenticated;
grant select, insert, delete on public.command_bilhetes to service_role;
