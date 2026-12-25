# Proposal: Pipeline de telemetria

## Change ID
`telemetry-pipeline`

## Status
Aprovado para implementação. Aprovação: pedido direto do responsável pelo produto em 2026-12-24 (planejar em specs e implementar até o deploy em Docker local).

## Problem
O produto é de rastreamento, mas nenhuma posição chega ao banco. O upsert usa colunas inexistentes, os decoders não seguem os protocolos e o servidor confirma ao dispositivo dados que não gravou.

## Goals
- Decodificar quadros reais de Teltonika (Codec 8, 8 Extended e 16), Queclink e Concox, validados por vetores com CRC.
- Persistir posição, histórico, viagens, eventos e alertas em uma transação.
- Confirmar ao dispositivo somente o que foi gravado.
- Publicar cada mudança para o tempo real.

## Non-Goals
- UDP e homologação com hardware.
- Novas dependências no tracker.

## Success Criteria
- Um quadro enviado por TCP resulta em posição, evento e viagem consultáveis.
- O reenvio do mesmo quadro não duplica dados.
- Uma falha do banco não gera ACK.

## Open Questions
- O corte de motor acima de uma velocidade segura deve ser proibido ou apenas alertado? Nesta entrega o despacho é recusado acima de `COMMANDS_BLOCK_MAX_SPEED_KMH` (padrão 20).
