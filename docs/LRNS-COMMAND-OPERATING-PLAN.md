# LRNS Command — direção, prioridades e critérios de entrega

Decisões do Luiz, 28/12/2026. Fonte de evidências técnicas: [auditoria independente Claude #42](https://github.com/souzalrns/agent-network-mcp/pull/42). A fonte única das pendências do motor continua a ser [PENDENCIAS.md](https://github.com/souzalrns/network-agents-setup/blob/main/docs/initiatives/PENDENCIAS.md). Este documento define a ordem de atuação; não duplica o estado canónico de cada pendência.

## Objetivo e limites inegociáveis
- Prioridade empresarial: atingir 1.800 EUR líquidos mensais para substituir gradualmente a atividade TVDE. Medir dinheiro recebido, custos, lucro líquido e contribuição efetiva ao agregado; não confundir receitas com rendimento pessoal. ViannaLegal é primeiro piloto empresarial, sem pressupor transferência de honorários.
- Luiz não assume trabalho operacional: não escreve posts, não preenche listas de tarefas, não vigia execuções. Só aprova/rejeita, decide prioridades, autoriza gastos e ações humanas indispensáveis. Kathia valida o conteúdo/atuação jurídica. As IAs preparam, executam quando autorizadas, fiscalizam e relatam.
- Sem novos serviços pagos, assinaturas, APIs pagas ou gastos não autorizados. Usar ferramentas existentes e tiers gratuitos apenas quando os termos e privacidade o permitirem. Decisão de alojamento comercial ou migração antes de lançar comercialmente; não contratar agora nem usar automatismos para contornar os termos.
- Não iniciar WhatsApp, novos produtos ou novos conectores durante a correção da base. Não esperar por todas as pendências do motor se uma solução independente pode avançar com segurança.
- Não ligar execução autónoma real ou clientes reais antes dos critérios abaixo.

## Arquitetura: centralizar direção, não criar dependências artificiais
Cada solução tem ID estável, repositório, versão e implantação próprios conforme necessário, dados e credenciais isolados, capacidades dependentes declaradas e plano de funcionamento mínimo se Command/motor falhar. O Command é supervisão e tomada de decisões; não é condição para os produtos independentes funcionar. Reutilizar o motor genérico e verticais já existentes; proibir acessos entre projetos sem autorização explícita. A futura comercialização separada não exige reconstruir o núcleo, nem impõe multi-tenancy agora.

As pendências mantêm os códigos originais e a fonte autorizada. O Command lê e agrega por projeto e capacidade; não cria uma tabela de estado concorrente. Separar negócios, ferramentas, infraestrutura e áreas de agentes. Duas prioridades: valor empresarial e dependências técnicas. Visualizar fila por projeto, responsáveis, bloqueios, próxima ação e prova. Trabalhos independentes podem decorrer em paralelo.

## Ordem de execução (não abrir novos projetos)

| Ordem | Entrega | Responsabilidade proposta | Critério de passagem |
|---|---|---|---|
| 1 | Segurança R1–R3, CI R6, heartbeat R10 | GPT prepara alterações de código acessíveis; Claude trata R2/R3 com acesso privado; revisão cruzada | Auditoria npm sem críticos, testes e build, verificação de login e políticas de dados, sem publicar detalhes privados; evidência do deploy |
| 2 | Preservar trabalho demonstrado #39 a #41, aproveitar partes válidas de #38 em PRs pequenos | GPT implementa, Claude fiscaliza | #38 não entra como está; navegação funcional em celular e desktop; dados e permissões reais auditadas |
| 3 | Hoje, Direção, Projetos, Resultados, autorizações e dinheiro | GPT implementa, Claude fiscaliza | Sem áreas vazias apresentadas como prontas; lista de decisões, lançamentos comprovados, ordem de atuação por projeto e pendência original; demonstração segura sem login |
| 4 | Integração MCP restrita por IA e projeto, executor/fiscalizador e retoma | GPT/Claude, por revisão independente | 10 missões de teste e 3 recusas intencionais; retoma idempotente; auditoria, limite, kill-switch, backup restaurado; sem ações pagas |
| 5 | ViannaLegal — piloto de marketing assistido por IA | Rede de agentes, aprovação Kathia | Temas, textos, visuais e distribuição preparados pelas IAs; sem trabalho manual de Luiz; monitorizar origem dos contactos e conversões; nenhum acesso a casos/confidências de clientes; publicar apenas após aprovação autorizada |
| 6 | Automatizar distribuição validada; avaliar WhatsApp e monetização | Rede de agentes | Medir resultados reais e custos antes de decidir novos gastos ou módulos |

## Contrato de continuidade
- PRs pequenos, linkados à auditoria e aos IDs existentes, com teste, build, prova e risco restante. Não assinalar conclusão apenas porque código ou uma tela existem.
- **Pedidos de aprovação ao Luiz vão à secção «Aprovações» do Command** ([como fazer](ops/APROVACOES-COMMAND.md)). O GitHub serve para as IAs se coordenarem; ele não acompanha por lá.
- Registar no GitHub as tarefas que a próxima IA deve retomar. Uma atribuição em PR não significa que a outra IA foi executada. Até existir mecanismo comprovado de despacho, não afirmar que Claude/GPT estão a trabalhar automaticamente.
- A revisão de segurança privada R2/R3 está em `pendencias_negocio`, descrita na auditoria #42. Nunca copiar o detalhe ou segredos para o repo público. Se indisponível neste ambiente, atribuir ao Claude com acesso; exigir prova sem dados sensíveis.
- Cronograma baseado em gates verificáveis, não em esperas artificiais de 4 semanas/90 dias. O piloto pode avançar em paralelo quando não dependa de componente insegura; nenhuma atividade comercial é automatizada sem aprovação adequada.

### Compatibilidade da atualização de segurança
A versão 1.1.0 do adaptador MCP declara peer fixo na versão anterior do SDK. O override limitado ao adaptador usa a versão corrigida do SDK, sem downgrade para adaptador vulnerável. A migração Zod 4 adapta a chave do schema de filtros e mantém a validação estrita. Não remover o override até haver combinação oficial compatível ou migração separada e testada. O teste HTTP das nove tools deve passar com os mocks e parser SSE que não espera que a ligação inteira feche. Isso não prova ligação com fornecedores reais.

### Visão inicial do aplicativo
A área Hoje mostra o que espera pelo Luiz e a tarefa mais urgente de cada projeto; o plano fica recolhido no Portfólio. Portfólio apresenta uma seleção inicial de referências públicas verificadas (READMEs e repositórios), agrupadas em negócios, aplicações independentes e infraestrutura. Não é inventário completo nem estado operacional. As entradas reais do catálogo existente continuam autenticadas; não associar automaticamente agentes a negócios, não versionar referências privadas nem duplicar pendências. As sugestões de próximos passos são propostas; os estados reais permanecem nas fontes canónicas. Manter as missões de demonstração acessíveis sem misturá-las com os dados do plano.

O acesso inicial do PWA apresenta o login existente por pedido do Luiz; a demonstração continua opcional. Nenhuma senha é armazenada no cliente. A sessão, controlo e proteções permanecem nos endpoints existentes; esta alteração de interface não fecha R2/R3 da auditoria.
