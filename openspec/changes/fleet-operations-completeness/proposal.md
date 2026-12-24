# Proposal: Completude das operações de frota

## Change ID
`fleet-operations-completeness`

## Status
Aprovado para implementação. Aprovação: pedido direto do responsável pelo produto em 2026-12-24 (planejar em specs e implementar até o deploy em Docker local).

## Problem
Telas publicadas chamam rotas que respondem 501, falham sempre ou fingem sucesso. O usuário acredita que exportou dados, enviou um comando ou recebeu um e-mail.

## Goals
- Cadastro de motoristas e vínculo com veículos.
- Consulta de viagens e eventos por veículo.
- Verificação de geocerca, exportação e comandos com efeito real.
- Redefinição de senha por link de uso único emitido pelo administrador.
- Limite de tentativas de login.

## Non-Goals
- Provedor de e-mail, SMS ou login social.

## Success Criteria
- Nenhuma rota listada responde sucesso sem efeito persistido.
- Dados de um usuário não são acessíveis a outro.
