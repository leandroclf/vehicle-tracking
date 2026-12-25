# 🚗 LF Soluções | Gestão de Frotas

Produto de propriedade da LF Soluções.

## 📋 Status do Projeto

Os recursos implementados, as limitações e a ordem de evolução estão em [openspec/ROADMAP.md](./openspec/ROADMAP.md). O que foi verificado em cada mudança está no `VALIDATION.md` do respectivo change.

## 📚 Documentação

- [Stack local em Docker](./docs/DOCKER_SETUP_GUIDE.md)
- [Roadmap e especificações](./openspec/README.md)
- [Servidor de rastreamento](./tracker-server/README.md)
- [Implantação em staging](./docs/STAGING-G7-DEPLOYMENT.md)

## ✅ Funcionalidades

- **Contas:** registro, login com limite de tentativas, papéis e redefinição de senha por link gerado pelo administrador.
- **Rastreamento:** recepção TCP de Teltonika, Queclink e Concox, viagens, eventos, geocercas e alertas.
- **Tempo real:** gateway WebSocket autenticado que entrega a cada usuário somente os próprios dados.
- **Operação:** veículos, motoristas e vínculos, comandos remotos com confirmação, relatórios e exportação em CSV, JSON e XLSX.

Login social, SMS, e-mail e autenticação em dois fatores não estão disponíveis.

## 🏗️ Arquitetura Atual

Consulte os diretórios `src/app`, `src/lib`, `src/components`, `drizzle`, `migrations`, `realtime`, `tracker-server` e `compose.local.yml` para a arquitetura executável atual.

## Operação e prontidão de produção

### Classificação atual

O projeto **não tem aceitação de produção**: as validações abaixo são locais e offline, e a validação funcional completa depende de serviços externos.

Baseline anterior à evolução de dezembro de 2026 (checks offline do host, sem rede externa, contas ou Docker). O código atual foi verificado com dependências reais e na stack Docker local; os resultados estão nos `VALIDATION.md` em `openspec/changes/`:

- `pnpm run typecheck`, `pnpm test` (Jest) e `pnpm run build` passaram, assim como a conformance do contrato do produto e a verificação do lockfile.
- `next.config.js` mantém `ignoreBuildErrors` e `ignoreDuringBuilds` em `false`; o build não ignora erros de TypeScript nem de ESLint.
- Não houve execução de lint dedicado, integração externa, CI remoto nem aceitação em produção; nenhum deploy foi realizado.
- A aplicação depende de PostgreSQL, Redis, WebSocket tracker e Google Maps para validação funcional completa.

### Variáveis obrigatórias

Configure as variáveis abaixo fora do repositório, por arquivo `.env` local não versionado, secrets do orquestrador ou `wrangler secret put` no Cloudflare:

| Variável | Obrigatória | Uso |
| --- | --- | --- |
| `DATABASE_URL` | Sim | Conexão PostgreSQL usada pela aplicação e migrações. |
| `JWT_SECRET` | Sim em produção | Segredo JWT com pelo menos 32 caracteres. Valores de demonstração são bloqueados em produção. |
| `JWT_EXPIRES_IN` | Não | Expiração de JWT; padrão `7d`. |
| `REDIS_URL` | Recomendado | Redis usado por health checks e limite de login. |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | Sim para mapas | Chave pública do Google Maps. |
| `NEXT_PUBLIC_WS_URL` | Sim para realtime web | URL WebSocket exposta ao cliente. |
| `NEXT_PUBLIC_APP_URL` | Recomendado | URL pública da aplicação. |

Para Cloudflare Workers, não salve segredos em `wrangler.toml`; use:

```bash
wrangler secret put JWT_SECRET --env production
```

### Comandos de validação

```bash
pnpm install --frozen-lockfile
pnpm run test
pnpm run typecheck
pnpm run lint
pnpm run build
pnpm run migrate
pnpm run start
```

### Instalação congelada e regeneração do lockfile

Use o pnpm fixado em `packageManager` (atualmente `pnpm@10.0.0-rc.2`).

```bash
# Instalação normal e reprodutível
pnpm install --frozen-lockfile

# Regeneração deliberada do lockfile (somente ao alterar dependências)
pnpm install --lockfile-only --ignore-scripts
git diff pnpm-lock.yaml   # revise o diff antes de commitar
pnpm install --frozen-lockfile
```

Se a instalação congelada falhar, diagnostique a mensagem de erro: ela pode indicar lockfile divergente do `package.json`, mas também rede, integridade de pacote ou permissões. Não contorne a falha removendo `--frozen-lockfile`.

### Deploy e rollback

1. Gere e aplique migrações em ambiente de homologação antes da produção.
2. Execute `pnpm run test`, `pnpm run typecheck`, `pnpm run lint` e `pnpm run build`.
3. Publique a imagem/container ou worker somente após validações verdes.
4. Para rollback, reverta para a última imagem/tag aprovada e reaplique somente migrações reversíveis previamente testadas. Migrações destrutivas exigem plano manual de restauração de backup.

### Bloqueios conhecidos

- Nenhum rastreador físico foi testado. Confirme protocolo e comandos com o modelo real antes de habilitar o bloqueio.
- A validação funcional completa requer PostgreSQL/Redis e dados de teste compatíveis com as migrações.
