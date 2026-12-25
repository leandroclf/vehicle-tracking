# Spec Delta: monitoring

### Requirement: Stack local reproduzível
O sistema SHALL iniciar todos os serviços por um único comando, com migrações aplicadas antes de qualquer consumidor do banco.

#### Scenario: Banco vazio
- **WHEN** a stack sobe pela primeira vez
- **THEN** o serviço de migração termina com sucesso antes de aplicação, gateway e tracker iniciarem

#### Scenario: Reexecução
- **WHEN** a stack sobe sobre um volume já migrado
- **THEN** nenhuma migração falha e nenhum dado é alterado

### Requirement: Isolamento no host
O sistema SHALL publicar portas somente em 127.0.0.1 e SHALL NOT remover recursos de outros projetos.
