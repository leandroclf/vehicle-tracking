# Spec Delta: commands

### Requirement: Bloqueio somente com velocidade conhecida
O despachante SHALL recusar o corte do motor quando a velocidade é inválida, está acima do limite ou não vem de uma posição recente com GPS válido, inclusive com a ignição desligada.

#### Scenario: Registro posterior sem GPS
- **WHEN** a última posição válida indica 0 km/h e o registro seguinte chega sem GPS
- **THEN** o bloqueio é recusado, porque a velocidade atual é desconhecida

### Requirement: Entrega única
O sistema SHALL entregar cada comando no máximo uma vez, inclusive com confirmações simultâneas.
