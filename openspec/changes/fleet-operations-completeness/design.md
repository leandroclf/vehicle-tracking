# Design: Completude das operações de frota

## Decisões
1. **Motoristas.** `drivers` pertence ao usuário; CNH única por usuário. `driver_vehicle_assignments` guarda histórico e permite um vínculo ativo por par.
2. **Associação múltipla.** `vehicle_ids` representa o conjunto final, como a tela já envia; lista vazia remove os vínculos.
3. **Exportação síncrona.** A resposta é o arquivo. O limite de linhas responde 413 em vez de truncar em silêncio.
4. **Comandos.** `/api/vehicles/commands` grava `sent_to_device` com o tipo aceito pelo despachante. Com `COMMANDS_DISPATCH_ENABLED` diferente de `true`, as duas rotas de criação respondem 503, porque o comando ficaria parado na fila.
5. **Redefinição de senha.** Token aleatório de 256 bits, armazenado por SHA-256, válido por 30 minutos e consumido em transação. Sem provedor de e-mail, a rota pública informa a indisponibilidade e um administrador gera o link em `POST /api/users/[id]/reset-link`. O token vai no fragmento da URL, fora do log de acesso.
6. **Sessões.** `users.password_changed_at` invalida JWT emitido antes da troca de senha.
7. **Limite de login.** Contagem por conta, em Redis; sem resposta do Redis em 500 ms, contagem em memória do processo. Não há contagem por origem: o cabeçalho `X-Forwarded-For` é controlado pelo cliente quando a aplicação está exposta sem proxy.
8. **Dados fabricados.** Tela sem fonte de dados perde o elemento em vez de exibir valor inventado. MFA responde 501: as tabelas não existem e nenhum código é entregue.
9. **Analytics.** As métricas de segurança contavam alertas de todos os usuários; passam a filtrar pelos veículos do usuário. Eficiência de rota, tempo ocioso e manutenção saem do painel por falta de fonte.
10. **Limites sob demanda.** `checkAlerts` consultava velocidade e combustível em julho de 2025. A refatoração `93fca2f` (novembro de 2025) trocou as consultas por uma lista vazia, sem decisão registrada. As duas regras voltam sobre `events` e `vehicle_status`, com o contrato de `AnalyticsAlert` mantido. Uma falha de banco agora responde 500; antes de `93fca2f` ela virava lista vazia. `evaluated` e `notEvaluated` são acréscimos, para que lista vazia não pareça verificação feita. O hook chamava `/api/analytics/alerts/check`, rota que nunca existiu, e passa a usar a rota real. No hook, `checkAlerts` conserva o retorno antigo e `checkThresholds` traz também a cobertura. Nenhuma tela chama essa verificação.
11. **Período no analytics.** A mesma refatoração deixou de aplicar o período em utilização e segurança; ele volta a valer. Veículos, motoristas e rotas nunca foram aplicados nas consultas. A exportação continua aceitando `vehicleIds`, `driverIds` e `regions`; o primeiro passa a ter efeito e os outros dois são declarados como ignorados.
12. **Menu recolhido e largura da tela.** Se a tela mudar de largura durante a gravação, vale a largura do fim: na tela larga o menu segue a escolha; na pequena ele não muda, e a escolha fica no navegador para a volta à tela larga.
13. **Estados separados para o menu (provisória, 2026-12-25).** O responsável decidiu que a escolha gravada em Configurações vale quando o navegador volta à tela larga e que o menu em tela pequena é independente. Um único valor servia às duas larguras: o botão em tela pequena trocava a preferência guardada, e a carga em tela pequena podia abrir o menu expandido. Agora há dois valores e só o da tela larga é guardado. A regra do item 12 continua válida.
14. **Sem sincronização do menu (provisória, 2026-12-25).** O botão da tela larga continua lembrado só no navegador, e a opção da conta não é aplicada em outros dispositivos. A caixa e o menu podem divergir; a tela explica isso. A API não muda.

## Questões em aberto
- **Tabela de origem.** A regra antiga lia `vehicle_positions`, ausente do schema atual. Foi mapeada para eventos `location_update`, pela hora de recebimento. Não há prova de que a consulta antiga tenha funcionado em execução.
- **Limites padrão.** Nenhum valor de velocidade ou combustível foi encontrado no histórico; quem chama precisa informar.
- **Combustível antigo.** A regra não exigia leitura recente, e isso foi mantido.
- **Unidade do combustível.** O alerta exibe `fuel_level` em %, como a regra antiga. O valor vem dos campos CAN ou OBD do rastreador e a unidade não foi confirmada com um aparelho.
- **Desempenho.** A verificação e o período filtram por `events.created_at`, sem índice próprio. Medir com volume real antes de criar um.
- **Navegador compartilhado.** O valor do menu não é separado por conta nem apagado ao sair. Quem entra depois herda a exibição anterior. Efeito só visual, sem correção (tarefa 4.27).
- **Gravação integral de preferências.** A tela envia todas as preferências a cada mudança, então uma aba ou um dispositivo com dados antigos pode desfazer mudanças feitas em outro. Enviar só um campo também não serve: a rota preenche os ausentes com o padrão. Vale para todas as preferências, não só para o menu, e segue sem correção (tarefa 4.28).
- **Insights.** Dependiam da função `analyze_fuel_efficiency` e da tabela `maintenance_schedules`, ausentes do schema. A API mantém o campo vazio e o declara em `unavailable`; a tela não o exibe.

## Rollback
As tabelas são novas e a coluna aceita nulo.
