# Design: Completude das operações de frota

## Decisões
1. **Motoristas.** `drivers` pertence ao usuário; CNH única por usuário. `driver_vehicle_assignments` guarda histórico e permite um vínculo ativo por par.
2. **Associação múltipla.** `vehicle_ids` representa o conjunto final, como a tela já envia; lista vazia remove os vínculos.
3. **Exportação síncrona.** A resposta é o arquivo. O limite de linhas responde 413 em vez de truncar em silêncio.
4. **Comandos.** `/api/vehicles/commands` grava `sent_to_device` com o tipo aceito pelo despachante.
5. **Redefinição de senha.** Token aleatório de 256 bits, armazenado por SHA-256, válido por 30 minutos e consumido em transação. Sem provedor de e-mail, a rota pública informa a indisponibilidade.
6. **Sessões.** `users.password_changed_at` invalida JWT emitido antes da troca de senha.
7. **Limite de login.** Contagem em Redis por conta e por origem; sem Redis, contagem em memória do processo.

## Rollback
As tabelas são novas e a coluna aceita nulo.
