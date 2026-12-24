/**
 * Despachante de comandos remotos.
 *
 * A tabela commands é a fila: a API grava status 'sent_to_device' e este serviço
 * entrega pela conexão TCP ativa. parameters.dispatched_at registra a entrega antes
 * da escrita no socket, para que um reinício nunca repita um comando de bloqueio.
 * Ativado por COMMANDS_DISPATCH_ENABLED=true.
 */
const { encodeTeltonikaCommand } = require('../../teltonika-decoder');
const { encodeConcoxCommand } = require('../../concox-decoder');

const QUECLINK_BLOCK = 'AT+GTOUT=gv300,1,,,0,0,0,,,,,,0,,,,,FFFF$';
const QUECLINK_UNBLOCK = 'AT+GTOUT=gv300,0,,,0,0,0,,,,,,0,,,,,FFFF$';

// Textos por protocolo; <PROTOCOLO>_CMD_<TIPO> no ambiente ajusta modelos divergentes.
const COMMANDS = {
  queclink: {
    block_vehicle: QUECLINK_BLOCK,
    unblock_vehicle: QUECLINK_UNBLOCK,
    block_engine: QUECLINK_BLOCK,
    unblock_engine: QUECLINK_UNBLOCK,
    emergency_stop: QUECLINK_BLOCK,
    request_location: 'AT+GTRTO=gv300,1,,,,,,FFFF$',
  },
  teltonika: {
    block_vehicle: 'setdigout 1',
    unblock_vehicle: 'setdigout 0',
    block_engine: 'setdigout 1',
    unblock_engine: 'setdigout 0',
    emergency_stop: 'setdigout 1',
    request_location: 'getgps',
  },
  concox: {
    block_vehicle: 'RELAY,1#',
    unblock_vehicle: 'RELAY,0#',
    block_engine: 'RELAY,1#',
    unblock_engine: 'RELAY,0#',
    emergency_stop: 'RELAY,1#',
    request_location: 'WHERE#',
  },
};
const ENGINE_CUT = new Set(['block_vehicle', 'block_engine', 'emergency_stop']);
const ENCODERS = {
  queclink: (text) => Buffer.from(text, 'ascii'),
  teltonika: (text) => encodeTeltonikaCommand(text),
  concox: (text, id) => encodeConcoxCommand(text, id & 0xffff, id),
};
// O texto varia por firmware: qualquer indício de recusa impede marcar o comando como executado.
const DEVICE_ERROR = /error|fail|invalid|unknown|denied|refused|unsupported|illegal|wrong|\bnot\b|cannot/i;

class CommandDispatcher {
  constructor({ db, findConnection, logger }, options = {}) {
    this.db = db;
    this.findConnection = findConnection;
    this.logger = logger;
    this.pollIntervalMs = options.pollIntervalMs || 5000;
    this.timeoutMs = options.timeoutMs || 60000;
    this.blockMaxSpeedKmh = options.blockMaxSpeedKmh ?? 20;
    this.maxPositionAgeMs = options.maxPositionAgeMs || 2 * 60 * 1000;
    this.allowRaw = options.allowRaw === true;
    this.env = options.env || {};
    this.timer = null;
    this.running = false;
  }

  start() {
    if (this.timer) return;
    this.logger.info(`Despachante de comandos ativo (intervalo ${this.pollIntervalMs} ms)`);
    this.timer = setInterval(() => {
      this.tick().catch((error) => this.logger.error(`Falha no despachante de comandos: ${error.message}`));
    }, this.pollIntervalMs);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
  }

  commandText(protocol, type, parameters) {
    const raw = parameters?.metadata?.raw_command;
    if (typeof raw === 'string' && raw.length > 0) return this.allowRaw ? raw : null;
    return this.env[`${protocol.toUpperCase()}_CMD_${type.toUpperCase()}`] || COMMANDS[protocol]?.[type] || null;
  }

  needsKnownSpeed({ type, parameters }) {
    return ENGINE_CUT.has(type) || Boolean(parameters?.metadata?.raw_command);
  }

  /** Cortar o motor em movimento causa acidente: na dúvida sobre a velocidade, recusa. */
  refusal({ type, parameters, speed, speed_age_ms: age }) {
    if (!this.needsKnownSpeed({ type, parameters })) return null;
    if (age === null || speed === null || !Number.isFinite(Number(speed))) return 'Bloqueio recusado: velocidade atual desconhecida';
    if (Number(speed) > this.blockMaxSpeedKmh) {
      return `Bloqueio recusado: veículo a ${Math.round(speed)} km/h (máximo ${this.blockMaxSpeedKmh} km/h)`;
    }
    if (Number(age) > this.maxPositionAgeMs) {
      return 'Bloqueio recusado: última posição desatualizada';
    }
    return null;
  }

  async finish(id, status, { message = null, response = null }) {
    await this.db.query(
      `UPDATE commands SET status = $2::text, error_message = $3, response = $4, updated_at = NOW(),
              executed_at = CASE WHEN $2::text = 'executed' THEN NOW() ELSE executed_at END
       WHERE id = $1 AND status = 'sent_to_device'`,
      [id, status, message, response === null ? null : JSON.stringify(response)]
    );
    this.logger.info(`Comando ${id}: ${status}${message ? ` (${message})` : ''}`);
  }

  /** Associa a resposta do dispositivo ao comando efetivamente entregue. */
  async handleDeviceResponse(imei, { content, report }) {
    const { rows: [command] } = await this.db.query(
      `SELECT c.id, c.parameters->>'expected_report' AS expected_report
       FROM commands c JOIN vehicles v ON v.id = c.vehicle_id
       WHERE v.device_imei = $1 AND c.status = 'sent_to_device' AND c.parameters ? 'dispatched_at'
       ORDER BY c.id LIMIT 1`,
      [imei]
    );
    if (!command || (command.expected_report && command.expected_report !== report)) return;
    const response = { acknowledged: true, content: String(content || '').slice(0, 1000) };
    if (DEVICE_ERROR.test(response.content)) {
      await this.finish(command.id, 'failed', { message: 'Comando recusado pelo dispositivo', response });
    } else {
      await this.finish(command.id, 'executed', { response });
    }
  }

  async tick() {
    if (this.running) return;
    this.running = true;
    try {
      await this.db.query(
        `UPDATE commands SET status = 'failed', updated_at = NOW(),
                error_message = CASE WHEN parameters ? 'dispatched_at'
                  THEN 'Dispositivo não confirmou o comando no prazo' ELSE 'Dispositivo sem conexão no prazo' END
         WHERE status = 'sent_to_device' AND sent_at < (NOW() AT TIME ZONE 'UTC') - $1 * interval '1 millisecond'`,
        [this.timeoutMs]
      );
      // DISTINCT ON garante um comando em voo por veículo, em ordem de criação.
      const { rows } = await this.db.query(
        `SELECT * FROM (
           SELECT DISTINCT ON (c.vehicle_id) c.id, c.type, c.parameters, v.device_imei, s.speed,
                  EXTRACT(EPOCH FROM (NOW() AT TIME ZONE 'UTC') - (s.attributes->>'speed_known_at')::timestamptz AT TIME ZONE 'UTC')::float8 * 1000 AS speed_age_ms
           FROM commands c JOIN vehicles v ON v.id = c.vehicle_id
           LEFT JOIN vehicle_status s ON s.vehicle_id = c.vehicle_id
           WHERE c.status = 'sent_to_device' ORDER BY c.vehicle_id, c.id
         ) next WHERE NOT COALESCE(parameters ? 'dispatched_at', false) ORDER BY id LIMIT 50`
      );
      for (const command of rows) {
        // A reserva é atômica: após uma falha, o comando é reavaliado na próxima leitura da fila.
        await this.dispatch(command).catch((error) =>
          this.logger.error(`Falha ao entregar o comando ${command.id}: ${error.message}`));
      }
    } finally {
      this.running = false;
    }
  }

  async dispatch(command) {
    if (!command.device_imei) {
      return this.finish(command.id, 'failed', { message: 'Veículo sem IMEI de dispositivo cadastrado' });
    }
    const connection = this.findConnection(command.device_imei);
    if (!connection) return undefined; // aguarda conexão até o prazo

    const text = this.commandText(connection.protocol, command.type, command.parameters);
    if (!text) {
      return this.finish(command.id, 'failed', {
        message: `Comando ${command.type} não suportado pelo protocolo ${connection.protocol}`,
      });
    }
    const refusal = this.refusal(command);
    if (refusal) return this.finish(command.id, 'failed', { message: refusal });

    const expected = /^AT\+(GT[A-Z]{3})/.exec(text)?.[1] ?? null;
    const { rows } = await this.db.query(
      // A velocidade é conferida de novo na reserva: pode ter mudado desde a leitura da fila.
      // FOR SHARE espera uma telemetria em gravação e avalia o valor confirmado.
      `UPDATE commands c SET updated_at = NOW(), parameters = COALESCE(c.parameters, '{}'::jsonb) || $2::jsonb
       WHERE c.id = $1 AND c.status = 'sent_to_device' AND NOT COALESCE(c.parameters ? 'dispatched_at', false)
         AND (NOT $3::boolean OR EXISTS (
           SELECT 1 FROM vehicle_status s WHERE s.vehicle_id = c.vehicle_id AND s.speed <= $4::real
             AND (s.attributes->>'speed_known_at')::timestamptz >= NOW() - $5::float8 * interval '1 millisecond'
           FOR SHARE))
       RETURNING c.id`,
      [
        command.id, JSON.stringify({ dispatched_at: new Date().toISOString(), expected_report: expected }),
        this.needsKnownSpeed(command), this.blockMaxSpeedKmh, this.maxPositionAgeMs,
      ]
    );
    if (rows.length === 0) return undefined; // já entregue, ou reavaliado na próxima leitura da fila
    if (!connection.send(ENCODERS[connection.protocol](text, command.id))) {
      return this.finish(command.id, 'failed', { message: 'Conexão encerrada antes do envio' });
    }
    this.logger.info(`Comando ${command.id} (${command.type}) entregue ao dispositivo`);
    return undefined;
  }
}

module.exports = { CommandDispatcher };
