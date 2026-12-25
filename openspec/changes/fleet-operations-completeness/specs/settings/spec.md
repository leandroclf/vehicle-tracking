# Spec Delta: settings

### Requirement: Preferências preservadas
O sistema SHALL devolver as preferências gravadas, completando com o padrão apenas as chaves ausentes, e SHALL preservar todas as mudanças feitas em sequência.

#### Scenario: Falha em uma gravação
- **WHEN** uma mudança falha e outra foi feita logo em seguida
- **THEN** somente a primeira é desfeita na tela e a segunda é gravada

### Requirement: Menu recolhido
A opção de menu lateral recolhido SHALL ter efeito assim que for gravada, sem recarregar a página. Se a gravação falhar, o menu não muda.

Decisão provisória de 2026-12-25: a opção SHALL valer para a tela larga (768 px ou mais) do navegador em que foi escolhida. O menu em tela pequena SHALL ter estado próprio, que começa recolhido e não é guardado.

#### Scenario: Escolha feita em tela pequena
- **WHEN** a opção é gravada em tela pequena e o navegador volta à tela larga
- **THEN** o menu segue a escolha, e em tela pequena ele não havia mudado

#### Scenario: Botão do menu em tela pequena
- **WHEN** o menu é aberto ou fechado em tela pequena
- **THEN** a preferência da tela larga e a opção em Configurações não mudam

#### Scenario: Carga em tela pequena
- **WHEN** a página abre em tela pequena com a tela larga guardada como expandida
- **THEN** o menu começa recolhido
