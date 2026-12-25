# Spec Delta: tracking

### Requirement: Confirmação após persistência
O tracker SHALL confirmar registros somente depois do COMMIT.

#### Scenario: Banco indisponível
- **WHEN** a gravação falha
- **THEN** nenhum ACK positivo é enviado e a conexão é encerrada para forçar o reenvio

#### Scenario: Reenvio
- **WHEN** o dispositivo repete um quadro já gravado
- **THEN** o tracker confirma e não cria eventos, viagens ou alertas novos

### Requirement: Integridade de quadro
O tracker SHALL remontar quadros fragmentados e SHALL descartar quadros com CRC inválido.

### Requirement: Dispositivo cadastrado
O tracker SHALL recusar IMEI sem veículo cadastrado.

### Requirement: Viagens derivadas de telemetria
O tracker SHALL abrir e encerrar viagens a partir de ignição e movimento, com distância acumulada entre posições.

### Requirement: Ordem temporal
Um registro mais antigo que o estado atual SHALL entrar no histórico sem alterar a última posição.
