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
  "versao": 1,
  "itens": [{
    "id": "exemplo", "nome": "Exemplo", "tipo": "negocio",
    "estadoCatalogo": "aberto", "estadoComprovado": "por confirmar",
    "proximaAcao": { "id": "uuid", "titulo": "…", "prioridade": "alta", "responsavel": "decisão humana", "bloqueio": null },
    "abertas": 2, "bloqueadas": 0, "decisoesHumanas": 1
  }],
  "semProjeto": []
}
```

## Regras
- **Tipos:** `negocio`, `produto`, `infraestrutura`, `agente` e `por_classificar`. Uma área de agentes não é contada como negócio.
- **`estadoCatalogo` não é prova.** «aberto» só diz que a área existe. `estadoComprovado` fica «por confirmar» até haver uma fonte com evidência.
- **Próxima ação:** primeiro o que não está bloqueado, depois a prioridade. Sem pendência, vem `null`. Não se inventa.
- **`semProjeto`:** pendências cuja área não corresponde a nenhum projeto. Mostrar à parte.
- **`vianna-gestao` está excluído**, como no resto do Command.
- Títulos de pendências são privados: nunca os guardar em cache nem usar na demonstração.

A classificação inicial está em `lib/commandInventory.mjs` e é uma proposta para revisão. A interface fica para o GPT.
