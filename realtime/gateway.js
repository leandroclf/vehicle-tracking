/* eslint-disable @typescript-eslint/no-require-imports */
const { randomUUID } = require('node:crypto');

const TABLES = new Set(['vehicle_status', 'trips', 'alerts', 'notifications']);
const OPEN = 1;
// Códigos de fechamento da faixa reservada a aplicações.
const CLOSE = { unauthorized: 4401, limit: 4429, restart: 1012 };

/**
 * Entrega mudanças do banco aos navegadores. A autenticação ocorre na primeira mensagem,
 * para que o token não apareça em URL, histórico ou log de acesso.
 */
class RealtimeGateway {
  constructor({ authenticate, logger }, options = {}) {
    this.authenticate = authenticate;
    this.logger = logger;
    this.authTimeoutMs = options.authTimeoutMs || 5000;
    this.maxConnectionsPerUser = options.maxConnectionsPerUser || 20;
    this.maxBufferedBytes = options.maxBufferedBytes || 1024 * 1024;
    this.now = options.now || Date.now;
    this.users = new Map(); // userId -> Set<client>
    this.clients = new Set();
  }

  accept(socket) {
    const client = { id: randomUUID(), socket, userId: null, token: null, tables: new Set(), alive: true };
    this.clients.add(client);
    client.authTimer = setTimeout(() => socket.close(CLOSE.unauthorized, 'autenticação não recebida'), this.authTimeoutMs);
    let queue = Promise.resolve();
    socket.on('message', (raw) => {
      queue = queue.then(() => this.receive(client, raw)).catch((error) => {
        this.logger.error(`Falha ao tratar mensagem: ${error.message}`);
        socket.close(1011, 'erro interno');
      });
    });
    socket.on('pong', () => { client.alive = true; });
    socket.on('error', () => socket.terminate());
    socket.on('close', () => this.remove(client));
    return client;
  }

  remove(client) {
    clearTimeout(client.authTimer);
    this.clients.delete(client);
    const connections = this.users.get(client.userId);
    if (!connections) return;
    connections.delete(client);
    if (connections.size === 0) this.users.delete(client.userId);
  }

  async receive(client, raw) {
    let message;
    try {
      message = JSON.parse(raw.toString());
    } catch {
      message = null;
    }
    if (!client.userId) return this.login(client, message);

    if (message?.type === 'ping') return this.send(client, { type: 'pong' });
    if (message?.type === 'subscribe' || message?.type === 'unsubscribe') {
      if (!TABLES.has(message.table)) return this.send(client, { type: 'error', message: 'Tabela não disponível' });
      if (message.type === 'unsubscribe') return client.tables.delete(message.table);
      client.tables.add(message.table);
      return this.send(client, { type: 'subscription_success', table: message.table });
    }
    return this.send(client, { type: 'error', message: 'Mensagem inválida' });
  }

  async login(client, message) {
    const token = message?.type === 'auth' && typeof message.token === 'string' ? message.token : null;
    const session = token ? await this.authenticate(token) : null;
    if (!this.clients.has(client)) return undefined; // desconectou durante a verificação
    if (!session) return client.socket.close(CLOSE.unauthorized, 'não autorizado');

    const connections = this.users.get(session.userId) || new Set();
    if (connections.size >= this.maxConnectionsPerUser) {
      return client.socket.close(CLOSE.limit, 'limite de conexões');
    }
    clearTimeout(client.authTimer);
    Object.assign(client, { userId: session.userId, token, expiresAt: session.expiresAt });
    this.users.set(session.userId, connections.add(client));
    return this.send(client, { type: 'connected' });
  }

  send(client, message) {
    const { socket } = client;
    if (socket.readyState !== OPEN) return;
    // Um navegador lento não pode acumular memória; ao reconectar, ele relê o estado pela API.
    if (socket.bufferedAmount > this.maxBufferedBytes) {
      socket.terminate();
      return;
    }
    socket.send(typeof message === 'string' ? message : JSON.stringify(message));
  }

  /** Recebe o payload publicado na transação de origem. Sem proprietário, a mudança é descartada. */
  dispatch(payload) {
    let change;
    try {
      change = JSON.parse(payload);
    } catch {
      this.logger.warn('Mudança descartada: payload inválido');
      return;
    }
    const { table, operation, userId, data, timestamp } = change || {};
    if (!userId || !TABLES.has(table)) {
      this.logger.warn('Mudança descartada: sem proprietário ou tabela desconhecida');
      return;
    }
    const message = JSON.stringify({ type: 'db_change', table, operation, data, timestamp });
    for (const client of this.users.get(userId) || []) {
      if (client.tables.has(table)) this.send(client, message);
    }
  }

  /** Encerra conexões mortas e sessões expiradas ou revogadas. */
  async heartbeat() {
    await Promise.all([...this.clients].map(async (client) => {
      if (!client.alive) return client.socket.terminate();
      if (client.userId) {
        const expired = client.expiresAt <= this.now();
        if (expired || !(await this.authenticate(client.token))) {
          return client.socket.close(CLOSE.unauthorized, 'sessão encerrada');
        }
      }
      client.alive = false;
      return client.socket.ping();
    }));
  }

  /** Após perder a origem dos eventos, força a reconexão para que os navegadores releiam o estado. */
  closeAll() {
    for (const client of this.clients) client.socket.close(CLOSE.restart, 'reinício');
  }
}

module.exports = { RealtimeGateway, CLOSE };
