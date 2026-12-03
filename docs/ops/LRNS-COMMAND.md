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
