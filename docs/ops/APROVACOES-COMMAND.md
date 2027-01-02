# Aprovações no Command

**Regra do dono (02/01/2027):** tudo o que precise da aprovação do Luiz vai à secção «Aprovações» do Command. Um comentário ou um PR no GitHub não conta como pedido de aprovação: ele quase não usa o GitHub.

## Como funciona
- Tabela `command_aprovacoes` (`memory/command-aprovacoes.sql`), rota `/api/command/aprovacoes`, ecrã `app/command/aprovacoes.js`.
- O Luiz vê a peça completa, com imagens, e escolhe: aprovar, pedir alterações (com texto) ou recusar. O «Hoje» avisa quando há peças à espera.
- **Aprovar não publica.** Só fica registado. Quem publica confirma primeiro `decisao = 'aprovada'` e que `falta` está vazio.
- Mudar o título, o destino, o texto ou as imagens anula a decisão, por um trigger na base: ele só aprova o que viu.

## Para as IAs
- **Claude:** insere e lê a tabela pelo Supabase. Nunca preenche `decisao`.
- **GPT:** se não tiver acesso à base, escreve na fila «PARA O COMMAND» com o texto final, as imagens, o canal, a data e o que falta. O Claude insere na execução seguinte.
- `por_conferir` preenchido: a peça aparece sem botões, com o motivo. Usar enquanto faltar uma fonte ou uma revisão. Limpar só depois de conferida.
- `falta`: o que é preciso além do sim do Luiz. Nos conteúdos jurídicos, a aprovação da Kathia entra sempre aqui.
- No início de cada execução, ler as decisões novas e agir: corrigir o que ele pediu, ou seguir para o passo seguinte autorizado.
- Nunca pôr dados de clientes, casos ou segredos.
- No mesmo ecrã, mais abaixo, estão as missões das IAs para autorizar ou registar. São outra lista: não pôr conteúdos lá.
