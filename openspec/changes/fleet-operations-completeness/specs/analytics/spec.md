# Spec Delta: analytics

### Requirement: Isolamento das métricas
As métricas SHALL considerar somente veículos, viagens e alertas do usuário autenticado.

### Requirement: Métrica com fonte
O painel SHALL exibir somente métricas calculadas a partir de dados registrados ou identificadas como estimativa.

### Requirement: Configuração persistida
A configuração do painel SHALL ser gravada por usuário sem apagar outras preferências.

### Requirement: Filtros com efeito declarado
O período SHALL valer para utilização e segurança, e a escolha de veículos SHALL valer para todas as métricas e para a exportação. Sem período, cada métrica usa a própria janela. Motoristas e rotas SHALL ser aceitos por compatibilidade e devolvidos em `ignoredFilters`.

#### Scenario: Filtro ignorado
- **WHEN** a consulta traz veículos e motoristas
- **THEN** as métricas consideram somente os veículos e a resposta traz `ignoredFilters: ["drivers"]`

### Requirement: Verificação por limites
`POST /api/analytics/metrics` SHALL comparar `maxSpeed` com as posições recebidas nos últimos 5 minutos e `minFuelLevel` com o último nível de combustível, somente nos veículos do usuário e sem gravar alerta. O sistema SHALL NOT aplicar limite que o chamador não informou.

#### Scenario: Resultado sem leitura
- **WHEN** nenhum veículo tem leitura para o limite informado
- **THEN** a lista vem vazia e `evaluated` informa zero veículos com dado

#### Scenario: Limite sem regra
- **WHEN** o limite não é `maxSpeed` nem `minFuelLevel`, ou vem zerado
- **THEN** o nome aparece em `notEvaluated`

#### Scenario: Falha na consulta
- **WHEN** o banco falha
- **THEN** a resposta é 500, e não uma lista vazia

### Requirement: Alertas do painel
O painel SHALL mostrar os alertas não lidos gravados pelo rastreador e permitir marcá-los como lidos.
