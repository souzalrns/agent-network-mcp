# CLAUDE.md — agent-network-mcp

## Bootstrap obrigatório (sempre, sem o utilizador pedir)

No **início de cada sessão** ou antes da **primeira alteração de código**:

1. Ler `docs/STATUS.md`.
2. Para visão do conjunto LRNSdigital, ler no `network-agents-setup`:
   `docs/STATUS.md` (índice curto) e `docs/initiatives/PENDENCIAS.md` (o único documento de estado).
   O passado (itens fechados, decisões tomadas e os documentos antigos dos 2 repos, com link para o texto
   integral) vive só no `docs/initiatives/PENDENCIAS-HISTORICO.md` do `network-agents-setup` (§13). É histórico.
3. Se útil, correr ou consultar `docs/generated/AGENTS.md` (regenerar: `node scripts/document-agents.js`).
4. Resumir: o que está em produção, agentes relevantes, o que não partir.
5. Só depois propor ou executar trabalho.

Não esperar o utilizador dizer “lê o STATUS”.

## Identidade deste repo

- **Camada:** privada / produção. "Privada" é a camada, não a visibilidade: o repo no GitHub é **público** (Actions gratuitas; nunca versionar segredos nem dados de clientes).
- **Papel:** servidor MCP (Vercel) com router + agentes de negócio e memória Supabase.
- **Não é** o PCU genérico de portfólio → `network-agents-setup`.
- Agentes em `lib/agents.js` têm systemPrompt e contexto real; não substituir por templates vazios tipo ruflo.

## Graphify

Grafo de código local em `graphify-out/` (**gitignored** — gerar na máquina, não commitar artefactos).

Regras:
- Perguntas sobre o código deste repo: preferir `graphify query "..."` / `graphify path "A" "B"` / `graphify explain "..."` quando `graphify-out/graph.json` existir.
- Wiki: `graphify-out/wiki/index.md` se existir.
- **Mapa do setup (só consulta):** o arranque gera também o mapa do `network-agents-setup` em `~/ref/network-agents-setup` (fora deste repo). Para perguntar sobre as ferramentas horizontais: `cd ~/ref/network-agents-setup && graphify query "..."`. Não editar lá.
- `GRAPH_REPORT.md` só para visão ampla de arquitetura.
- Após mudanças relevantes de código: `graphify update .` (AST-only, sem custo de API).
- **Não** ligar Graphify a GitHub Actions pagos — premissa custo zero; atualização local/manual.

## Automação

```bash
node scripts/document-agents.js   # → docs/generated/AGENTS.md
```

Após adicionar/renomear agentes em `lib/agents.js`, regenerar o catálogo.

## Regras de trabalho

- Não expor dados sensíveis em commits ou respostas públicas.
- Novos agentes: alinhar com onboarding (ex.: linha em `projects` quando aplicável).
- Custo: preferir Gemini Flash Lite / caminhos já desenhados para tier gratuito quando possível.
- Não reativar workflows GitHub Actions que consumam minutos em repos privados sem decisão explícita.
- Tudo o que precise da aprovação do Luiz vai à secção «Aprovações» do Command, não só ao GitHub (regra do maestro, 2027-01-02): `docs/ops/APROVACOES-COMMAND.md`.
- Alterações ao router e tools MCP: verificar impacto no Claude.ai connector.

## Decisões e opções (regra do maestro, 2026-10-07)

**Toda a apresentação de opções vem com recomendação explícita. SEM EXCEPÇÃO.**
Formato: A/B/C + recomendação + razão curta. Se não houver recomendação, a decisão não está pronta.

- Vale para relatórios, PRs, a §10 do `PENDENCIAS.md` (network-agents-setup) e qualquer lista de decisões, curta ou longa.
- Marcar a escolhida como **RECOMENDADA**, com a evidência (ficheiro:linha, SELECT, teste, run) que a sustenta.
- Motivo da regra: numa sessão, foram listadas 11 decisões sem recomendação explícita, o que violou a regra do maestro.
- Quem decide é o maestro; o Claude propõe e nunca assume uma decisão pendente como tomada.

## Onde está o resto

| Precisas de… | Vai a… |
|--------------|--------|
| PCU / demo pública | `network-agents-setup` |
| API MesaFlow | `mesaflow-api` |
| Site ViannaLegal | `viannalegal-site` |
| Inventário operacional | Supabase `system_inventory` / `pendencias_negocio` |
