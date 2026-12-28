# LRNS Command — instalação móvel (PWA)
Objetivo aprovado em 28/12/2026: instalar no iPhone já, sem esperar pela nova central de seis telas (PR #38) nem comprar serviços.
Esta alteração é independente da migração do workspace. Preserva as missões, autenticação e MCP existentes, sem mudar contas ou permissões.

## Instalação (depois do deploy HTTPS)
1. Abrir https://agent-network-mcp-oddn.vercel.app/command no Safari do iPhone.
2. Partilhar → Adicionar ao ecrã principal.
3. Ativar Abrir como aplicação web, se disponível → Adicionar.
4. Abrir o ícone LRNS Command e autenticar-se no painel habitual, se necessário.

A PWA inicia em /command, em modo standalone, e permite navegar para /dashboard para login. O service worker controla apenas /command e só intercepta navegação GET dessa página, em rede. Não guarda respostas, sessões, mensagens, dados comerciais ou aprovações; offline apresenta aviso estático. Não há fila offline, push, execução autónoma do iPhone, integração com lojas nem SaaS multiempresa neste passo. A operação continua a depender dos workers já previstos.

## Validação
Executar npm test e npm run build. Conferir manifest, PNGs, headers do service worker e testar instalação no iPhone real. Não confundir o deploy da PWA com a implantação do PR #38. Não há novas dependências nem custos.

### Consulta temporária sem login

Em `/command`, visitantes sem sessão (API responde 401) entram automaticamente em demonstração de leitura, com dados fictícios locais. Não é uma sessão operacional: não consulta dados privados nem envia comandos, mensagens ou autorizações. A API e o Dashboard mantêm autenticação. Para voltar a exigir login na consulta, retirar a alternativa de demonstração em `app/command/page.js`. Preservar esta separação ao integrar o PR #38.

### Navegação dos indicadores

Os quatro indicadores de missões encaminham para a lista filtrada pelo mesmo conjunto de estados usado na contagem. Permitem regressar à visão geral e consultar os detalhes, inclusive na demonstração sem login. As operações reais continuam autenticadas. Integrar também este comportamento ao atualizar o painel do PR #38.
