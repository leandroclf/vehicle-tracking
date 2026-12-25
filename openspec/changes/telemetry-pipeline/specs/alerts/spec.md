# Spec Delta: alerts

### Requirement: Alerta por transição
O sistema SHALL criar um alerta quando a condição começa e SHALL NOT repeti-lo enquanto ela persistir.

#### Scenario: Excesso de velocidade contínuo
- **WHEN** três posições seguidas superam o limite
- **THEN** existe um único alerta de velocidade

### Requirement: Bateria
O alerta de bateria SHALL usar percentual informado pelo dispositivo, nunca tensão.

### Requirement: Preferência de notificação
A notificação SHALL respeitar os tipos escolhidos pelo usuário. O alerta é registrado em qualquer caso.
