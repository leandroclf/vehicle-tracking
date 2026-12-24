# Validação: Pipeline de telemetria

Data: 2026-12-24

| Verificação | Resultado |
|---|---|
| Protocolos com vetores de quadro e fragmentação TCP (`node --test`) | aprovado |
| `TrackerApp` em loopback: login, ACK, limite de conexões e encerramento | aprovado |
| Integração com PostgreSQL 16: viagem, reenvio, alerta por transição, geocerca, preferência, posição sem fix, rollback, offline e comandos | aprovado |

Na integração, o módulo `pg` foi substituído por um adaptador sobre `psql`, porque o pacote não podia ser instalado. O SQL executado é o do serviço.

## Não executado

- `pnpm install`, `typecheck`, `lint`, `jest` e `next build`: o acesso a `registry.npmjs.org` foi negado nesta sessão e o host não tem `node_modules`.
- Navegador real e rastreador físico.
