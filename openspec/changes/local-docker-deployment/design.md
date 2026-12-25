# Design: Deploy local em Docker

## Decisões
1. **Migração 0006 consolidada.** Repete, de forma idempotente, `migrations/post_baseline_hardening.sql` e acrescenta as estruturas dos outros changes. Só adiciona objetos (EXPAND).
2. **Serviço `migrate` de execução única.** Aplicação, gateway e tracker dependem de `service_completed_successfully`. Nada é montado em `docker-entrypoint-initdb.d`.
3. **Uma imagem para aplicação, gateway e migração.** Estágios `deps`, `build` e `runtime`, com `pnpm install --frozen-lockfile`. O runtime executa como usuário sem privilégios.
4. **Configuração local.** `scripts/local-stack.sh` gera `.local/stack.conf` com permissão 600. O nome evita o padrão `.env*`, reservado a credenciais.
5. **Variáveis `NEXT_PUBLIC_*`.** São fixadas no build; o compose as repassa como `args`. Nenhum segredo entra como `arg`.

6. **Arquivos antigos.** `docker-compose.yml`, `dev.sh`, `dev.bat`, `docker-setup.*` e `init-db.js` foram removidos: apontavam para arquivos inexistentes, não iniciavam ou apagavam recursos de outros projetos com `docker system prune`. `docker-compose.dev.yml` passa a oferecer somente PostgreSQL 16 e Redis, em volume novo; o volume antigo não é tocado.
7. **Isolamento.** Banco e Redis ficam em rede interna sem porta publicada; os demais contêineres usam sistema de arquivos somente leitura e nenhuma capability.

## Alternativas descartadas
- Corrigir a ordem do initdb: manteria dois caminhos de migração.
- Aplicar migrações no início da aplicação: réplicas disputariam a execução.

## Rollback
Parar o projeto compose. A migração 0006 só adiciona objetos, e a versão anterior da aplicação os ignora.
