/* eslint-disable @typescript-eslint/no-require-imports */
// Execução: node --test realtime/__tests__/gateway.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { RealtimeGateway, CLOSE } = require('../gateway');

const logger = { info() {}, warn() {}, error() {} };

class FakeSocket extends EventEmitter {
  constructor() {
    super();
    Object.assign(this, { readyState: 1, bufferedAmount: 0, sent: [], pings: 0, closed: null });
  }
  send(data) { this.sent.push(JSON.parse(data)); }
  ping() { this.pings += 1; }
  close(code) { this.closed ??= code; this.readyState = 3; this.emit('close'); }
  terminate() { this.close(1006); }
}

function setup(options) {
  const sessions = { ana: 'user-a', bia: 'user-b' };
  const gateway = new RealtimeGateway({
    logger,
    authenticate: async (token) => (sessions[token] ? { userId: sessions[token], expiresAt: 10_000 } : null),
  }, { now: () => 5_000, ...options });
  const say = async (socket, message) => {
    socket.emit('message', typeof message === 'string' ? message : JSON.stringify(message));
    await new Promise((resolve) => setImmediate(resolve));
  };
  const connect = async (token, table) => {
    const socket = new FakeSocket();
    gateway.accept(socket);
    if (token) await say(socket, { type: 'auth', token });
    if (table) await say(socket, { type: 'subscribe', table });
    return socket;
  };
  const change = (fields) => gateway.dispatch(JSON.stringify({
    table: 'vehicle_status', operation: 'UPDATE', userId: 'user-a', data: { vehicle_id: 1 }, ...fields,
  }));
  const changes = (socket) => socket.sent.filter((message) => message.type === 'db_change');
  return { gateway, sessions, say, connect, change, changes };
}

test('entrega somente ao proprietário inscrito', async () => {
  const { connect, change, changes } = setup();
  const owner = await connect('ana', 'vehicle_status');
  const otherTable = await connect('ana', 'alerts');
  const stranger = await connect('bia', 'vehicle_status');
  change({});
  assert.deepEqual([owner, otherTable, stranger].map((socket) => changes(socket).length), [1, 0, 0]);
  assert.equal('userId' in changes(owner)[0], false);
});

test('descarta mudança sem proprietário, de tabela desconhecida ou malformada', async () => {
  const { gateway, connect, change, changes } = setup();
  const socket = await connect('ana', 'vehicle_status');
  change({ userId: undefined });
  change({ table: 'users' });
  gateway.dispatch('{');
  gateway.dispatch('null');
  assert.equal(changes(socket).length, 0);
});

test('recusa token inválido, inscrição antes do login e silêncio', async (t) => {
  const { say, connect } = setup({ authTimeoutMs: 10 });
  assert.equal((await connect('falso')).closed, CLOSE.unauthorized);
  const eager = await connect(null);
  await say(eager, { type: 'subscribe', table: 'alerts' });
  assert.equal(eager.closed, CLOSE.unauthorized);
  const silent = await connect(null);
  await new Promise((resolve) => setTimeout(resolve, 30));
  assert.equal(silent.closed, CLOSE.unauthorized);
});

test('recusa inscrição em tabela não publicada e mantém a conexão', async () => {
  const { say, connect } = setup();
  const socket = await connect('ana', 'users');
  assert.equal(socket.sent.at(-1).type, 'error');
  await say(socket, 'não é json');
  assert.equal(socket.sent.at(-1).type, 'error');
  await say(socket, { type: 'ping' });
  assert.equal(socket.sent.at(-1).type, 'pong');
});

test('cancela inscrição e libera a conexão ao fechar', async () => {
  const { gateway, say, connect, change, changes } = setup();
  const socket = await connect('ana', 'vehicle_status');
  await say(socket, { type: 'unsubscribe', table: 'vehicle_status' });
  change({});
  assert.equal(changes(socket).length, 0);
  socket.close(1000);
  assert.deepEqual([gateway.users.size, gateway.clients.size], [0, 0]);
});

test('encerra sessão expirada, sessão revogada e conexão morta', async () => {
  const revoked = setup();
  const socket = await revoked.connect('ana');
  await revoked.gateway.heartbeat();
  assert.deepEqual([socket.closed, socket.pings], [null, 1]);
  await revoked.gateway.heartbeat(); // sem pong desde o último ciclo
  assert.equal(socket.closed, 1006);
  const second = await revoked.connect('ana');
  delete revoked.sessions.ana;
  await revoked.gateway.heartbeat();
  assert.equal(second.closed, CLOSE.unauthorized);

  const expired = setup({ now: () => 20_000 });
  const old = await expired.connect('ana');
  await expired.gateway.heartbeat();
  assert.equal(old.closed, CLOSE.unauthorized);
});

test('limita conexões por usuário e desconecta cliente lento', async () => {
  const { connect, change } = setup({ maxConnectionsPerUser: 1, maxBufferedBytes: 10 });
  const first = await connect('ana', 'vehicle_status');
  assert.equal((await connect('ana')).closed, CLOSE.limit);
  first.bufferedAmount = 11;
  change({});
  assert.equal(first.closed, 1006);
});
