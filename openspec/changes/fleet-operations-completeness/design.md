# Design: Completude das operações de frota

## Decisões
1. **Motoristas.** `drivers` pertence ao usuário; CNH única por usuário. `driver_vehicle_assignments` guarda histórico e permite um vínculo ativo por par.
2. **Associação múltipla.** `vehicle_ids` representa o conjunto final, como a tela já envia; lista vazia remove os vínculos.
3. **Exportação síncrona.** A resposta é o arquivo. O limite de linhas responde 413 em vez de truncar em silêncio.
4. **Comandos.** `/api/vehicles/commands` grava `sent_to_device` com o tipo aceito pelo despachante. Com `COMMANDS_DISPATCH_ENABLED` diferente de `true`, as duas rotas de criação respondem 503, porque o comando ficaria parado na fila.
5. **Redefinição de senha.** Token aleatório de 256 bits, armazenado por SHA-256, válido por 30 minutos e consumido em transação. Sem provedor de e-mail, a rota pública informa a indisponibilidade e um administrador gera o link em `POST /api/users/[id]/reset-link`. O token vai no fragmento da URL, fora do log de acesso.
6. **Sessões.** `users.password_changed_at` invalida JWT emitido antes da troca de senha.
7. **Limite de login.** Contagem por conta, em Redis; sem resposta do Redis em 500 ms, contagem em memória do processo. Não há contagem por origem: o cabeçalho `X-Forwarded-For` é controlado pelo cliente quando a aplicação está exposta sem proxy.
8. **Dados fabricados.** Tela sem fonte de dados perde o elemento em vez de exibir valor inventado. MFA responde 501: as tabelas não existem e nenhum código é entregue.
9. **Analytics.** As métricas de segurança contavam alertas de todos os usuários; passam a filtrar pelos veículos do usuário. Eficiência de rota, tempo ocioso e manutenção saem do painel por falta de fonte.

## Rollback
As tabelas são novas e a coluna aceita nulo.
