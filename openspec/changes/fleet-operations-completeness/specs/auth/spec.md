# Spec Delta: auth

### Requirement: Redefinição por link de uso único
O sistema SHALL aceitar o token uma única vez, dentro da validade, e SHALL invalidar sessões anteriores.

### Requirement: Limite de tentativas
O sistema SHALL responder 429 com `Retry-After` após 10 tentativas sem sucesso em 15 minutos para a mesma conta, inclusive quando são simultâneas. Um login ou uma redefinição de senha SHALL zerar a contagem.

### Requirement: Token vinculado à senha
A API e o gateway SHALL recusar token emitido para uma senha anterior, mesmo quando a troca ocorre no mesmo segundo da emissão.

### Requirement: Dados locais por sessão
Sair ou redefinir a senha SHALL apagar os dados offline guardados no navegador.
