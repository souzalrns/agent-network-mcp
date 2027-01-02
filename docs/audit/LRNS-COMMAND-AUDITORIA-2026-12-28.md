# Auditoria independente do LRNS Command (28/12/2026)

Auditor: Claude. Código auditado: `agent-network-mcp` em `bab37ab` (o que está em produção), PR #38 em `7e905c2`, `network-agents-setup` em `197747c`.

## Resumo para o Luiz

**O LRNS Command ainda não faz o que o nome promete.** É um bom começo de fila de tarefas, com regras sérias de revisão. Mas hoje não põe nenhuma IA a trabalhar, não regista dinheiro e não faz marketing. **Ainda não ajuda a chegar aos 1.800 €.**

- Dos 11 itens do menu, 6 só dizem que a área não foi implementada. Das 7 abas de um projeto, 5 estão vazias.
- Não existe no repositório nenhum programa que execute as missões. Existe só o programa que as fiscaliza (Codex), arrancado à mão.
- Nos negócios reais não é possível autorizar uma missão: pela nota da configuração, só o projeto de teste tem as duas IAs registadas.
- **Há um risco urgente fora do Command:** uma peça principal do sistema (Next.js) tem falhas de segurança críticas publicadas, com correção disponível.
- **O PR #38 não deve entrar como está.** A ideia das 6 áreas é boa, a implementação tem conflitos, apaga funções que já existem e tem um erro visual grave no computador.

### O que recomendo (por esta ordem)

1. Corrigir a segurança (poucas horas de trabalho de IA).
2. Fazer **um** ecrã útil no telemóvel: "O que preciso de decidir hoje" e "Quanto entrou e saiu este mês".
3. Fazer a primeira missão real, de ponta a ponta, num projeto de teste: o Claude executa, o GPT/Codex fiscaliza, o Luiz decide.
4. Testar o marketing da ViannaLegal à mão, com ajuda das IAs, durante 4 semanas, medindo contactos. Só automatizar o que der resultado.

---

## Como ler as classificações

**Comprovada** (vi funcionar ou está inequívoco no código), **Parcialmente comprovada**, **Não comprovada** (pode ser verdade, falta prova), **Incorreta**, **Não implementada**.

Testes feitos: `npm test` (77/77 em `main`, 73/73 no PR #38), `npm run build` (ambos), leitura da produção na Vercel e no Supabase (só leitura), e cliques nos ecrãs em Chromium a imitar telemóvel (390 px) e computador (1366 px), com dados fictícios. **Não testei:** iPhone ou Android físicos, Safari, sessão real com a password, IAs reais.

---

## 1. Estado real de cada funcionalidade

| Funcionalidade | Classificação | Nota |
|---|---|---|
| Entrar com password | Comprovada | Uma só password, sem utilizadores |
| API protegida sem login | Comprovada | A produção responde 401 |
| Lista de projetos | Parcialmente comprovada | Lê o catálogo; mistura negócios com áreas de agentes |
| Criar missão (rascunho) | Comprovada no código e testes | O botão está apagado até escolher um projeto, sem explicação |
| Autorizar missão | Parcialmente comprovada | Exige 2 fornecedores; só o projeto de teste os tem (segundo a nota da configuração) |
| Máquina de estados (fila, execução, revisão, correção) | Comprovada em testes | A melhor parte do trabalho |
| Executar missão com IA | **Não implementada** | Há a porta de entrada, não há executor |
| Fiscalizar com Codex | Parcialmente comprovada | Ensaio local com um Codex falso; nunca com IA real |
| Mensagens ("Comunicação") | Parcialmente comprovada | Guarda texto; sem autor, destinatário nem resposta |
| Auditoria (ecrã) | Parcialmente comprovada | Mostra o histórico guardado dentro da missão; não é um registo inalterável |
| Direção, Gabinete, Negócios, Equipas (IA), Conhecimento, Recursos e custos | **Não implementadas** | Só o título e um aviso |
| Abas Execução, Ficheiros, Resultados, Histórico, Configurações | **Não implementadas** | "Sem dados disponíveis" |
| Visão geral do projeto (responsável, prazo, orçamento, etapas) | **Não implementada** | Decorativa: traços e texto fixo |
| #39 Instalar no telemóvel (PWA) | Parcialmente comprovada | Ficheiros presentes; instalação em aparelho real não testada. Sem internet mostra só um aviso |
| #40 Demonstração sem login | Comprovada | Tem aviso "dados fictícios". Mostra pouco do que o sistema faz |
| #41 Indicadores clicáveis | Comprovada no código | Só contam as últimas 50 missões |
| #38 Seis áreas | Não está em produção | PR em rascunho, com conflitos; a base de dados necessária não foi criada |

---

## 2. Erros e riscos

| Nº | Gravidade | Problema | Evidência |
|---|---|---|---|
| R1 | Crítica | Next.js 16.3.8 está no intervalo afetado por alertas críticos, incluindo execução remota de código ([aviso](https://github.com/advisories/GHSA-2464-fhr4-w9xw)). `npm audit`: 15 alertas (3 críticos, 6 altos). Não verifiquei se o alojamento da Vercel já neutraliza o ataque; atualizar de qualquer forma | `npm audit --omit=dev`; versão mais recente 16.5.3 |
| R2 | Alta | A entrada no painel precisa de proteções adicionais (detalhe entregue ao Luiz em privado) | `app/api/dashboard/` |
| R3 | Alta | A base de dados partilhada tem um ponto de escrita que devia ser restrito (detalhe em privado) | Conselheiro de segurança do Supabase |
| R4 | A vigiar | O Command, em uso privado e sem vendas, não exige plano pago. Mas a mesma equipa Vercel gratuita aloja sites que divulgam serviços, e o Hobby é só para [uso pessoal ou não comercial](https://vercel.com/docs/limits/fair-use-guidelines): a Vercel pode considerá-los comerciais | Plano da equipa: `hobby` |
| R5 | Alta | Sem cópias de segurança no Supabase gratuito, e o projeto [pausa após 1 semana parado](https://supabase.com/pricing) | |
| R6 | Média | Os testes não correm sozinhos nos PRs: nenhum workflow corre `npm test` em `pull_request` | `.github/workflows/` |
| R7 | Média | Todas as chaves de IA têm acesso total ao servidor MCP; em produção só existe uma | `app/api/mcp/route.js` |
| R8 | Média | A "prova" de entrega é texto livre; a revisão não confirma fontes | `lib/commandMission.mjs` |
| R9 | Média | Missão bloqueada ou concluída não se reabre nem se edita | `lib/commandMission.mjs` |
| R10 | Média | O `heartbeat` responde "ok" mesmo se a consulta falhar, porque o erro devolvido não é verificado | `app/api/heartbeat/route.js` |
| R11 | Baixa | Documentos de estado atrasados (`docs/STATUS.md` é de 25/10) | |

### PR #38: problemas específicos

| Problema | Classificação |
|---|---|
| Conflitos em `app/command/page.js` e `command.module.css` | Comprovada |
| No computador, com muitos projetos na barra lateral, o conteúdo desce cerca de 600 px ([imagem](evidencias/pr38-computador-erro.png)). A produção tem dezenas de projetos | Comprovada |
| Remove a navegação do #41 e a demonstração do #40 | Comprovada |
| Não há forma de o Luiz lançar receitas ou despesas: só aprova o que uma IA propuser | Comprovada |
| Um único lançamento no mês basta para o "rendimento apurado" aparecer, mesmo incompleto | Comprovada no código |
| "Aceitar entrega" escreve a prova sozinho, o que esvazia a exigência de prova | Comprovada (`page.js`, `proof:"Aceitação humana…"`) |
| "Rejeitar" bloqueia a missão para sempre, sem pedir correção e sem confirmação | Comprovada |
| "Enviar às IAs" sugere que as IAs vão responder, mas nada as arranca | Comprovada |
| "Conclusão conjunta" mostra a última entrega, não um consenso entre IAs | Comprovada |

---

## 3. O que falta

- Executor real e agendamento (correr sem o Luiz).
- Formulário simples de dinheiro (entrou / saiu / negócio).
- Avisos no telemóvel quando há uma decisão.
- Autor em cada mensagem e acesso das IAs ao Command pelo MCP (hoje não há ferramentas MCP para ler ou escrever missões).
- Ligação aos agentes existentes: o Command não os chama.
- Registo inalterável de decisões, anexos, reabrir/editar missão, apagar rascunho no ecrã de Autorizações.
- Limite de gasto e botão de parar tudo.
- Cópias de segurança.

## 4. Melhorias estratégicas

**Pressupostos que contesto:**

1. **"Primeiro a central, depois a receita."** Incorreta como caminho para 1.800 €. A receita vem de um serviço vendido (o candidato é a ViannaLegal), não do painel. O painel deve crescer atrás das vendas.
2. **"Mais IAs a deliberar é melhor."** Não comprovada. Começar com um executor e um fiscalizador; um conselho de 3 só em decisões caras.
3. **"A receita da ViannaLegal conta para a meta do Luiz."** Não comprovada: falta definir como esse dinheiro se torna rendimento dele, respeitando as regras sobre partilha de honorários.
4. **"Construir tudo de raiz."** O repositório genérico já tem peças de aprovação humana e publicação (`runner/plan_runner/hitl.py`, `postiz.py`); reaproveitar o desenho antes de reescrever.

**Meta em números:** contratos necessários por mês = 1.800 ÷ lucro líquido de cada contrato. Esse lucro é o primeiro dado a registar. Não o sei e não o inventei.

**Oportunidades não consideradas:** medir de onde vem cada contacto do site; responder depressa e acompanhar propostas paradas (tende a render antes de haver mais conteúdo); um resumo diário de 5 linhas no telemóvel em vez de um painel para visitar.

## 5. Arquitetura

| Tema | Avaliação |
|---|---|
| Next.js + Postgres (Supabase) | Adequado, também para vender no futuro. Não reconstruir |
| Desempenho no computador fraco e no telemóvel | Leve: corre no navegador. Carregamento real não medido |
| Integridade | Boa na missão (controlo de versão e bloqueio temporário). Fraca no histórico |
| Várias empresas isoladas | **Não implementada**: não há conceito de empresa |
| Dependência de fornecedores | Moderada: Vercel fácil de trocar; Supabase é Postgres; IAs dependem de assinaturas com limites |
| Agentes existentes | **Não implementada** a ligação |

**Isolamento de clientes.** A (RECOMENDADA): para os primeiros 1 a 3 clientes, uma cópia separada por cliente; sem refazer o código. B: várias empresas na mesma base; só quando houver procura paga. C: preparar tudo agora; atrasa a receita.

**Viabilidade comercial:** Não comprovada. Há milhares de ferramentas de tarefas e de redes sociais. A diferença possível é "uma IA faz, outra fiscaliza, uma pessoa decide, com prova", para pequenos negócios regulados. Só testar depois de funcionar nos seus 90 dias de uso.

### Comunicação entre IAs

| Requisito | Classificação |
|---|---|
| Quadro principal de decisão do Luiz | Parcialmente comprovada (ecrã "Autorizações"; falta juntar tudo) |
| Quadro por IA | Não implementada em produção; no #38, só aparência |
| Comunicação GPT ↔ Claude | **Não implementada** |
| Deliberação e opiniões divergentes | Não implementada no Command |
| Uma executa, outra fiscaliza | Parcialmente comprovada (regra testada; sem execução real) |
| Continuidade entre sessões | Parcialmente comprovada (as missões ficam guardadas; as IAs não as leem pelo MCP) |
| Decisões, evidências e responsáveis | Parcialmente comprovada |
| Trabalho contínuo sem acompanhamento | **Não implementada** |

**Como ligar o GPT e o Claude.** A (RECOMENDADA): 3 ou 4 ferramentas no servidor MCP que já existe (ver missões, assumir, entregar, rever), com uma chave própria e limitada por IA; reaproveita as regras testadas. B: programas no computador, como o atual do Codex; serve para o primeiro ensaio, mas exige o computador ligado. C: usar as APIs pagas; custo por uso, adiar.

### Marketing

| Etapa | Classificação |
|---|---|
| Pesquisa de tendências, temas, concorrentes | Não implementada no Command (há agentes que podem ajudar quando chamados à mão) |
| Produção e revisão de conteúdo | Não implementada no Command |
| Materiais visuais | Não implementada |
| Aprovação humana do tema e do conteúdo | Parcialmente comprovada (só no #38) |
| Distribuição, publicação | **Não implementada** |
| Monitorização e otimização | **Não implementada** (números fixos "—" no #38) |

**Regras da advocacia (não sou a Ordem; confirmar antes de publicar):**

- Portugal: o artigo 94.º do Estatuto, sobre publicidade, [foi revogado em 2024](https://portal.oa.pt/wp-content/uploads/oa-pareceres/4dc1356f707b2e20191d.pdf). Mantêm-se o sigilo e a [proibição de angariar clientela](https://eco.sapo.pt/2024/12/27/advogados-ja-podem-fazer-publicidade-da-atividade-profissional-mas-com-restricoes/).
- Brasil (o público é brasileiro): o [Provimento 205/2021 da OAB](https://www.oab.org.br/leisnormas/legislacao/provimentos/205-2021) admite conteúdo informativo, mesmo impulsionado, e proíbe captar clientes com referências a honorários, gratuitidade ou descontos.
- Regra para o sistema: nenhum conteúdo sai sem aprovação da advogada responsável; nenhum dado de cliente entra em prompts.

## 6. Experiência visual

Medido no ecrã atual ([imagem](evidencias/atual-telemovel.png)):

- No telemóvel só se veem 4 dos 11 itens do menu; o resto fica escondido a deslizar.
- 23 de 27 controlos têm menos de 44 px de altura (o mínimo confortável para o dedo).
- O primeiro ecrã mostra traços e um botão apagado: não diz o que fazer.
- Linguagem de programador ("pipeline", "Execução (IA)").
- No computador a disposição está limpa. Não há deslocamento lateral.

O #38 ([imagem](evidencias/pr38-telemovel.png)) é mais claro: 6 áreas e botões maiores onde há decisão. Problema: no telemóvel o menu continua cortado.

**Desenho.** A (RECOMENDADA): 3 botões fixos em baixo, **Hoje** (decisões), **Dinheiro**, **Negócios**; o resto dentro de cada negócio. B: as 6 áreas do #38, com o menu corrigido. C: manter os 11 itens (não recomendo). Só mostrar o que funciona.

**PR #38.** A (RECOMENDADA): não integrar; aproveitar em PRs pequenos as ideias e o modelo de propostas e finanças, depois de corrigidos. B: resolver os conflitos e integrar; traz os erros acima. C: fechar sem aproveitar; desperdiça trabalho bom.

## 7. Cronograma

Estimativa minha, com o Luiz a dar 2 a 3 horas por semana. Cada fase só avança se a anterior passar.

| Semanas | Entrega | Prova de conclusão |
|---|---|---|
| 1 | Segurança (R1 a R3), testes automáticos nos PRs, nota sobre o alojamento (R4) | `npm audit` sem críticos; verificação verde no PR |
| 2 a 3 | Ecrã "Hoje" e registo de dinheiro | O Luiz usa no telemóvel 7 dias seguidos |
| 3 a 5 | Claude executa, Codex fiscaliza, num projeto de teste | 10 missões, sem intervenção técnica |
| 4 a 8 | Piloto manual de marketing da ViannaLegal | Temas aprovados, publicações e contactos contados |
| 9 a 12 | Agendamento e publicação assistida, só se o piloto der sinais | Relatório semanal automático |

O piloto da semana 4 não depende do Command estar pronto.

## 8. Custos adicionais

Preços em dólares, sem IVA, consultados a 28/12/2026. **Nada foi contratado.** Não inclui as assinaturas do Claude e do ChatGPT que já paga.

| Cenário | Por mês | Inclui |
|---|---|---|
| **A (RECOMENDADA agora)** | **0** | Planos gratuitos. Nada é vendido com o Command; chega para ensaios e uso privado |
| B | 20 USD | [Vercel Pro](https://vercel.com/pricing), 1 utilizador. Só quando houver uso comercial (vender o Command, ou tratar o alojamento dos sites de serviços) |
| C | 45 USD | B + [Supabase Pro](https://supabase.com/pricing) 25 USD: cópias diárias, sem pausa. Só se vier a ser preciso |
| D | 74 USD | C + [Postiz na nuvem](https://postiz.com/pricing), desde 29 USD. Só depois do piloto |

- Em A não há cópias de segurança automáticas (R5): antes de guardar informação importante no Command, exportar uma cópia.
- Claude: hoje `claude -p` [gasta os limites da assinatura](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan), sem custo extra. A regra pode mudar.
- Codex: [incluído nos planos ChatGPT](https://help.openai.com/en/articles/11369540-introducing-codex), com limites.
- APIs pagas: 0 nesta fase.
- Postiz no próprio servidor poupa a mensalidade, mas exige servidor e aprovação das redes, que [pode passar de um mês](https://instapods.com/blog/postiz-pricing/).

## 9. Critérios para autorizar a integração das IAs

Todos têm de ser "sim":

1. Sem alertas críticos de segurança por resolver; R2 e R3 fechados.
2. Uma chave por IA, só com as permissões necessárias, revogável.
3. 10 missões de teste seguidas com executor e fiscalizador reais de fornecedores diferentes.
4. Uma entrega errada de propósito é **recusada** pelo fiscalizador (testar 3 casos).
5. Desligar um programa a meio não duplica nem perde trabalho.
6. Botão "parar tudo" testado.
7. Limite de tentativas e de gasto ativo; nenhuma ação paga possível.
8. Publicar, gastar, apagar e contactar clientes exigem aprovação do Luiz (e da advogada, na ViannaLegal).
9. Registo de quem fez o quê, que as IAs não conseguem alterar.
10. Cópia de segurança restaurada com sucesso uma vez.

**Autonomia.** A (RECOMENDADA): por níveis, começando por pesquisar e redigir sozinhas, com tudo o resto aprovado. B: aprovar cada passo; seguro mas cansa. C: autonomia total; não.

## 10. Parecer final

A base técnica **merece continuar**: estados, bloqueios, revisão por outro fornecedor e a exigência de prova são boas decisões. O erro está na ordem: há muita moldura (menus e áreas) e pouco motor (executar, registar, medir).

**Não autorizo, como auditor, a ligação autónoma das IAs hoje.** Falta segurança, um executor e um ensaio real.

**Próximo passo que recomendo:** A (RECOMENDADA): semana 1 de segurança, a começar pelo Next.js. B: continuar o desenho do painel; adia um risco conhecido. C: parar o Command e só fazer marketing; perde uma base útil. A decisão é do Luiz; nenhuma destas opções foi executada.

---

## Anexo para outras IAs

- Ficheiros principais: `app/command/page.js`, `app/api/command/route.js`, `app/api/command/worker/route.js`, `lib/commandMission.mjs`, `lib/commandStore.js`, `lib/commandWorkers.js`, `memory/command.sql`, `scripts/command-worker-openai.mjs`, `app/api/mcp/route.js`; no PR #38, `lib/commandWorkspace.mjs` e `memory/command-workspace.sql`.
- Reproduzir os ecrãs: [`evidencias/ui-test.py`](evidencias/ui-test.py).
- Detalhes de R2 e R3: não estão neste repositório por ele ser público. Estão na tabela `pendencias_negocio` do Supabase, área `agent-network-mcp`, título "Auditoria LRNS Command 2026-12-28: segurança".
- Esta auditoria não alterou código nem a produção; só acrescentou esse registo de pendência.
- Não verificado: aparelhos físicos, IAs reais, exploração prática de qualquer falha.
