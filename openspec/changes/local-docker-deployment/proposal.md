# Proposal: Deploy local em Docker

## Change ID
`local-docker-deployment`

## Status
Aprovado para implementação. Aprovação: pedido direto do responsável pelo produto em 2026-12-24 (planejar em specs e implementar até o deploy em Docker local).

## Problem
A stack versionada não sobe. O banco falha na inicialização, a imagem de produção não contém o ponto de entrada e os dois diretórios de migração criam schemas diferentes.

## Goals
- Um comando sobe banco, Redis, migrações, aplicação, gateway de tempo real e tracker na máquina host.
- `drizzle/` passa a ser o único caminho de migração, válido em banco vazio e em banco já existente.
- A imagem usa o lockfile e não carrega arquivos `.env*`.

## Non-Goals
- Alterar workflows de CI, staging Cloudflare ou produção.
- Alterar as migrações 0000 a 0005.

## Success Criteria
- Banco vazio e banco criado pelos scripts antigos chegam ao mesmo conjunto de tabelas.
- `scripts/local-stack.sh up` termina com todos os serviços saudáveis e o smoke test aprovado.

## Risks
| Risco | Mitigação |
|---|---|
| Conflito com outros containers do host | projeto compose próprio, portas em 127.0.0.1 e configuráveis, sem `container_name` |
| Segredo versionado | segredos gerados em `.local/`, ignorado pelo git e pela imagem |
| Remoção acidental de dados de outros projetos | nenhum comando `prune`; os alvos `clean` do Makefile passam a atuar só neste projeto |
