# Spec Delta: tracking

### Requirement: Entrega isolada por usuário
O gateway SHALL entregar uma mudança somente às conexões do proprietário inscritas na tabela.

#### Scenario: Outro usuário conectado
- **WHEN** um veículo do usuário A muda de posição
- **THEN** o usuário B não recebe mensagem

#### Scenario: Mudança sem proprietário
- **WHEN** chega uma mudança sem `userId`
- **THEN** o gateway a descarta
