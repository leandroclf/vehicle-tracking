# Validação: Deploy local em Docker

Data: 2026-12-24

| Verificação | Resultado |
|---|---|
| Migração 0006 em PostgreSQL 16: banco vazio, banco legado e reexecução | mesmo schema em banco novo e reexecutado (52 índices), sem erro |
| `docker compose config` de `compose.local.yml` e `docker-compose.dev.yml` | válido |
| `scripts/local-stack.sh up` no host | seis serviços: migração concluída e os demais saudáveis |
| `scripts/local-stack.sh smoke` contra a stack | aprovado, antes e depois da reconstrução da imagem |
| `scripts/local-stack.sh admin` com conta descartável, seguido de `/api/users`, `/api/roles` e da tela de usuários | 200 nas duas rotas; tela lista a conta |
| Navegador real (Chrome headless, sem rede externa): login, painel, veículos, motoristas, mapa, geocercas, relatórios, configurações, analytics, comandos, rastreamento, perfil e saída | páginas renderizam sem exceção; o mapa do Google não carrega sem chave e sem rede |
| Sintaxe de `local-stack.sh`, `migrate.cjs` e `smoke-local-stack.cjs` | sem erro |

## Revisão independente

Três rodadas de pré-revisão local por subagentes de leitura, sobre os SHAs `0108dad`, `ef196ee` e `96e79a1`. Os achados corrigidos têm teste quando a bancada permite executá-lo.

## Execução com dependências reais (2026-12-24)

| Verificação | Resultado |
|---|---|
| `next build` na imagem, `tsc --noEmit` e `eslint . --max-warnings=0` | sem erro |
| Jest unitário | 18 suítes, 55 testes aprovados |
| Integração com PostgreSQL 16 (`jest.integration.config.js`) | 2 suítes, 33 testes aprovados |
| Gateway e tracker (`node --test`), com `pg` e `ws` reais | 7 e 34 testes aprovados |

## Não executado

- Rastreador físico.
- Mapa do Google, que exige chave, e traçado de rota sobre ele.
