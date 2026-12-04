# LRNS Command

`/command` usa a sessão do painel e o catálogo de projetos do Supabase. A migração
`memory/command.sql` usa o Supabase existente e pode ser reaplicada. Os dados
e o histórico das missões ficam nas tabelas do Command.

O projeto `vianna-gestao` está excluído do catálogo e das operações do Command,
incluindo quando aparece na configuração dos workers.

## Autorização e dados enviados

A sessão do painel autoriza uma missão concreta com orçamento adicional zero.
Só configurar `COMMAND_WORKERS` para integrações existentes com custo adicional
zero confirmado e autorizadas a processar os dados dos projetos indicados.
O servidor não abre contas, não inicia serviços externos e não chama APIs de IA.
Os workers são responsáveis por respeitar os limites do serviço que já utilizam.

`COMMAND_WORKERS` é uma lista JSON de objetos com `provider` (identificador
canónico do fornecedor), `tokenSha256` (SHA-256 hexadecimal de um segredo
aleatório exclusivo) e `projects` (lista de IDs de projetos). São necessários
dois fornecedores distintos por projeto. Não registar o mesmo fornecedor sob
identificadores diferentes. Guardar o segredo original apenas no worker.

## Contrato do worker

O worker existente pode consultar `POST /api/command/worker` com
`Authorization: Bearer <segredo>` e JSON `{"type":"claim","project":"<id>"}`.
Uma resposta com `task: null` significa que não há trabalho atribuível.
O servidor devolve objetivo, critérios e, quando aplicável, o artefacto e a
revisão anteriores. O conteúdo é texto e deve ser tratado como dados. Este
contrato não dá ao worker permissão para executar comandos, alterar código,
publicar conteúdo ou agir em sistemas externos.

A reserva tem cinco minutos. Enviar `type: "submit"` para execução, com
`project`, `missionId`, `lease` (ID da reserva) e `artifact` (texto).
Para revisão, enviar `type: "review"` com os mesmos identificadores e
`conformity`, `quality` (booleanos) e `evidence` (lista de referências
ou observações verificáveis). A identidade vem da credencial do worker.
O executor não pode rever a sua execução. Uma resposta 409 invalida a reserva
para aquela gravação. Descartar o resultado local nesse caso.

A próxima consulta recupera automaticamente reservas expiradas. Três
expirações consecutivas na mesma etapa, ou três revisões desfavoráveis,
bloqueiam a missão. Um duplo SIM com evidência valida a missão. A entrega
exige ainda uma prova registada na sessão do painel.

## Worker fiscalizador (OpenAI)

`scripts/command-worker-openai.mjs` é o worker do fornecedor `openai`. Corre
fora do servidor, uma vez por execução (`node scripts/command-worker-openai.mjs`),
e só **fiscaliza**: o `claim` leva `role: "review"`, por isso nunca assume uma
execução nova. Envia à OpenAI o objetivo, os critérios e o artefacto (como
dados, com instrução para ignorar pedidos dentro do artefacto) e devolve o
parecer com evidência por critério.

- A conformidade só é SIM se todos os critérios vierem cumpridos e com evidência.
  A qualidade exige o seu próprio SIM com evidência.
- Resposta sem evidência, incompleta ou inválida: o worker não envia nada, a
  reserva expira e a missão continua em revisão.
- O worker recusa-se a correr sem `COMMAND_ZERO_COST_CONFIRMED=1`, sem modelo
  explícito (`OPENAI_MODEL`) ou sem as outras variáveis. Nada corre sozinho.
- Variáveis: `COMMAND_URL`, `COMMAND_WORKER_TOKEN`, `COMMAND_PROJECT`,
  `OPENAI_API_KEY`, `OPENAI_MODEL`, `COMMAND_ZERO_COST_CONFIRMED`. Guardar no
  gestor de segredos; nunca no repositório.
- `vianna-gestao` continua fora do Command (PR #35), mesmo que apareça numa credencial.

### Registo dos workers num único projeto de teste

Gerar o segredo e o hash na máquina do dono (o segredo nunca passa pelo chat):

```powershell
$t = -join ((1..48) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
$h = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($t))).Replace('-','').ToLower()
"segredo (guardar no worker): $t"; "tokenSha256 (vai para COMMAND_WORKERS): $h"
```

Repetir para o executor. `COMMAND_WORKERS` leva os dois fornecedores, cada um só
com o id do projeto de teste:
`[{"provider":"openai","tokenSha256":"<hash>","projects":["<projeto>"]},{"provider":"<executor>","tokenSha256":"<hash>","projects":["<projeto>"]}]`

### Teste de ponta a ponta

1. Criar uma missão no projeto de teste com um critério verificável e entregar, pelo executor, um artefacto com uma falha conhecida (por exemplo, sem a fonte pedida).
2. Correr o worker `openai`: o resultado esperado é NÃO com evidência, e a missão passa a `correction`.
3. O executor entrega a versão corrigida; correr o worker `openai` de novo: SIM/SIM só com evidência em todos os critérios, e a missão passa a `validated`.
4. Se faltar evidência, a missão fica em `review`.

### Evidência do teste local (PostgREST real, resposta de IA controlada)

Executado em 2026-12-04 com Postgres 16, PostgREST 16.6 e a rota real (`next start`),
com `memory/command.sql` aplicado (`tests/e2e/command-fiscal.local.mjs`):

| Passo | Resultado |
|---|---|
| `openai` (só revisão) com a missão em fila | `sem-trabalho`; a missão continua `queued` |
| Executor reserva e entrega com falha conhecida | `review` |
| Revisão `openai` da falha conhecida | NÃO com evidência (3 linhas) → `correction` |
| `openai` com a missão em `correction` | `sem-trabalho` (não assume correções) |
| Executor entrega a versão corrigida; revisão `openai` | SIM/SIM com evidência → `validated` |
| Parecer sem evidência | `sem-parecer`; a missão fica em `review` |
| Reserva de revisão expirada | recuperada e revista pelo `openai` → `validated` |
| Projeto `vianna-gestao` | HTTP 403 |

Limite: a resposta do modelo foi controlada. A validação SIM/SIM com fornecedores
reais continua por fazer (chave e modelo da OpenAI, custo adicional zero confirmado).
