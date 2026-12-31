# Painel do Command: integração

Junta num só ramo as entregas dos PRs #47 (motor, inventário, parada), #51 (decisões em Hoje) e #53 (comunicação). O #38 não foi integrado; os #49, #55, #56 e #57 já estão em `main` e foram juntos neste ramo. Não muda o motor, não precisa de migração e não traz dependências novas.

**Estado:** pronto para revisão. Não está em produção e nenhuma IA real correu.

## O que cada ecrã mostra

| Ecrã | Fonte | Regras |
|---|---|---|
| Hoje | `/api/command/decisions`, `/api/command/pausa` | Missões por autorizar e entregas validadas por registar. Autorizar só coloca na fila |
| Acessos | `/api/command` (`links`) | Um botão por endereço registado, agrupado como em Projetos. Só com sessão |
| Portfólio e Negócios | `/api/command/inventory` (contrato v2) | Uma só vista; Negócios é o mesmo ecrã filtrado. As aplicações `app-…` da base de dados têm cartão em «Aplicações independentes» e não se repetem em «Outros registos». Fonte parcial ou indisponível fica escrita no ecrã |
| Projetos | Inventário e `/api/command?project=` | Próxima ação, tarefas, bloqueios, missões, execução, resultados e histórico |
| Missões | `/api/command`, `/api/command/pausa` | Interruptor geral e do projeto. Ligar pede confirmação; parar não |
| Comunicação | `/api/command/coordination` | Horários como configuração registada; últimos registos da fila #52, com link |

- **Nunca há sucesso falso.** 401, 403, 409, 503 ou falta de resposta aparecem como falha, e o ecrã volta a ler o estado real. O estado dos interruptores vem sempre de uma leitura, nunca do botão. Se o interruptor não se conseguir ler, o ecrã diz «Estado por confirmar»; para os workers, conta como parado.
- **Rejeitar é definitivo:** usa a transição `block`, que já existia. Para retomar, cria-se outra missão.
- **Fiscalizar não está no painel.** É sempre feito por um fornecedor diferente do executor, e o servidor recusa a autorrevisão.
- **Limites à vista:** 50 missões e 50 mensagens por projeto, 100 decisões, 5 páginas da fila. Quando há mais, o ecrã diz «lista parcial». «Abrir missão no projeto» funciona também para as que já não cabem nas 50: a missão é lida por ID (`/api/command?project=&mission=`) e aparece à parte, em «Missão escolhida», com o estado do momento.
- **Comunicação:** se o GitHub falhar, diz indisponível e não mostra registos. `COMMAND_GITHUB_TOKEN` (só leitura) é opcional; sem ele usa-se a API pública, com limite baixo por hora. Linhas sobre a Vianna Gestão e segredos colados por engano são omitidos.

## Antes de ligar em produção
1. Confirmar `COMMAND_WORKERS` com `roles`. Sem esse campo a execução fica indisponível (503).
2. Confirmar os CLIs reais restritos e o custo adicional zero.
3. Só depois ligar o interruptor geral e o do projeto. Por omissão estão parados.

## Ensaio local
Postgres 16 em `/tmp`, porta 5544, com `tests/e2e/painel-integracao.local.sql`, `memory/command.sql` e `memory/dashboard-acesso.sql`, por esta ordem, e `grant select, insert, update, delete on all tables in schema public to service_role`. PostgREST com um segredo de teste, atrás de um proxy que retira `/rest/v1`. Depois `next build` e `next start -p 3200` com:

- `SUPABASE_URL` (o proxy) e `SUPABASE_SERVICE_ROLE_KEY` (JWT de teste com `role: service_role`);
- `COMMAND_WORKERS` com `executor-ficticio` (`execute`, segredo: 40 vezes `e`) e `fiscal-ficticio` (`review`, segredo: 40 vezes `f`), nos projetos `teste-a` e `teste-b`;
- `NODE_OPTIONS=--import=<repo>/tests/e2e/github-falso.mjs` e `GITHUB_FALSO_EM_FALHA=/tmp/pg/github-em-falha`.

`node tests/e2e/painel-integracao.local.mjs <pasta das capturas>` percorre o fluxo a 390 e 1280 px. As imagens em `docs/ops/painel/` são desse ensaio, só com dados fictícios.
