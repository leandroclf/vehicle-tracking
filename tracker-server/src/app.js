const net = require('node:net');
const http = require('node:http');
const { FrameBuffer, FrameError } = require('./protocols/framing');
const teltonika = require('../teltonika-decoder');
const queclink = require('../queclink-decoder');
const concox = require('../concox-decoder');

const PROTOCOLS = {
  teltonika: {
    decode: teltonika.decodeTeltonikaCodec8,
    accept: (message) => (message.type === 'imei' ? Buffer.from([1]) : teltonika.createTeltonikaResponse(message.recordCount)),
    reject: Buffer.from([0]),
    retry: teltonika.createTeltonikaResponse(0),
  },
  queclink: { decode: queclink.decodeQueclinkData, accept: queclink.createQueclinkResponse },
  concox: { decode: concox.decodeConcoxData, accept: concox.createConcoxResponse },
};
const MAX_INVALID_FRAMES = 5;

const maskImei = (imei) => (imei ? `***${imei.slice(-4)}` : 'não identificado');

/** Servidores TCP dos rastreadores. As dependências são injetadas para teste sem rede externa. */
class TrackerApp {
  constructor({ telemetry, logger, onCommandResponse = async () => {}, healthCheck = async () => {} }, options = {}) {
    this.telemetry = telemetry;
    this.logger = logger;
    this.onCommandResponse = onCommandResponse;
    this.healthCheck = healthCheck;
    this.loginTimeoutMs = options.loginTimeoutMs || 30 * 1000;
    this.idleTimeoutMs = options.idleTimeoutMs || 15 * 60 * 1000;
    this.maxConnections = options.maxConnections || 5000;
    this.sockets = new Set();
    this.devices = new Map(); // imei -> conexão mais recente
    this.servers = [];
  }

  findConnection(imei) {
    return this.devices.get(imei) || null;
  }

  async listen(protocol, port, host) {
    const server = net.createServer((socket) => this.accept(socket, protocol));
    server.maxConnections = this.maxConnections;
    await this.bind(server, port, host);
    this.logger.info(`Protocolo ${protocol} na porta ${server.address().port}`);
    return server.address().port;
  }

  async listenHealth(port, host) {
    const server = http.createServer((request, response) => {
      if (request.url !== '/health') return response.writeHead(404).end();
      return this.healthCheck().then(
        () => response.writeHead(200, { 'content-type': 'application/json' })
          .end(JSON.stringify({ status: 'ok', devices: this.devices.size })),
        () => response.writeHead(503, { 'content-type': 'application/json' }).end('{"status":"unavailable"}')
      );
    });
    await this.bind(server, port, host);
    return server.address().port;
  }

  bind(server, port, host) {
    this.servers.push(server);
    return new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, host, resolve);
    });
  }

  accept(socket, protocol) {
    const connection = {
      protocol,
      imei: null,
      invalidFrames: 0,
      frames: new FrameBuffer(protocol),
      send: (data) => {
        if (socket.destroyed || !socket.writable) return false;
        socket.write(data);
        return true;
      },
      close: () => socket.destroy(),
      reject: () => {
        connection.closed = true;
        if (PROTOCOLS[protocol].reject) socket.end(PROTOCOLS[protocol].reject, () => socket.destroy());
        else socket.destroy();
      },
    };
    this.sockets.add(socket);
    // O prazo de login é absoluto: enviar bytes soltos não o prorroga.
    const loginTimer = setTimeout(() => {
      if (!connection.imei) socket.destroy();
    }, this.loginTimeoutMs);
    socket.setTimeout(this.idleTimeoutMs, () => socket.destroy());
    socket.setKeepAlive(true, 60 * 1000);

    let queue = Promise.resolve();
    socket.on('data', (chunk) => {
      // A pausa preserva a ordem e limita a memória enquanto o lote é gravado.
      socket.pause();
      queue = queue
        .then(() => this.receive(connection, chunk))
        .catch((error) => {
          const expected = error instanceof FrameError;
          this.logger[expected ? 'warn' : 'error'](`${protocol} (${maskImei(connection.imei)}): ${error.message}`);
          socket.destroy();
        })
        .finally(() => socket.resume());
    });
    socket.on('error', (error) => this.logger.warn(`${protocol} (${maskImei(connection.imei)}): ${error.message}`));
    socket.on('close', () => {
      clearTimeout(loginTimer);
      this.sockets.delete(socket);
      connection.closed = true;
      if (this.devices.get(connection.imei) === connection) this.devices.delete(connection.imei);
    });
  }

  async receive(connection, chunk) {
    for (const frame of connection.frames.push(chunk)) {
      if (connection.closed) return;
      await this.handle(connection, frame);
    }
  }

  async handle(connection, frame) {
    const protocol = PROTOCOLS[connection.protocol];
    const message = protocol.decode(frame);
    if (!message) {
      connection.invalidFrames += 1;
      this.logger.warn(`${connection.protocol} (${maskImei(connection.imei)}): quadro inválido descartado`);
      if (connection.invalidFrames >= MAX_INVALID_FRAMES) connection.close();
      else if (connection.imei && protocol.retry) connection.send(protocol.retry);
      return;
    }

    if (message.imei && message.imei !== connection.imei && !(await this.login(connection, message.imei))) return;
    if (!connection.imei) {
      this.logger.warn(`${connection.protocol}: dados antes da identificação`);
      connection.close();
      return;
    }

    let result = {};
    if (message.type === 'avl_data') result = await this.telemetry.ingest(connection.imei, message.records);
    else if (message.type === 'status') result = await this.telemetry.ingestStatus(connection.imei, message.status);
    else if (message.type === 'command_response') {
      await this.onCommandResponse(connection.imei, message);
      if (connection.protocol !== 'queclink') return;
    }
    if (result.unknownDevice) connection.reject();
    else connection.send(protocol.accept(message));
  }

  async login(connection, imei) {
    if (connection.imei || !(await this.telemetry.isRegistered(imei))) {
      this.logger.warn(`${connection.protocol}: IMEI ${maskImei(imei)} recusado`);
      connection.reject();
      return false;
    }
    if (connection.closed) return false;
    const previous = this.devices.get(imei);
    connection.imei = imei;
    this.devices.set(imei, connection);
    if (previous) previous.close();
    this.logger.info(`${connection.protocol}: dispositivo ${maskImei(imei)} conectado`);
    return true;
  }

  async close() {
    for (const socket of this.sockets) socket.destroy();
    await Promise.all(this.servers.map((server) => new Promise((resolve) => server.close(resolve))));
  }
}

module.exports = { TrackerApp, maskImei };
