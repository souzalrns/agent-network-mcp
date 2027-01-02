-- Conteúdos que o dono aprova no Command (secção «Aprovações»). As IAs escrevem aqui; o ecrã só regista a decisão.
-- Nada neste repositório publica a partir desta tabela: aprovar é uma decisão registada, não uma ordem de envio.
create table if not exists public.command_aprovacoes (
  id           text primary key check (id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  project_id   text not null references public.projects(id) check (project_id <> 'vianna-gestao'),
  grupo        text not null check (length(trim(grupo)) between 1 and 120),
  titulo       text not null check (length(trim(titulo)) between 1 and 200),
  onde         text not null check (length(trim(onde)) between 1 and 300), -- canal e data prevista
  texto        text not null check (length(trim(texto)) between 1 and 8000),
  imagens      jsonb not null default '[]' check (jsonb_typeof(imagens) = 'array' and jsonb_array_length(imagens) <= 20), -- [{url, alt}]
  falta        text[] not null default '{}', -- o que ainda falta além da decisão do dono (ex.: aprovação da advogada)
  por_conferir text, -- preenchido = ainda não pode ser aprovado, com o motivo
  ordem        integer not null default 0,
  versao       integer not null default 1,
  decisao      text check (decisao in ('aprovada', 'alterar', 'recusada')),
  comentario   text check (length(comentario) <= 2000),
  decidida_em  timestamptz,
  criada_em    timestamptz not null default now(),
  check (decisao is null or por_conferir is null),
  check ((decisao is null) = (decidida_em is null))
);
-- Mudar o que foi mostrado anula a decisão: o dono só aprova o que viu.
create or replace function public.command_aprovacao_mudou() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.titulo, new.onde, new.texto, new.imagens, new.por_conferir) is distinct from (old.titulo, old.onde, old.texto, old.imagens, old.por_conferir) then
    new.versao := old.versao + 1; new.decisao := null; new.decidida_em := null;
  end if;
  return new;
end $$;
drop trigger if exists command_aprovacao_mudou on public.command_aprovacoes;
create trigger command_aprovacao_mudou before update on public.command_aprovacoes for each row execute function public.command_aprovacao_mudou();
alter table public.command_aprovacoes enable row level security;
revoke all on public.command_aprovacoes from public, anon, authenticated;
grant select, insert, update, delete on public.command_aprovacoes to service_role;
