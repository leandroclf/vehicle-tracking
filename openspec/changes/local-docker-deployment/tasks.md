# Tasks: Deploy local em Docker

- [ ] 1.1 Migração 0006 idempotente e registrada no journal
  - Validação: banco vazio, banco legado e reexecução em PostgreSQL 16.
- [ ] 1.2 Dockerfile com lockfile, artefato `vendor/` e ponto de entrada
- [ ] 1.3 `compose.local.yml` com healthchecks e dependências
- [ ] 1.4 `scripts/local-stack.sh`: configuração, build, up, status, smoke, down
- [ ] 1.5 Smoke test ponta a ponta contra a stack
- [ ] 1.6 Makefile e scripts antigos sem `prune` global
- [ ] 1.7 Build da imagem e stack saudável no host
