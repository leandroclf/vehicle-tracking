# Validação: Gateway de tempo real

Data: 2026-12-24

| Verificação | Resultado |
|---|---|
| Testes unitários do gateway (`node --test`) | aprovado |
| Processos reais do tracker e do gateway, PostgreSQL 16 e cliente do navegador empacotado: posição ao dono, isolamento entre usuários, token inválido, origem recusada, reconexão com nova inscrição e sessão revogada | aprovado |

Nesse teste, `pg`, `jsonwebtoken`, `winston` e `dotenv` foram adaptadores de bancada; `ws` é o pacote real. O smoke test da stack repete login, posição e entrega com os pacotes reais.

Na stack local, com Chrome e rastreador simulado: `/tracking` abre a conexão com o gateway e atualiza posição e velocidade sem recarregar.

## Execução com dependências reais (2026-12-24)

| Verificação | Resultado |
|---|---|
| `next build` na imagem, `tsc --noEmit` e `eslint . --max-warnings=0` | sem erro |
| Jest unitário | 18 suítes, 55 testes aprovados |
| Integração com PostgreSQL 16 (`jest.integration.config.js`) | 2 suítes, 33 testes aprovados |
| Gateway e tracker (`node --test`), com `pg` e `ws` reais | 7 e 34 testes aprovados |

## Não executado

- Rastreador físico.
