# Tracker Server

Recebe telemetria de rastreadores por TCP e grava posição, histórico, viagens, geocercas e alertas no PostgreSQL.

| Protocolo | Porta | Suporte |
|---|---|---|
| Teltonika | 5027 | Codec 8, 8 Extended e 16; comandos por Codec 12 |
| Queclink | 5029 | relatórios de posição, heartbeat e comandos `AT+` |
| Concox GT06 | 5030 | login, posição, alarme, heartbeat e comandos 0x80 |

O dispositivo só recebe confirmação depois do COMMIT. IMEI sem veículo cadastrado é recusado. `GET /health` responde na porta 5080 e verifica o banco.

## Variáveis

| Variável | Padrão | Uso |
|---|---|---|
| `DATABASE_URL` | obrigatória | conexão com o PostgreSQL |
| `DATABASE_SSL`, `DATABASE_CA_CERT` | TLS verificado em produção | `disable` desliga TLS em rede privada; o segundo recebe a CA em PEM |
| `TRACKER_TCP_PORT`, `QUECLINK_TCP_PORT`, `CONCOX_TCP_PORT` | 5027, 5029, 5030 | portas TCP |
| `TRACKER_HEALTH_PORT` | 5080 | verificação de saúde |
| `SPEED_LIMIT_KMH` | 120 | limite do alerta de velocidade |
| `LOW_BATTERY_PERCENT` | 20 | limite do alerta de bateria |
| `OFFLINE_AFTER_MS` | 600000 | tempo sem contato até marcar offline |
| `COMMANDS_DISPATCH_ENABLED` | desligado | `true` ativa o envio de comandos |
| `COMMANDS_BLOCK_MAX_SPEED_KMH` | 20 | acima dessa velocidade o bloqueio é recusado |
| `COMMANDS_MAX_POSITION_AGE_MS` | 120000 | idade máxima da velocidade para aceitar o bloqueio |
| `COMMANDS_ALLOW_RAW` | desligado | `true` aceita texto livre em `metadata.raw_command` |
| `<PROTOCOLO>_CMD_<TIPO>` | embutido | ajusta o texto do comando, por exemplo `TELTONIKA_CMD_BLOCK_VEHICLE` |

O bloqueio só é enviado com velocidade recente e válida, mesmo com a ignição desligada. Um registro posterior sem GPS torna a velocidade desconhecida e o bloqueio é recusado. Um veículo estacionado que reporta em intervalos longos exige `COMMANDS_MAX_POSITION_AGE_MS` maior, com o risco de decidir sobre uma posição mais antiga.

`activate_siren`, `deactivate_siren` e `flash_lights` não têm texto padrão: sem a variável `<PROTOCOLO>_CMD_<TIPO>`, terminam como falha.

Valide os comandos de bloqueio com o modelo físico antes de ativar o despacho: a saída digital ligada ao relé varia por instalação.

## Testes

```bash
npm test
TEST_DATABASE_URL=postgres://... npm test   # inclui a integração com PostgreSQL migrado
```
