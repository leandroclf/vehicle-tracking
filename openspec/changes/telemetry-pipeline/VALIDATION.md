# Validação: Pipeline de telemetria

Data: 2026-12-24

| Verificação | Resultado |
|---|---|
| Protocolos com vetores de quadro e fragmentação TCP (`node --test`) | aprovado |
| `TrackerApp` em loopback: login, ACK, limite de conexões e encerramento | aprovado |
| Integração com PostgreSQL 16: viagem, reenvio, alerta por transição, geocerca, preferência, posição sem fix, rollback, offline e comandos | aprovado |
| Recusa de bloqueio: registro sem GPS, velocidade inválida, data futura, ignição desligada com posição antiga, velocidade alterada antes da entrega e velocidade zerada pela varredura | aprovado |
| Distância com passos menores que 10 m e hora do alerta de registro atrasado | aprovado |

A primeira execução usou um adaptador sobre `psql`; a suíte foi repetida com o pacote `pg` real.

## Pendente

- A imagem do tracker instala dependências sem lockfile. Gerar o arquivo exige acesso ao registro de pacotes.
- Os textos de recusa variam por firmware. Confirme com o modelo físico antes de habilitar comandos.

## Revisão independente

Três rodadas de pré-revisão local por subagentes de leitura, sobre os SHAs `0108dad`, `ef196ee` e `3eba823`, e uma quarta sobre `96e79a1`. Os achados corrigidos têm teste quando a bancada permite executá-lo.

## Execução com dependências reais (2026-12-24)

| Verificação | Resultado |
|---|---|
| `next build` na imagem, `tsc --noEmit` e `eslint . --max-warnings=0` | sem erro |
| Jest unitário | 18 suítes, 55 testes aprovados |
| Integração com PostgreSQL 16 (`jest.integration.config.js`) | 2 suítes, 33 testes aprovados |
| Gateway e tracker (`node --test`), com `pg` e `ws` reais | 7 e 34 testes aprovados |

## Não executado

- Rastreador físico.
- Entrega de comando a partir da tela: a fila fica desligada por padrão na stack local.
