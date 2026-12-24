# Design: Gateway de tempo real

## Decisões
1. **Processo próprio.** `realtime/gateway.js` contém a lógica com dependências injetadas; `realtime/server.js` conecta `ws`, `pg`, `ioredis` e `jsonwebtoken`, já presentes no projeto.
2. **Token na primeira mensagem.** `{type:'auth', token}` em até 5 segundos. O token não aparece em URL nem em log de acesso.
3. **Falha fechada.** Mudança sem `userId` é descartada.
4. **Duas fontes.** `LISTEN realtime_changes` recebe o tracker; o canal Redis `db_changes` mantém o `notifyChange` da aplicação.
5. **Limites.** Origem permitida, tamanho de mensagem, conexões por usuário e descarte de cliente lento.
6. **Expiração.** A conexão é encerrada quando o JWT expira.

## Compatibilidade
`websocket-standalone.js`, `ws-test.js` e `src/lib/realtime/websocket-server.ts` são removidos: nenhum era iniciado pela stack.
