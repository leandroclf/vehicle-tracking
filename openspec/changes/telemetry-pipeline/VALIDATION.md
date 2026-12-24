# Validação: Pipeline de telemetria

Data: 2026-12-24

| Verificação | Resultado |
|---|---|
| Protocolos com vetores de quadro e fragmentação TCP (`node --test`) | aprovado |
| `TrackerApp` em loopback: login, ACK, limite de conexões e encerramento | aprovado |
| Integração com PostgreSQL 16: viagem, reenvio, alerta por transição, geocerca, preferência, posição sem fix, rollback, offline e comandos | aprovado |
| Recusa de bloqueio: registro sem GPS, velocidade inválida, data futura e ignição desligada com posição antiga | aprovado |
| Distância com passos menores que 10 m e hora do alerta de registro atrasado | aprovado |

Na integração, o módulo `pg` foi substituído por um adaptador sobre `psql`, porque o pacote não podia ser instalado. O SQL executado é o do serviço.

## Pendente

- A imagem do tracker instala dependências sem lockfile. Gerar o arquivo exige acesso ao registro de pacotes.
- Os textos de recusa variam por firmware. Confirme com o modelo físico antes de habilitar comandos.

## Revisão independente

Pré-revisão local por subagentes de leitura sobre o SHA `0108dad95a521456e1e7c8f828c414c9c3acf24f`. Os achados corrigidos têm teste quando a bancada permite executá-lo.

## Não executado

- `pnpm install`, `typecheck`, `lint`, `jest` e `next build`: o acesso a `registry.npmjs.org` foi negado nesta sessão e o host não tem `node_modules`.
- Navegador real e rastreador físico.
