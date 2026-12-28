# Acesso ao LRNS Command: recuperação, sessões e limites

## Recuperar a senha (proprietário)
1. Em `/command`, tocar em **Esqueci a senha** e depois em **Abrir a verificação**.
2. Entrar na conta Supabase do projeto e tocar em **Run** (o comando já vem escrito).
3. Abrir a ligação que aparece, escolher a senha nova e entrar.

A ligação vale 15 minutos e uma só utilização. Pedir outra invalida a anterior. Guardar a senha nova termina todas as sessões abertas.

## Porque é seguro
- **Prova de identidade:** só quem entra na conta Supabase do proprietário emite a ligação. A função está vedada à API pública e à própria chave do servidor. Quem já tem acesso SQL de administrador ao projeto também a pode emitir; esse acesso já permitia trocar a senha diretamente.
- A base de dados guarda apenas o SHA-256 dos tokens e o hash scrypt da senha. O token viaja no fragmento da ligação (não chega aos logs do servidor) e sai logo da barra de endereço.
- A senha é definida pelo proprietário na página. Não passa por chat, GitHub ou IA.
- **Sessões:** aleatórias, 7 dias, registadas na base de dados e revogáveis. O botão **Sair** termina a sessão atual. Já não dependem da chave do Supabase como segredo de assinatura.
- **Limites:** 5 tentativas por origem e 100 no total em cada 15 minutos. O limite é reservado antes de verificar a senha, por isso pedidos simultâneos não o contornam. O IP só é guardado como HMAC.
- Risco aceite: um ataque distribuído pode esgotar o limite total e atrasar um novo login até 15 minutos. Sessões já abertas continuam a funcionar.

## Terminar todas as sessões sem mudar a senha
No SQL Editor: `delete from public.dashboard_sessoes where true;`

## Ensaio local
Postgres 16 + PostgREST 12 com `memory/command.sql` e `memory/dashboard-acesso.sql`, `next start` na porta 3200 e `python3 tests/e2e/dashboard-acesso.local.py`. O script usa Postgres em `/tmp`, porta 5544, e senhas fictícias.
