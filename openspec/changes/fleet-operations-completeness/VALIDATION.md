# Validação: Completude das operações de frota

Data: 2026-12-24

| Verificação | Resultado |
|---|---|
| Rotas de motoristas, vínculos, eventos, viagens, geocerca, exportação CSV e JSON, link e redefinição de senha, painel e MFA contra PostgreSQL 16, com isolamento entre usuários | aprovado |
| Uso simultâneo do mesmo token de redefinição: uma resposta 200 e uma 400 | aprovado |
| Limite de login com 30 tentativas simultâneas, em memória, com Redis simulado e com Redis sem resposta | aprovado |
| 19 arquivos de teste unitário do repositório (56 testes) em executor mínimo próprio | aprovado; repetido depois com o Jest |
| Consultas de analytics no PostgreSQL 16 | sem erro; limites das faixas conferidos |
| Sintaxe dos arquivos TypeScript alterados (esbuild) | sem erro |

As rotas foram empacotadas com substitutos de `next/server`, da autenticação e de `pg`.

Na stack local: a 11ª tentativa de login com senha errada recebe 429 com o Redis real, e a exportação XLSX gera um arquivo válido.

## Limitações conhecidas

As preferências de idioma, unidade, página inicial, layout e mapa são gravadas, mas nenhuma tela as aplica. As opções de notificação por e-mail, SMS e push também são apenas gravadas: não há envio. O tema é aplicado no navegador em que foi escolhido.

Abrir o aplicativo sem rede encerra a sessão, porque o token não pode ser verificado.

Os relatórios usam dias em UTC. A noite do último dia no horário de Brasília pertence ao dia seguinte.

Tokens emitidos antes da versão da senha seguem a regra por data, com precisão de segundos, até expirarem.

## Revisão independente

Três rodadas de pré-revisão local por subagentes de leitura, sobre os SHAs `0108dad`, `ef196ee` e `3eba823`, e uma quarta sobre `96e79a1`. Os achados corrigidos têm teste quando a bancada permite executá-lo.

## Execução com dependências reais (2026-12-24)

| Verificação | Resultado |
|---|---|
| `next build` na imagem, `tsc --noEmit` e `eslint . --max-warnings=0` | sem erro |
| Jest unitário | 18 suítes, 55 testes aprovados |
| Integração com PostgreSQL 16 (`jest.integration.config.js`) | 2 suítes, 33 testes aprovados |
| Gateway e tracker (`node --test`), com `pg` e `ws` reais | 7 e 34 testes aprovados |

## Correção e nova execução (2026-12-25)

A versão anterior deste documento dava como concluída a remoção de dados simulados. O histórico do veículo, as contagens dos filtros e o detalhe do alerta ainda exibiam valores fictícios, e o fluxo de relatórios pela tela não funcionava. Esses pontos foram corrigidos nesta etapa.

| Verificação | Resultado |
|---|---|
| `next build` na imagem, `tsc --noEmit` e `eslint . --max-warnings=0` | sem erro |
| Jest unitário | 20 suítes, 65 testes aprovados |
| Integração com PostgreSQL 16 | 2 suítes, 49 testes aprovados |
| Chrome na stack local, com rastreador simulado: cadastro de veículo e motorista, filtros, histórico, alerta, relatórios em PDF e XLSX, configurações e limpeza ao sair | 24 verificações aprovadas |

A revisão independente do SHA `7007cce`, por subagente de leitura, pediu correções: preferências de notificação que voltavam ao padrão, tela de configurações com dados parciais, gravações concorrentes e casos de borda em relatórios e veículos. Os pontos foram corrigidos com teste, exceto o encerramento da sessão sem rede, registrado como limitação. A segunda análise, sobre `311180b`, aprovou.

O resíduo daquela etapa, em que a falha de uma gravação também desfazia a mudança seguinte, foi corrigido em 4.21.

## Etapa de filtros e limites do analytics (2026-12-25)

Os números das seções anteriores valem para o SHA `311180b` e não cobrem as tarefas 4.18 a 4.22.

| Verificação | Resultado |
|---|---|
| Testes unitários de filtros, serviço de analytics e fila de preferências, em executor leve sem Docker | 19 aprovados |
| Os testes do serviço contra o código anterior | 4 falhas, pelos motivos esperados |
| Sintaxe dos arquivos alterados (esbuild) | sem erro |
| Integração com PostgreSQL, com dados fictícios (`operations.integration.test.ts`) | **pendente**: escrita, não executada |
| `tsc --noEmit`, `eslint`, Jest completo e `next build` | **pendente** |
| Navegador | **pendente** |

A revisão independente, somente de leitura, avaliou o SHA `4a25899` e pediu correção: um achado médio (falha em uma opção do mapa contaminava a seguinte) e seis baixos. O índice em `events.created_at` ficou como questão em aberto no design e os demais foram corrigidos. A segunda leitura aprovou o SHA `924a6fa` e apontou um resíduo baixo na reversão do menu lateral, corrigido em seguida: o menu só muda depois da gravação. A terceira leitura aprovou essa correção no SHA `8782dd4`, com dois achados baixos. No primeiro, a largura da tela usada era a do momento do clique; a correção aprovada no SHA `49dad10` lia a largura quando a gravação terminava. Os estados separados da tarefa 4.25 mantêm o efeito sem essa leitura, com teste **escrito e não executado** (`sidebar-preference.test.ts`). O segundo foi aceito como comportamento por decisão provisória: na tela larga, o botão do menu não atualiza a opção gravada, e a tela passa a explicar isso (4.26, conferência NOT_RUN). A separação entre tela larga e pequena (4.25) também tem testes **escritos e não executados** (NOT_RUN); eles cobrem as transições de estado, não o componente React nem o navegador. Os pareceres são estáticos e não substituem as verificações pendentes da tabela. Integração e build dependem de combinação prévia, uma execução por vez.

O build da imagem de teste foi interrompido após cerca de 9 minutos sem saída, com o host sobrecarregado (carga 61 e 93% do swap em uso). As consultas SQL novas ainda não rodaram em um banco real. A stack local continua com o código anterior.

## Não executado

- Rastreador físico.
- Desenho de geocerca e mapa do Google: exigem chave de API. Sem ela, a tela informa erro ao carregar o mapa.
