# Inventário do Command: contrato de leitura

`GET /api/command/inventory`, só com sessão do painel. Só leitura. Junta duas fontes que já existem e não cria uma terceira:

| Fonte | O que dá |
|---|---|
| `projects` | Áreas registadas na rede |
| `pendencias_negocio` | Próxima ação, prioridade, bloqueio e quem decide |

As pendências técnicas do motor continuam em `network-agents-setup/docs/initiatives/PENDENCIAS.md` e não entram aqui.

## Resposta (exemplo fictício)
```json
{
  "versao": 2,
  "completo": true,
  "completoPorFonte": { "projects": true, "pendencias_negocio": true },
  "itens": [{
    "id": "exemplo", "nome": "Exemplo", "tipo": "negocio",
    "estadoCatalogo": "aberto", "estadoComprovado": "por confirmar",
    "proximaAcao": { "id": "uuid", "titulo": "…", "estado": "pendente", "…": "igual às pendências" },
    "abertas": 1, "bloqueadas": 0, "decisoesHumanas": 1,
    "porEstado": { "pendente": 1, "concluido": 1 },
    "pendencias": [
      { "id": "uuid", "area": "exemplo", "titulo": "…", "estado": "pendente", "aberta": true, "tipo": "acao", "prioridade": "alta", "prazo": null, "responsavel": "decisão humana", "bloqueada": false, "bloqueio": null, "atualizadaEm": "2026-01-01", "detalhe": "…" },
      { "id": "uuid", "area": "exemplo", "titulo": "…", "estado": "concluido", "aberta": false, "…": "…" }
    ]
  }],
  "semProjeto": []
}
```

## Regras
- **Leitura completa:** as duas fontes são lidas por páginas, por ordem de `id`, até ao fim. Se parar no limite de segurança (40 páginas), `completo` vem `false` e a interface tem de avisar que as listas e contagens estão incompletas. Se uma fonte falhar, a resposta é 503, sem dados a meio.
- **Estados reais:** `estado` é o valor da fonte (`pendente`, `concluido`, `cancelado`). Só `concluido` e `cancelado` contam como fechadas. Um estado desconhecido fica aberto e à vista.
- **Tipos:** `negocio`, `produto`, `infraestrutura`, `agente` e `por_classificar`. Uma área de agentes não é contada como negócio, e `apps-produto` é a área que coordena as aplicações, não uma aplicação. Um teste compara a classificação com `app/command/portfolio.mjs`.
- **`estadoCatalogo` não é prova.** «aberto» só diz que a área existe. `estadoComprovado` fica «por confirmar» até haver uma fonte com evidência.
- **Próxima ação:** primeiro o que não está bloqueado, depois a prioridade. Um `bloqueio_externo` conta como bloqueado, mesmo sem motivo escrito. Uma nota `info` nunca é ação. Sem nada a fazer, vem `null`.
- **`vianna-gestao` está excluído**: as pendências logo na consulta à base; os projetos só na montagem, depois de lidos. Nenhum dos dois sai na resposta.
- **Detalhe:** `detalhe` só acompanha as pendências com projeto (`null` se não houver). Em `semProjeto` não sai.
- **Fonte única:** `/api/command?project=` não devolve pendências. O ecrã «O que falta» lê este inventário.
- Títulos e detalhes de pendências são privados: nunca os guardar em cache nem usar na demonstração.

## Correspondências entre áreas e projetos
Conferidas em 29/12/2026 com os valores reais de `projects` e `pendencias_negocio` (só leitura; áreas, estados e contagens, sem títulos). A prova de cada uma está em `lib/commandInventory.mjs` e um teste confirma-a.

| Área da pendência | Projeto | Prova |
|---|---|---|
| Igual ao ID do projeto | O próprio | ID |
| `sst-portugal`, `kathia-tsst` | `sst` | Ficha do agente |
| `termobuild` | `construtora` | Ficha do agente |
| `agent-network`, `agent-network-mcp` | `arquitetura-agentes` | Ficha do agente |
| `pcu-nucleo-generico` | `pcu` | Portfólio. Só atua quando `pcu` existir em `projects` (PR #49) |

**Sem prova, ficam em `semProjeto`:** `infraestrutura`, `ferramentas-scripts`, `ideias-produtos-pcu`, `novos-negocios` e `assessoria-juridica-brasil`. As três primeiras estavam atribuídas por suposição. Nada se perde: a interface deve mostrá-las à parte, pela área.

A interface está descrita em [PAINEL-COMMAND.md](PAINEL-COMMAND.md).
