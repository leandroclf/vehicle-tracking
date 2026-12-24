# Validação: Gateway de tempo real

Data: 2026-12-24

| Verificação | Resultado |
|---|---|
| Testes unitários do gateway (`node --test`) | aprovado |
| Processos reais do tracker e do gateway, PostgreSQL 16 e cliente do navegador empacotado: posição ao dono, isolamento entre usuários, token inválido, origem recusada, reconexão com nova inscrição e sessão revogada | aprovado |

Nesse teste, `pg`, `jsonwebtoken`, `winston` e `dotenv` foram adaptadores de bancada; `ws` é o pacote real.

## Não executado

- `pnpm install`, `typecheck`, `lint`, `jest` e `next build`: o acesso a `registry.npmjs.org` foi negado nesta sessão e o host não tem `node_modules`.
- Navegador real e rastreador físico.
