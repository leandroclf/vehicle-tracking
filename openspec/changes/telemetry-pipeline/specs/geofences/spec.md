# Spec Delta: geofences

### Requirement: Entrada e saída
O tracker SHALL registrar evento e alerta quando o veículo entra ou sai de uma geocerca ativa do proprietário.

#### Scenario: Primeira posição
- **WHEN** o veículo reporta pela primeira vez dentro de uma geocerca
- **THEN** o estado é registrado sem alerta, porque não houve transição observada
