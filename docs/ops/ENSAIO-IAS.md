# Ensaio Claude executor + GPT/Codex fiscalizador

**Estado: ensaiado em ambiente local com IAs simuladas. Nenhuma IA real correu e nada está ligado em produção.**

## Peças
| Peça | Ficheiro | Estado |
|---|---|---|
| Executor (`anthropic`) | `scripts/command-worker-claude.mjs` | Novo. Só texto, sem ferramentas, sem MCP |
| Fiscalizador (`openai`) | `scripts/command-worker-openai.mjs` | Já existia |
| Fila, reservas, histórico | `app/api/command/worker` | Já existia; ganhou `role: "execute"` e a parada |
| Botão de parada | `GET/POST /api/command/pausa` | Novo. Geral e por projeto. **Parado por omissão** |
| Leitura da fila de trabalho | `scripts/fila-trabalho.mjs` | Novo. Só leitura |

Os dois workers usam a quota dos planos já pagos e recusam-se a correr se encontrarem uma chave de API no ambiente.

## Resultado do ensaio (28/12/2026)
Scripts e rota reais, Postgres 16 e PostgREST 12, executáveis `claude` e `codex` falsos:

| Critério do plano | Resultado |
|---|---|
| 10 missões de teste | 10 validadas |
| 3 recusas intencionais | 3 recusadas com evidência, corrigidas e validadas à segunda |
| Dois fornecedores, sem autorrevisão | Executor não revê; fiscalizador não executa |
| Permissões por projeto | Projeto alheio 403; credencial desconhecida 401 |
| Retoma após interrupção | Outra sessão retoma; entrega atrasada recusada (409); uma só entrega no histórico |
| Parada | Trava os dois workers e recusa entregas em curso (423) |
| Limites | Três reservas expiradas bloqueiam a missão |
| Cópia de segurança | Restaurada noutra base e idêntica |

Repetir: `tests/e2e/ensaio-ias.local.mjs` (`ENSAIO_URL`, `ENSAIO_BIN`), com `memory/command.sql` e `project_state` num Postgres local.

**Capacidades por credencial (29/12/2026):** cada credencial de `COMMAND_WORKERS` leva agora `roles`; o servidor recusa (403) o que ela não pode fazer, seja qual for o papel pedido. Coberto por `tests/commandWorkerCapacidades.test.mjs`, na rota real com base simulada. Para repetir o ensaio, `COMMAND_WORKERS` precisa de `roles` (`["execute"]` no executor, `["review"]` no fiscalizador).

**Repetido em 29/12/2026**, já com `roles` e parada por projeto (Postgres 16, PostgREST 12.2.3, `next start`, IAs falsas): os 20 pontos do ensaio passam. O servidor deve correr com `--keepAliveTimeout 120000`; sem isso o próprio teste perde a ligação enquanto espera pelos workers.

**Parada e concorrência (29/12/2026):** `tests/commandParada.test.mjs` mete a parada entre cada par de passos do worker. `tests/e2e/parada-concorrencia.local.mjs` repete-o com pedidos simultâneos em Postgres e PostgREST reais: em 100 voltas, 813 pedidos com gravação, 987 sem gravação e 0 mudanças depois de a parada estar confirmada. Sem a barreira de `lib/commandPausa.js`, o mesmo teste encontra mudanças indevidas em 68 das 100 voltas.

**Parar e religar ao mesmo tempo (29/12/2026):** o mesmo ficheiro cruza agora a parada com um pedido de ligar no mesmo âmbito, geral e por projeto. Em 100 voltas: 40 paradas confirmadas, 60 conflitos (409) e 0 confirmações falsas. Sem a verificação final de `lib/commandPausa.js`, 58 das 100 respondiam 200 com a execução ligada.

**O que isto não prova:** a qualidade das respostas do Claude e do Codex reais, a sessão deles na máquina onde vão correr, nem uma cópia de segurança da base de produção.

## Como uma sessão nova retoma o trabalho
`node scripts/fila-trabalho.mjs 45` devolve a próxima caixa por fazer da issue, por prioridade. O estado vive no GitHub: marcar a caixa é o que faz a sessão seguinte avançar. Testado com texto de exemplo (caixa feita → passa à seguinte). **Abrir uma issue não aciona nenhuma IA.**

Para acionar, há três opções:
- **A. Manual (como hoje).** O Luiz manda a IA ler a issue. Sem risco e sem custo.
- **B. Tarefa agendada no Claude**, uma vez por dia, que lê a fila e só executa tarefas marcadas como autorizadas. Usa a quota do plano. **RECOMENDADA depois do login recuperado e da revisão deste PR:** aproveita o que já está pago e não precisa de servidor.
- **C. Servidor próprio sempre ligado.** Exige máquina e manutenção; a anterior perdeu-se. Não recomendada agora.

## Para passar ao ensaio com IAs reais
1. Login do Command recuperado e PR do acesso em produção.
2. Revisão deste PR pelo GPT.
3. Autorização do Luiz para um projeto de teste, com dados fictícios.
4. Claude e Codex com sessão iniciada numa máquina dele.

## Revisão do PR #44 (28/12/2026)
Telefone (390 px) e computador (1280 px), 13 áreas, sem sessão:
- Sem erros de JavaScript, sem transbordo lateral, botões com 44 px, sem nomes privados na demonstração, um só pedido à API (401).
- **Por corrigir (GPT):** Direção, Gabinete, Equipas (IA), Conhecimento e Recursos e custos aparecem no menu mas estão vazias. O plano pede para não apresentar áreas vazias como prontas. Sugestão: escondê-las até terem conteúdo. «Negócios» mostra o mesmo que «Portfólio».
