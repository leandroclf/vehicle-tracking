# Validação: Deploy local em Docker

Data: 2026-12-24

| Verificação | Resultado |
|---|---|
| Migração 0006 em PostgreSQL 16: banco vazio, banco legado e reexecução | mesmo schema em banco novo e reexecutado (52 índices), sem erro |
| `docker compose config` de `compose.local.yml` e `docker-compose.dev.yml` | válido |
| Sintaxe de `local-stack.sh`, `migrate.cjs` e `smoke-local-stack.cjs` | sem erro |

## Pendente

- Tarefas 1.5 e 1.7: build das imagens, stack saudável no host e smoke test. Dependem de baixar pacotes durante o build.

## Revisão independente

Pré-revisão local por subagentes de leitura sobre o SHA `0108dad95a521456e1e7c8f828c414c9c3acf24f`. Os achados corrigidos têm teste quando a bancada permite executá-lo.

## Não executado

- `pnpm install`, `typecheck`, `lint`, `jest` e `next build`: o acesso a `registry.npmjs.org` foi negado nesta sessão e o host não tem `node_modules`.
- Navegador real e rastreador físico.
