# Design: Gateway de tempo real

## Decisões
1. **Processo próprio.** `realtime/gateway.js` contém a lógica com dependências injetadas; `realtime/server.js` conecta `ws`, `pg` e `jsonwebtoken`, já presentes no projeto.
2. **Token na primeira mensagem.** `{type:'auth', token}` em até 5 segundos. O token não aparece em URL nem em log de acesso.
3. **Falha fechada.** Mudança sem `userId` é descartada.
4. **Fonte única.** `LISTEN realtime_changes`, publicado na transação de origem. O canal Redis `db_changes` não tem produtor e não é consumido.
5. **Limites.** Origem permitida, tamanho de mensagem, conexões por usuário e descarte de cliente lento.
6. **Revalidação.** A cada 30 segundos a sessão é conferida; expiração, exclusão do usuário ou troca de senha encerram a conexão.
7. **Queda da fonte.** Ao perder o PostgreSQL, o gateway fecha as conexões; ao reconectar, o navegador relê o estado pela API.
8. **Telas.** `/tracking` exibia veículos fixos no código e passa a usar a frota do usuário. O sino de notificações passa a listar somente notificações, porque cada alerta já gera a sua conforme a preferência.

## Compatibilidade
São removidos `websocket-standalone.js`, `ws-test.js`, `src/lib/realtime/websocket-server.ts`, `src/app/layout-with-realtime.tsx` e o conjunto `tracking-service`, `use-tracking`, `tracking-dashboard` e `realtime-map`, sem uso em nenhuma rota.
