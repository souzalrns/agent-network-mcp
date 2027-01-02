-- Base local fictícia para painel-integracao.local.mjs. Nunca aplicar noutra base.
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create table project_state (id uuid primary key default gen_random_uuid(), project text not null, key text not null, value jsonb not null, updated_at timestamptz default now(), unique (project, key));
create table projects (id text primary key, name text, status text);
create table pendencias_negocio (id uuid primary key default gen_random_uuid(), titulo text, detalhe text, area_slug text, tipo text, prioridade text, prazo date, status text, bloqueado_por text, requer_intervencao_humana boolean default false, updated_at timestamptz default now());
create table dashboard_auth (id int primary key, password_hash text not null, updated_at timestamptz default now());
insert into projects values ('viannalegal','ViannaLegal','aberto'),('sst','SST Portugal','aberto'),('mesaflow','MesaFlow','aberto'),('marketing','Marketing','aberto'),('lrnsdigital','LRNSdigital','aberto'),('teste-a','Projeto de ensaio A','aberto'),('teste-b','Projeto de ensaio B','aberto'),('o-bode','O Bode','aberto'),('app-ficticia','Aplicação fictícia','ideia'),('vianna-gestao','PRIVADO-NAO-MOSTRAR','aberto');
insert into pendencias_negocio (titulo, area_slug, tipo, prioridade, status, bloqueado_por, requer_intervencao_humana) values
 ('Tarefa fictícia: rever o texto do ensaio','teste-a','acao','alta','pendente',null,false),
 ('Tarefa fictícia: escolher o tema','teste-a','autorizacao','media','pendente',null,true),
 ('Tarefa fictícia: ligar o canal','teste-a','bloqueio_externo','media','pendente','Resposta fictícia de terceiros',false),
 ('Tarefa fictícia já fechada','teste-a','acao','baixa','concluido',null,false),
 ('Tarefa fictícia do site','viannalegal','acao','alta','pendente',null,false),
 ('Tarefa fictícia da aplicação','app-ficticia','acao','media','pendente',null,false),
 ('Tarefa fictícia sem projeto','area-inventada','acao','baixa','pendente',null,false),
 ('PRIVADO-NAO-MOSTRAR','vianna-gestao','acao','alta','pendente',null,false);
insert into pendencias_negocio (titulo, detalhe, area_slug, tipo, prioridade, status) values
 ('Tarefa fictícia do jornal','Passos fictícios do jornal','o-bode','acao','alta','pendente'),
 ('Tarefa fictícia cancelada do jornal',null,'o-bode','acao','alta','cancelado');
grant usage on schema public to service_role;
