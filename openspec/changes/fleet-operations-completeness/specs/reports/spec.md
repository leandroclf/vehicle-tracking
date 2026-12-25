# Spec Delta: reports

### Requirement: Formato entregue
O download SHALL exigir o dono do relatório e SHALL devolver PDF, XLSX ou CSV conforme o formato pedido. Outro formato SHALL receber 400.

### Requirement: Período inteiro
O relatório SHALL incluir todo o último dia informado, em UTC.

### Requirement: Relatório customizado
O sistema SHALL aplicar os campos e filtros escolhidos, SHALL recusar com 400 campo ou operador não suportado e SHALL responder 413 acima de 10.000 registros.

### Requirement: Tipos com dado de origem
O sistema SHALL oferecer apenas tipos de relatório cujos dados são gravados pelo rastreador.
