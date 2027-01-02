# Painel do Command: integração

O menu só tem o que funciona (decisão do Luiz, 02/01/2027): Hoje, Aprovações, Acessos, Projetos, Portfólio, Comunicação e Chaves. Saíram Direção, Gabinete, Equipas (IA), Conhecimento, Recursos e custos, e os separadores vazios de cada projeto. Negócios, Missões, Autorizações e Auditoria repetiam outros ecrãs e foram absorvidos. Uma área nova só entra no menu quando mostrar dados reais.

**Um só lugar para decidir:** «Aprovações» tem as peças para aprovar e as missões das IAs para autorizar ou registar. «Hoje» conta-as; no projeto, um botão leva a «Aprovações».

## O que cada ecrã mostra

| Ecrã | Fonte | Regras |
|---|---|---|
| Hoje | `/api/command/decisions`, `/api/command/inventory` | Quantas decisões esperam e a tarefa de prioridade alta de cada projeto. Não decide nada |
| Aprovações | `/api/command/aprovacoes`, `/api/command/decisions` | Peças: aprovar não publica (ver `APROVACOES-COMMAND.md`). Missões: Missões por autorizar e entregas validadas por registar. Autorizar só coloca na fila |
| Acessos | `/api/command` (`links`) | Um botão por endereço registado, agrupado como em Projetos. Só com sessão. O servidor só envia endereços de projetos que estão no catálogo visível |
| Portfólio | `/api/command/inventory` (contrato v2) | O plano fica recolhido no fim. As aplicações `app-…` da base de dados têm cartão em «Aplicações independentes» e não se repetem em «Outros registos». Fonte parcial ou indisponível fica escrita no ecrã |
| Projetos | Inventário e `/api/command?project=` | Próxima ação, tarefas, bloqueios, missões, execução, resultados e histórico |
| Projetos › O Bode | `/api/command/redacao` | Abre a redação com um bilhete de uso único (60 s). Sem sessão volta ao login; em falha diz que não abriu |
| Projetos › Missões | `/api/command`, `/api/command/pausa` | Lista, detalhe com histórico e interruptores. Ligar pede confirmação; parar não |
| Chaves | `/api/command/chaves`, `/api/command/pausa` | Chave de cada IA e interruptor geral. O Gemini só executa; fiscalizar fica com o GPT e o Claude |
| Comunicação | `/api/command/coordination` | Horários como configuração registada; últimos registos da fila #52, com link |

- **Nunca há sucesso falso.** 401, 403, 409, 503 ou falta de resposta aparecem como falha, e o ecrã volta a ler o estado real. O estado dos interruptores vem sempre de uma leitura, nunca do botão. Se o interruptor não se conseguir ler, o ecrã diz «Estado por confirmar»; para os workers, conta como parado.
- **Rejeitar é definitivo:** usa a transição `block`, que já existia. Para retomar, cria-se outra missão.
- **Fiscalizar não está no painel.** É sempre feito por um fornecedor diferente do executor, e o servidor recusa a autorrevisão.
- **Pendências numa só lista:** «O que falta» vem do inventário, com o detalhe a abrir. As canceladas e concluídas ficam em «Fechadas», com o estado escrito, e não contam como abertas.
- **Limites à vista:** 50 missões e 50 mensagens por projeto, 100 decisões, 5 páginas da fila. Quando há mais, o ecrã diz «lista parcial». «Abrir missão no projeto» funciona também para as que já não cabem nas 50: a missão é lida por ID (`/api/command?project=&mission=`) e aparece à parte, em «Missão escolhida», com o estado do momento.
- **Comunicação:** se o GitHub falhar, diz indisponível e não mostra registos. `COMMAND_GITHUB_TOKEN` (só leitura) é opcional; sem ele usa-se a API pública, com limite baixo por hora. Linhas sobre a Vianna Gestão e segredos colados por engano são omitidos.

## Antes de ligar em produção
1. Criar as chaves no ecrã Chaves (os papéis são fixados em `lib/commandWorkers.js` e só valem em `teste-command`) ou confirmar `COMMAND_WORKERS` com `roles`. Sem esse campo, essas credenciais são ignoradas.
2. Confirmar os CLIs reais restritos e o custo adicional zero.
3. Só depois ligar o interruptor geral e o do projeto. Por omissão estão parados.

## Publicar o painel com a execução desligada
Integrar na `main` publica em produção. Só com autorização expressa do Luiz; quem publica não precisa de ver segredos.

**Antes**
1. Confirmar que o PR não tem conflito, que a `main` é a mesma que foi testada e que o CI está verde nesse commit. Se a `main` mudou, parar e repetir os testes.
2. Anotar o deploy de produção atual na Vercel: é o ponto de regresso.
3. Confirmar que nenhum worker está a correr: nas máquinas que os têm e, na base, sem reservas ativas em `command_missions` nem `usada_em` recente em `command_chaves`. **Há duas fontes de chaves** (`COMMAND_WORKERS` e `command_chaves`) e a versão anterior não tem botão de parada: o interruptor novo não serve de prova.

**Depois do deploy**
1. Entrar e ver em Chaves «Parada em todos os projetos». Se aparecer «Estado por confirmar» ou «Permitida», tocar em «Parar tudo» e só aceitar «Parada confirmada no geral». Sem essa confirmação, reverter.
2. Abrir Projetos › Missões nos projetos com missões ativas e confirmar que nenhum mostra «Permitida neste projeto».
3. Ver Acessos, Portfólio, Projetos (O Bode: «O que falta» e um botão da redação) e Comunicação. O botão da redação cria um bilhete real: é o Luiz que o testa, na conta dele.
4. Não ligar nenhum interruptor.

**Reverter**
1. Na Vercel, voltar ao deploy anotado. Em alternativa, reverter o commit de integração num PR.
2. Não há dados a desfazer: o painel não muda tabelas. Os registos `command_execucao` ficam em `project_state` e a versão anterior ignora-os.
3. **A versão anterior não respeita a parada.** Antes de reverter, repetir a confirmação do ponto 3 acima e revogar as chaves criadas no ecrã Chaves: a versão anterior aceita-as sem papéis.
4. Depois de um regresso pela Vercel, confirmar se a publicação automática da `main` ficou suspensa e só a retomar com a correção pronta.

**O que só se confirma em produção:** o valor de `COMMAND_WORKERS`, o estado real dos interruptores, o deploy de regresso e a entrada na redação verdadeira.

## Ensaio local
Postgres 16 em `/tmp`, porta 5544, com `tests/e2e/painel-integracao.local.sql`, `memory/command.sql`, `memory/dashboard-acesso.sql`, `memory/command-bilhetes.sql`, `memory/command-chaves.sql` e `memory/command-aprovacoes.sql`, por esta ordem, e `grant select, insert, update, delete on all tables in schema public to service_role`. PostgREST com um segredo de teste, atrás de um proxy que retira `/rest/v1`. Uma redação fictícia: `node tests/e2e/redacao-falsa.mjs` (porta 3300). Depois `next build` e `next start -p 3200`, ambos com `EDITORIAL_URL=http://localhost:3300` (entra na política de segurança durante a compilação), e o segundo também com:

- `SUPABASE_URL` (o proxy) e `SUPABASE_SERVICE_ROLE_KEY` (JWT de teste com `role: service_role`);
- `COMMAND_WORKERS` com `executor-ficticio` (`execute`, segredo: 40 vezes `e`) e `fiscal-ficticio` (`review`, segredo: 40 vezes `f`), nos projetos `teste-a` e `teste-b`;
- `NODE_OPTIONS=--import=<repo>/tests/e2e/github-falso.mjs` e `GITHUB_FALSO_EM_FALHA=/tmp/pg/github-em-falha`.

`node tests/e2e/painel-integracao.local.mjs <pasta das capturas>` percorre o fluxo a 390 e 1280 px.
