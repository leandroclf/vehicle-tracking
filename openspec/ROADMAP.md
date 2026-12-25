# Roadmap de evolução

Data: 2026-12-24 · Base: `3f4f645` (`origin/main` conferido em leitura com `git ls-remote` em 2026-12-25).

Aprovação: pedido direto do responsável pelo produto em 2026-12-24 (planejar em specs e implementar até o deploy em Docker local).

## Diagnóstico comprovado

| Defeito | Evidência | Change |
|---|---|---|
| Nenhuma posição de GPS é gravada | upsert usa `direction` e `battery`, colunas inexistentes em `vehicle_status` (erro reproduzido em PostgreSQL 16) | telemetry-pipeline |
| Histórico e viagens sempre vazios | nenhum processo insere em `events` nem em `trips` | telemetry-pipeline |
| Alerta falso de bateria | tensão em volts comparada com 20% | telemetry-pipeline |
| Quadros reais não são decodificados | Codec 8 lido com IDs de 2 bytes, CRC por XOR, sem remontagem de TCP; Queclink lê a versão do protocolo como IMEI; Concox usa divisor errado | telemetry-pipeline |
| Tempo real inexistente | `websocket-standalone.js` é um eco sem autenticação e o `WebSocketManager` do navegador simula a conexão | realtime-gateway |
| `pnpm migrate` incompleto | não cria `roles`, `notifications`, `user_settings`, `reports` nem `profiles.role_id` (reproduzido) | local-docker-deployment |
| `docker compose up` não inicializa o banco | o initdb executa `20261006_payment_harness.sql` antes de `init.sql` (reproduzido) | local-docker-deployment |
| Imagem de produção não inicia | `server.js` não é copiado; `npm install` ignora o lockfile e o pacote em `vendor/` | local-docker-deployment |
| Métricas de segurança misturam usuários | `getSecurityMetrics` lê alertas sem filtrar o dono | fleet-operations-completeness |
| Mapa em tempo real vazio e rota aleatória | a página não passa os veículos ao mapa; o histórico de rota usa `Math.random` | fleet-operations-completeness |
| Rotas que simulam sucesso ou falham sempre | motoristas (501), `geofences/check`, `monitoring/export`, `vehicles/commands`, OTP, redefinição de senha | fleet-operations-completeness |

## Ordem de execução

1. `local-docker-deployment`: schema único e stack executável.
2. `telemetry-pipeline`: do quadro TCP ao banco.
3. `realtime-gateway`: do banco ao navegador.
4. `fleet-operations-completeness`: contratos publicados sem implementação real.

## Fora deste ciclo

Cada item exige uma decisão de produto, um contrato externo ou um equipamento. Nenhum deles é pré-requisito dos quatro changes.

- Login social (Google, Facebook, Apple): exige registro de aplicativo em cada provedor.
- Envio de e-mail e SMS: exige escolha de provedor.
- Autenticação em dois fatores: exige tabelas de fatores, cifragem do segredo TOTP e canal de recuperação. O código em `mfa-service.ts` não tem rota ativa.
- Seleção de seções na exportação de analytics: o arquivo traz sempre frota e segurança.
- Agendamento de relatórios e relatórios de consumo, comportamento e eficiência: exigem processo agendado ou dado que os rastreadores não enviam hoje.
- Efeito das preferências de idioma, unidade, layout e notificação: hoje são apenas gravadas.
- Insights automáticos: a regra antiga dependia de função e tabela que não existem no schema.
- Previsão do tempo, manutenção e combustível com dados reais: exigem fonte de dados.
- Recepção UDP: nenhum dispositivo do cadastro atual depende dela.
- Homologação com rastreador físico.
- Promoção a staging e produção: segue `docs/STAGING-G7-DEPLOYMENT.md` e exige pedido explícito.
