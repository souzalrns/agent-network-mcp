# LRNS Command — contrato de continuidade (28/12/2026)

## Objetivo aprovado
Aumentar rendimento familiar e alcançar €1.800 líquidos mensais para permitir a saída do TVDE. ViannaLegal é o primeiro laboratório comercial, com revisão jurídica pela profissional responsável. Não desenvolver infraestrutura por si só. O proprietário opera pelo iPhone, idealmente só com decisões de sim/não. Orçamento adicional zero por omissão; não confundir mensalidades das IAs já contratadas com custo adicional de projeto. Computador fraco: processos locais leves, uma tarefa pesada de cada vez; não instalar modelos locais nem serviços pesados sem avaliação.

## Seis telas aprovadas
- Direção: texto do Luiz, quadros independentes ChatGPT, Claude, Gemini (e outros fornecedores registados), deliberação, conclusão e aceite final. Funções podem alternar; executor não fiscaliza a própria entrega.
- Oportunidades: pesquisa de ideias novas e negócios existentes; priorizar problema, comprador, distribuição, monetização, custo, risco, evidência, próximo teste. Proprietário aprova ou rejeita.
- Projetos: estado real, executor, revisor, evidências, bloqueios, sem percentagem inventada.
- Marketing: aprovar tema antes de produzir; aprovar material final antes de distribuir. Recolher métricas e vendas; Validação jurídica separada quando necessária. Não publicar antes de aprovação verificável.
- Decisões: fila única, com evidência, próximos passos, decisão sim/não e histórico.
- Resultados: receita efetivamente disponível, despesas, provisões e progresso até €1.800 líquidos; custos previstos/pendentes, autorizados, efetivos, únicos/recorrentes, por negócio/categoria; não contar autorização como pagamento.

Visual: branco/cinza claro, azul-marinho, sidebar curta, layout responsivo; sem avatares animados. Nenhuma informação de clientes em Git. Nunca inventar estados, números ou provas.

## Implementação neste PR
- /command/workspace (rascunho; não substitui /command e não está no menu): 6 vistas ligadas a dados, polling só quando visível, mensagens e decisões reais, estados de vazio; conserva as missões e mensagens anteriores.
- memory/command-workspace.sql: migração aditiva com RLS, acesso apenas service_role, propostas, discussão e RPCs atómicos. Aplicar após memory/command.sql. Sem bootstrap de dados fictícios.
- /api/command/workspace: sessão do painel, mesma origem para mutações. GET global; POST direction/decide. Se migração indisponível, preserva leitura das missões anteriores.
- /api/command/workspace/worker: credenciais do registo COMMAND_WORKERS, âmbito do projeto (exclui vianna-gestao), identidade gravada pelo servidor. GET contexto; POST message ou proposal. Não aceita aprovar nem gastar. Proposta de conteúdo requer tema aprovado. As decisões são registradas de forma atómica; aprovação de oportunidade/tema/conteúdo cria missão com orçamento zero. Sem workers autorizados, fica rascunho. Aprovar custo apenas regista autorização, não paga. Aprovar registo financeiro confirma evidência apresentada (não comprova automaticamente a origem, que deve ser verificada).
- Financeiro: apenas eventos finance aprovados, EUR em cêntimos, sourceRef único por projeto para não duplicar, despesas acumuladas, receitas/despesas do mês e saldo. Sem importação bancária automática implementada; valores confirmados requerem fonte e aprovação. A meta familiar inclui apenas valores realmente disponibilizáveis; evitar dupla contagem de receita da ViannaLegal e rendimento pessoal. Se consulta truncada, os totais ficam indisponíveis. Sem previsão fictícia.
- scripts/command-workspace-client.mjs: transporte JSON one-shot. Não executa LLM, não compra, não publica. Usa COMMAND_URL, COMMAND_WORKER_TOKEN e COMMAND_ZERO_COST_CONFIRMED=1. Exemplo sem credenciais:
  `printf '%s' '{"type":"read","project":"viannalegal"}' | node scripts/command-workspace-client.mjs`
  `printf '%s' '{"type":"message","project":"viannalegal","recipient":"all","body":"Mensagem de teste"}' | node scripts/command-workspace-client.mjs`
  Contratos de propostas em lib/commandWorkspace.mjs. A credencial do fornecedor define a autoria; nunca passar tokens a modelos ou ao Git.

## Próximos passos — NÃO CONFUNDIR COM IMPLEMENTADO
1. Aplicar migração em Supabase autorizado, conferir RLS e testar com sessão real. Não foi aplicada neste ambiente.
2. Conectar/validar pelo menos dois workers reais (Claude executor + Codex fiscalizador existente); fazer teste e2e com uma missão de deliberação, NÃO/SIM-SIM e prova de entrega. A existência de credenciais registadas não prova disponibilidade.
3. Criar ciclo recorrente leve de pesquisa e propostas de oportunidade (sem introduzir custo), proteger contra repetição de propostas, assegurar diferentes pareceres com fonte. Worker client atual é transporte, não orquestrador automático. Não afirmar discussão autónoma operacional antes de prova.
4. Ligar agente de temas/produção ao fluxo M-006 do network-agents-setup; validar recurso de publicação oficial ou Postiz em infraestrutura já disponível, sem forçar Docker na máquina fraca. Provar publicação real em conta autorizada; não automatizar publicação de conteúdo jurídico sem validação da Kathia ligada e verificável. Aprovação do conteúdo atual apenas cria missão de preparação, NÃO publica. Métricas contacto/consulta/contrato dependem de integração CRM e dados verificados.
5. Conectar fontes financeiras/contábeis autorizadas; ingestão idempotente, prova e distinção de recebimento, provisão e lucro disponível. Não transferir dados de clientes nem credenciais para repositório público.
6. Validação mobile real em produção e acessibilidade, limites de paginação antes de uso de grande volume. Sem novos serviços pagos.
7. Atualizar pendências canónicas em network-agents-setup depois da revisão deste PR; M-006, M7, COM-1 e secção Command. Não declarar esses itens fechados.

## Aceitação
- npm test, npm run build, smoke UI com dados de teste; testar migração e integrações reais antes de merge/deploy. Aprovação humana de PR e credenciais não substitui prova comercial.

### Evidência desta sessão
- npm test: 73/73. npm run build: sucesso.
- O smoke opcional `python tests/e2e/command-workspace-ui.py` (executar a partir da raiz após build, requer Python Playwright e Chromium instalado) ficou bloqueado neste executor: o launcher /usr/bin/chromium existe mas o binário /usr/lib/chromium/chromium não existe; o Chromium do Playwright também não está instalado. Não houve validação visual no navegador real. O teste utiliza API simulada, não configura Supabase nem custos.
- A área de cada IA também mostra as entregas/revisões já registadas pelo worker legado; a API de leitura para workers inclui as missões, sem expor reservas de execução.
