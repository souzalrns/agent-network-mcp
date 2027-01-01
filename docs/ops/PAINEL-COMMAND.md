# Painel do Command: integração

Junta num só ramo as entregas dos PRs #47 (motor, inventário, parada), #51 (decisões em Hoje) e #53 (comunicação). O #38 não foi integrado; os #49, #55, #56, #57 e #58 já estão em `main` e foram juntos neste ramo. Não muda o motor, não precisa de migração nova (a dos bilhetes, do #58, já foi aplicada segundo esse PR) e não traz dependências novas.

**Estado:** pronto para revisão. Não está em produção e nenhuma IA real correu.

## O que cada ecrã mostra

| Ecrã | Fonte | Regras |
|---|---|---|
| Hoje | `/api/command/decisions`, `/api/command/pausa` | Missões por autorizar e entregas validadas por registar. Autorizar só coloca na fila |
| Acessos | `/api/command` (`links`) | Um botão por endereço registado, agrupado como em Projetos. Só com sessão. O servidor só envia endereços de projetos que estão no catálogo visível |
| Portfólio e Negócios | `/api/command/inventory` (contrato v2) | Uma só vista; Negócios é o mesmo ecrã filtrado. As aplicações `app-…` da base de dados têm cartão em «Aplicações independentes» e não se repetem em «Outros registos». Fonte parcial ou indisponível fica escrita no ecrã |
| Projetos | Inventário e `/api/command?project=` | Próxima ação, tarefas, bloqueios, missões, execução, resultados e histórico |
| Projetos › O Bode | `/api/command/redacao` | Abre a redação com um bilhete de uso único (60 s). Sem sessão volta ao login; em falha diz que não abriu |
| Missões | `/api/command`, `/api/command/pausa` | Interruptor geral e do projeto. Ligar pede confirmação; parar não |
| Comunicação | `/api/command/coordination` | Horários como configuração registada; últimos registos da fila #52, com link |

- **Nunca há sucesso falso.** 401, 403, 409, 503 ou falta de resposta aparecem como falha, e o ecrã volta a ler o estado real. O estado dos interruptores vem sempre de uma leitura, nunca do botão. Se o interruptor não se conseguir ler, o ecrã diz «Estado por confirmar»; para os workers, conta como parado.
- **Rejeitar é definitivo:** usa a transição `block`, que já existia. Para retomar, cria-se outra missão.
- **Fiscalizar não está no painel.** É sempre feito por um fornecedor diferente do executor, e o servidor recusa a autorrevisão.
- **Pendências numa só lista:** «O que falta» vem do inventário, com o detalhe a abrir. As canceladas e concluídas ficam em «Fechadas», com o estado escrito, e não contam como abertas.
- **Limites à vista:** 50 missões e 50 mensagens por projeto, 100 decisões, 5 páginas da fila. Quando há mais, o ecrã diz «lista parcial». «Abrir missão no projeto» funciona também para as que já não cabem nas 50: a missão é lida por ID (`/api/command?project=&mission=`) e aparece à parte, em «Missão escolhida», com o estado do momento.
- **Comunicação:** se o GitHub falhar, diz indisponível e não mostra registos. `COMMAND_GITHUB_TOKEN` (só leitura) é opcional; sem ele usa-se a API pública, com limite baixo por hora. Linhas sobre a Vianna Gestão e segredos colados por engano são omitidos.

## Antes de ligar em produção
1. Confirmar `COMMAND_WORKERS` com `roles`. Sem esse campo a execução fica indisponível (503).
2. Confirmar os CLIs reais restritos e o custo adicional zero.
3. Só depois ligar o interruptor geral e o do projeto. Por omissão estão parados.

## Publicar o painel com a execução desligada
Integrar na `main` publica em produção. Só com autorização expressa do Luiz; quem publica não precisa de ver segredos.

**Antes**
1. Confirmar que o PR não tem conflito, que a `main` é a mesma que foi testada e que o CI está verde nesse commit. Se a `main` mudou, parar e repetir os testes.
2. Anotar o deploy de produção atual na Vercel: é o ponto de regresso.
3. Confirmar que nenhum worker está a correr nas máquinas que os têm. **A versão que está hoje na `main` não tem botão de parada**; a garantia, até publicar, é não haver worker a correr.

**Depois do deploy**
1. Entrar e ver em Hoje «Parada em todos os projetos». Se aparecer «Estado por confirmar» ou «Permitida», tocar em «Parar tudo» e só aceitar «Parada confirmada no geral». Sem essa confirmação, reverter.
2. Abrir Missões nos projetos com missões ativas e confirmar que nenhum mostra «Permitida neste projeto».
3. Ver Acessos, Portfólio, Projetos (O Bode: «O que falta» e um botão da redação) e Comunicação. O botão da redação cria um bilhete real: é o Luiz que o testa, na conta dele.
4. Não ligar nenhum interruptor.

**Reverter**
1. Na Vercel, voltar ao deploy anotado. Em alternativa, reverter o commit de integração num PR.
2. Não há dados a desfazer: o painel não muda tabelas. Os registos `command_execucao` ficam em `project_state` e a versão anterior ignora-os.
3. **A versão anterior não respeita a parada.** Antes de reverter, confirmar outra vez que nenhum worker está a correr.
4. Depois de um regresso pela Vercel, confirmar se a publicação automática da `main` ficou suspensa e só a retomar com a correção pronta.

**O que só se confirma em produção:** o valor de `COMMAND_WORKERS`, o estado real dos interruptores, o deploy de regresso e a entrada na redação verdadeira.

## Ensaio local
Postgres 16 em `/tmp`, porta 5544, com `tests/e2e/painel-integracao.local.sql`, `memory/command.sql`, `memory/dashboard-acesso.sql` e `memory/command-bilhetes.sql`, por esta ordem, e `grant select, insert, update, delete on all tables in schema public to service_role`. PostgREST com um segredo de teste, atrás de um proxy que retira `/rest/v1`. Uma redação fictícia: `node tests/e2e/redacao-falsa.mjs` (porta 3300). Depois `next build` e `next start -p 3200`, ambos com `EDITORIAL_URL=http://localhost:3300` (entra na política de segurança durante a compilação), e o segundo também com:

- `SUPABASE_URL` (o proxy) e `SUPABASE_SERVICE_ROLE_KEY` (JWT de teste com `role: service_role`);
- `COMMAND_WORKERS` com `executor-ficticio` (`execute`, segredo: 40 vezes `e`) e `fiscal-ficticio` (`review`, segredo: 40 vezes `f`), nos projetos `teste-a` e `teste-b`;
- `NODE_OPTIONS=--import=<repo>/tests/e2e/github-falso.mjs` e `GITHUB_FALSO_EM_FALHA=/tmp/pg/github-em-falha`.

`node tests/e2e/painel-integracao.local.mjs <pasta das capturas>` percorre o fluxo a 390 e 1280 px. As imagens em `docs/ops/painel/` são desse ensaio, só com dados fictícios.
