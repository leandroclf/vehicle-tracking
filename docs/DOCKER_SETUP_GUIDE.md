# Stack local em Docker

Sobe a aplicação completa na máquina, com portas publicadas somente em `127.0.0.1`.

## Requisitos

Docker com Compose v2, Bash, `curl` e `openssl`. O build baixa pacotes de `registry.npmjs.org`.

## Uso

```bash
scripts/local-stack.sh up       # cria a configuração, constrói, sobe e aguarda
scripts/local-stack.sh smoke    # testa rastreador, banco, API e tempo real
scripts/local-stack.sh status
scripts/local-stack.sh logs app
scripts/local-stack.sh down     # para e mantém os dados
```

O `make` oferece os mesmos comandos.

## Serviços

| Serviço | Função | Porta no host |
| --- | --- | --- |
| `postgres` | Banco PostgreSQL 16 | não publicada |
| `redis` | Limite de login e health check | não publicada |
| `migrate` | Aplica `drizzle/` e termina | não publicada |
| `app` | Next.js | 3000 |
| `realtime` | Gateway WebSocket | 3001 |
| `tracker` | Teltonika, Queclink e Concox por TCP | 5027, 5029, 5030 |

## Configuração

O primeiro `up` cria `.local/stack.conf` com senhas aleatórias, permissão 600 e fora do Git. Edite o arquivo para trocar portas, limite de velocidade ou a chave do Google Maps. `APP_PORT`, `WS_PORT` e `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` são fixados no build: depois de alterá-los, execute `up` de novo.

Se as sub-redes `10.213.47.0/28` e `10.213.47.16/28` já estiverem em uso, defina `DATA_SUBNET` e `EDGE_SUBNET` no mesmo arquivo.

A senha do banco vale a partir da criação do volume. Apagar `stack.conf` e manter o volume impede a conexão.

## Primeiro acesso

1. Registre uma conta em `http://localhost:3000/register`.
2. Conceda o papel de administrador: `scripts/local-stack.sh admin voce@exemplo.com`.
3. Cadastre um veículo com o IMEI do rastreador e aponte o equipamento, ou um simulador na própria máquina, para a porta do protocolo.

A porta do rastreador não fica acessível pela rede. Um equipamento físico exige uma decisão de publicação à parte.

## Comandos ao veículo

O envio fica desligado. `COMMANDS_DISPATCH_ENABLED=true` em `stack.conf` libera a fila. O bloqueio só é enviado com o veículo abaixo de 20 km/h; leia `tracker-server/README.md` antes de habilitar.

## Backup e remoção dos dados

```bash
docker compose --env-file .local/stack.conf -f compose.local.yml exec -T postgres pg_dump -U vehicle_tracking vehicle_tracking > backup.sql
docker compose --env-file .local/stack.conf -f compose.local.yml down --volumes   # apaga o banco local
```

## Desenvolvimento no host

```bash
make dev-db
export DATABASE_URL=postgresql://postgres:postgres123@localhost:5432/vehicle_tracking
pnpm run migrate
pnpm dev
```
