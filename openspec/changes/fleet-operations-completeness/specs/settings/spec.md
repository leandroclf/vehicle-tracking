# Spec Delta: settings

### Requirement: Preferências preservadas
O sistema SHALL devolver as preferências gravadas, completando com o padrão apenas as chaves ausentes, e SHALL preservar todas as mudanças feitas em sequência.

#### Scenario: Falha em uma gravação
- **WHEN** uma mudança falha e outra foi feita logo em seguida
- **THEN** somente a primeira é desfeita na tela e a segunda é gravada

### Requirement: Menu recolhido
A opção de menu lateral recolhido SHALL ter efeito assim que for gravada, sem recarregar a página. Se a gravação falhar, o menu não muda.
