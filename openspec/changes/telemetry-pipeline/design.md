# Design: Pipeline de telemetria

## Decisões
1. **Remontagem por conexão.** Cada socket tem um buffer limitado a 64 KiB. Quadros são extraídos por protocolo e processados em sequência.
2. **CRC obrigatório.** CRC-16/IBM para Teltonika e CRC-16/X-25 para Concox. Quadro inválido é descartado sem ACK positivo.
3. **Transação por lote.** A linha de `vehicle_status` é bloqueada, os registros são aplicados em ordem e o ACK só é enviado depois do COMMIT.
4. **Idempotência.** `events.dedupe_key` com índice único por veículo. Registro repetido não altera estado.
5. **Registro atrasado.** Entra no histórico, mas não muda estado atual, viagem ou alerta.
6. **Alertas por transição.** Velocidade, bateria, pânico e geocerca geram alerta na mudança de estado, não a cada posição.
7. **Viagem.** Começa com ignição ligada (ou velocidade acima de 5 km/h quando não há sinal de ignição) e termina com ignição desligada, parada prolongada ou perda de sinal. Distância em km e duração em segundos.
8. **Publicação com `pg_notify`.** Ocorre dentro da transação: um rollback não publica, e o tracker não precisa de cliente Redis.
9. **Comandos.** Encoders Codec 12 e Concox 0x80, um comando em voo por dispositivo. Comando cru exige `COMMANDS_ALLOW_RAW=true`.

## Rollback
Reverter a imagem do tracker. As colunas novas aceitam nulo.
