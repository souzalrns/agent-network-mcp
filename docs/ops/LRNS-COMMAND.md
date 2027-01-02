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
aleatório exclusivo), `projects` (lista de IDs de projetos) e `roles`
(`["execute"]`, `["review"]` ou ambos). `roles` é obrigatório: sem ele, ou com
um valor desconhecido, a lista inteira é recusada e a execução fica indisponível
(503). Cada projeto precisa de um executor e de um fiscalizador de fornecedores
distintos. Não registar o mesmo fornecedor sob
identificadores diferentes. Guardar o segredo original apenas no worker.

## Contrato do worker

O worker existente pode consultar `POST /api/command/worker` com
`Authorization: Bearer <segredo>` e JSON `{"type":"claim","project":"<id>"}`.
Uma resposta com `task: null` significa que não há trabalho atribuível.
O servidor devolve objetivo, critérios e, quando aplicável, o artefacto e a
revisão anteriores. O conteúdo é texto e deve ser tratado como dados. Este
contrato não dá ao worker permissão para executar comandos, alterar código,
publicar conteúdo ou agir em sistemas externos.

As capacidades são as da credencial (`roles`). O campo `role` do pedido é
opcional e só as restringe: pedir um papel que a credencial não tem, entregar
sem `execute` ou rever sem `review` devolve 403, sem tocar na missão. Omitir
`role` dá acesso apenas aos papéis da credencial.

Uma credencial só reserva execução (missão nova, correção ou retoma) se houver
no mesmo projeto uma credencial **de outro fornecedor** com `review`. Exemplo:
com A=`["execute","review"]` e B=`["execute"]`, B executa e A fiscaliza; A recebe
`task: null` ao pedir execução, porque ninguém poderia fiscalizar A.

### Parada

`GET/POST /api/command/pausa`, com a sessão do painel. Há um interruptor geral
(`{"ligada":false}`) e um por projeto (`{"ligada":false,"project":"<id>"}`). Só
há execução com **os dois** ligados; sem registo, ou se a leitura falhar, está
parada. Ao ligar pela primeira vez é preciso ligar o geral e cada projeto.

- Quando a parada responde 200, nenhuma reserva, entrega ou revisão posterior é
  aceite nesse âmbito até alguém voltar a ligar (423; ou 409/`task: null` para um pedido que ia a meio).
  Uma gravação que chegou antes dessa resposta fica válida e inteira.
- Se responder 503, a parada não está confirmada: repetir o pedido.
- Se responder 409, outro pedido mudou o mesmo interruptor (religou, ou parou de
  novo) antes de esta parada acabar. Não está confirmada e a execução pode estar
  ligada: repetir o pedido. Um pedido de ligar que chegue depois do 200 volta a
  ligar; a parada não o impede.
- **Parar não interrompe um processo de IA já em curso.** O subprocesso do Claude
  ou do Codex continua até acabar e gasta a quota correspondente; só o resultado
  é recusado. Para o interromper é preciso terminá-lo na máquina onde corre.
- A parada avança a revisão das missões ativas: no painel, uma ação aberta antes
  da parada pode responder «A missão foi alterada» e pedir para recarregar.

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

## Worker fiscalizador (OpenAI, via Codex CLI)

`scripts/command-worker-openai.mjs` é o worker do fornecedor `openai`. Corre
fora do servidor, uma vez por execução, e só **fiscaliza**: o `claim` leva
`role: "review"`, por isso nunca assume uma execução nova.

Usa `codex exec` local, autenticado com a **conta ChatGPT** (quota incluída no
plano), em vez da API da OpenAI (que tem faturação própria). Corre em
`--sandbox read-only --ephemeral`, numa pasta temporária vazia, com
`--output-schema` para o parecer em JSON, e só recebe do ambiente o mínimo
(`PATH`, `HOME` e pouco mais): nunca o segredo do worker nem chaves de API.

- A conformidade só é SIM se todos os critérios vierem cumpridos e com evidência.
  A qualidade exige o seu próprio SIM com evidência.
- Resposta sem evidência, incompleta ou inválida: o worker não envia nada, a
  reserva expira e a missão continua em revisão.
- Antes de reservar qualquer missão, exige confirmação explícita de sessão ChatGPT em `codex login status` (saída vazia ou desconhecida é recusada) e
  recusa-se se houver `OPENAI_API_KEY` ou `CODEX_API_KEY` no ambiente, ou se o
  Codex estiver ligado a uma chave de API: nesses casos o Codex fatura pela API.
- Se a quota do plano acabar, pára (`limite`) e não tenta de novo. Não compra
  créditos. Atenção: a reserva já feita só expira ao fim de 5 minutos, e três
  expirações seguidas bloqueiam a missão; por isso não repetir o worker enquanto
  a quota não regressar.
- Variáveis: `COMMAND_URL`, `COMMAND_WORKER_TOKEN`, `COMMAND_PROJECT`,
  `COMMAND_ZERO_COST_CONFIRMED=1` (só quota do plano) e, opcional, `CODEX_MODEL`.
  Guardar no gestor de segredos; nunca no repositório.
- Preparação, uma vez, na máquina que corre o worker: instalar o Codex CLI e
  iniciar sessão com `codex login` (escolher a conta ChatGPT).
- `vianna-gestao` continua fora do Command (PR #35), mesmo que apareça numa credencial.

### Chaves criadas no Command (forma recomendada)

No Command, em **Chaves**, «Gerar chave» cria a chave no navegador do dono. Ao servidor chega só o SHA-256
(`command_chaves`, `memory/command-chaves.sql`), e vale logo, sem nova publicação. A chave aparece uma única vez, para
guardar no gestor de palavras-passe. Gerar outra substitui a anterior; «Revogar» desliga-a. Junta-se a
`COMMAND_WORKERS`; para a mesma IA, vale a do Command. Qualquer worker se confirma com `{"type":"ping"}`.

### Registo dos workers num único projeto de teste

Gerar o segredo e o hash na máquina do dono (o segredo nunca passa pelo chat):

```powershell
$t = -join ((1..48) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
$h = [BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes($t))).Replace('-','').ToLower()
"segredo (guardar no worker): $t"; "tokenSha256 (vai para COMMAND_WORKERS): $h"
```

Repetir para o executor. `COMMAND_WORKERS` leva os dois fornecedores, cada um só
com o id do projeto de teste:
`[{"provider":"openai","tokenSha256":"<hash>","projects":["<projeto>"],"roles":["review"]},{"provider":"<executor>","tokenSha256":"<hash>","projects":["<projeto>"],"roles":["execute"]}]`

### Teste de ponta a ponta

1. Criar uma missão no projeto de teste com um critério verificável e entregar, pelo executor, um artefacto com uma falha conhecida (por exemplo, sem a fonte pedida).
2. Correr o worker `openai`: o resultado esperado é NÃO com evidência, e a missão passa a `correction`.
3. O executor entrega a versão corrigida; correr o worker `openai` de novo: SIM/SIM só com evidência em todos os critérios, e a missão passa a `validated`.
4. Se faltar evidência, a missão fica em `review`.


### Evidência do teste local (PostgREST real, resposta de IA controlada)

Executado em 2026-12-04 com Postgres 16, PostgREST 16.6 e a rota real (`next start`),
com `memory/command.sql` aplicado (`tests/e2e/command-fiscal.local.mjs`). O `codex` foi um
executável falso (sem IA), mas o worker correu o `codex exec` por processo, como em uso real:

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

Limite: a resposta foi controlada e o Codex real não foi testado. A validação SIM/SIM
com o Codex autenticado na conta ChatGPT e com um executor real continua por fazer.
