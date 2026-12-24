# Proposal: Gateway de tempo real

## Change ID
`realtime-gateway`

## Status
Aprovado para implementação. Aprovação: pedido direto do responsável pelo produto em 2026-12-24 (planejar em specs e implementar até o deploy em Docker local).

## Problem
O servidor WebSocket publicado repete mensagens sem autenticar ninguém. O cliente do navegador simula a conexão. Mudanças sem proprietário seriam enviadas a todos os usuários.

## Goals
- Gateway autenticado que entrega a cada usuário somente os próprios eventos.
- Cliente do navegador com conexão real, reconexão e reinscrição.

## Non-Goals
- Garantia de entrega: o cliente relê o estado pela API ao reconectar.

## Success Criteria
- Uma posição gravada pelo tracker chega ao navegador do proprietário e a nenhum outro usuário.
