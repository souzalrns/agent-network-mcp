-- Chaves das IAs que trabalham no Command (workers). A chave nasce no navegador do dono e nunca chega ao
-- servidor: aqui só entra o SHA-256. Junta-se à variável COMMAND_WORKERS; para a mesma IA, vale esta tabela.
create table if not exists public.command_chaves (
  provider     text primary key check (provider ~ '^[a-z][a-z0-9-]{0,39}$'),
  token_sha256 text not null unique check (token_sha256 ~ '^[0-9a-f]{64}$'),
  projects     text[] not null check (cardinality(projects) between 1 and 50),
  criada_em    timestamptz not null default now(),
  usada_em     timestamptz,
  revogada_em  timestamptz -- a linha fica: impede que uma chave antiga da mesma IA, em COMMAND_WORKERS, volte a valer
);
alter table public.command_chaves enable row level security;
revoke all on public.command_chaves from public, anon, authenticated;
grant select, insert, update, delete on public.command_chaves to service_role;
