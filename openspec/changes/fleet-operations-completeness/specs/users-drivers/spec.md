# Spec Delta: users-drivers

### Requirement: Cadastro de motoristas
O sistema SHALL persistir motoristas por usuário e SHALL rejeitar CNH repetida do mesmo usuário com 409.

### Requirement: Vínculo com veículos
O sistema SHALL vincular somente motoristas e veículos do mesmo usuário.

#### Scenario: Veículo de outro usuário
- **WHEN** a lista contém um veículo de terceiro
- **THEN** a resposta é 404 e nenhum vínculo é alterado
