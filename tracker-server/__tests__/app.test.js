const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const { once } = require('node:events');
const { TrackerApp } = require('../src/app');
const { decodeTeltonikaCodec8 } = require('../teltonika-decoder');

const hex = (value) => Buffer.from(value, 'hex');
const IMEI = '356307042441013';
const LOGIN = Buffer.concat([hex('000f'), Buffer.from(IMEI)]);
const AVL = hex('000000000000003608010000016B40D8EA30010000000000000000000000000000000105021503010101425E0F01F10000601A014E0000000000000000010000C7CF');
const logger = { info() {}, warn() {}, error() {} };

async function start(t, telemetry = {}, options) {
  const app = new TrackerApp({
    logger,
    telemetry: { isRegistered: async (imei) => imei === IMEI, ingest: async () => ({ accepted: 1 }), ingestStatus: async () => ({}), ...telemetry },
  }, options);
  t.after(() => app.close());
  return { app, port: await app.listen('teltonika', 0, '127.0.0.1') };
}

async function connect(t, port) {
  const socket = net.connect(port, '127.0.0.1');
  t.after(() => socket.destroy());
  socket.on('error', () => {});
  await once(socket, 'connect');
  const read = async () => (await once(socket, 'data'))[0].toString('hex');
  return { socket, read, closed: once(socket, 'close') };
}

test('confirma o lote somente depois da gravação', async (t) => {
  let release;
  const stored = new Promise((resolve) => (release = resolve));
  const { port } = await start(t, { ingest: () => stored });
  const { socket, read } = await connect(t, port);
  socket.write(LOGIN);
  assert.equal(await read(), '01');
  let acknowledged = false;
  const ack = read().then((value) => { acknowledged = true; return value; });
  socket.write(AVL);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(acknowledged, false);
  release({ accepted: 1 });
  assert.equal(await ack, '00000001');
});

test('falha de gravação encerra a conexão sem ACK', async (t) => {
  const { port } = await start(t, { ingest: async () => { throw new Error('banco indisponível'); } });
  const { socket, read, closed } = await connect(t, port);
  socket.write(LOGIN);
  assert.equal(await read(), '01');
  const extra = [];
  socket.on('data', (data) => extra.push(data));
  socket.write(AVL);
  await closed;
  assert.equal(extra.length, 0);
});

test('IMEI não cadastrado e dados sem login são recusados', async (t) => {
  let ingested = 0;
  let lookups = 0;
  const { port } = await start(t, { isRegistered: async () => { lookups += 1; return false; }, ingest: async () => { ingested += 1; return {}; } });
  const unknown = await connect(t, port);
  const login = Buffer.concat([hex('000f'), Buffer.from('000000000000000')]);
  unknown.socket.write(Buffer.concat([login, login]));
  assert.equal(await unknown.read(), '00');
  await unknown.closed;
  assert.equal(lookups, 1);
  const anonymous = await connect(t, port);
  anonymous.socket.write(AVL);
  await anonymous.closed;
  assert.equal(ingested, 0);
});

test('login e lotes no mesmo segmento são processados em ordem', async (t) => {
  const order = [];
  const { port } = await start(t, {
    ingest: async () => {
      order.push('início');
      await new Promise((resolve) => setTimeout(resolve, 10));
      order.push('fim');
      return {};
    },
  });
  const { socket } = await connect(t, port);
  const chunks = [];
  socket.on('data', (data) => chunks.push(data));
  socket.write(Buffer.concat([LOGIN, AVL, AVL]));
  while (Buffer.concat(chunks).length < 9) await once(socket, 'data');
  assert.equal(Buffer.concat(chunks).toString('hex'), '010000000100000001');
  assert.deepEqual(order, ['início', 'fim', 'início', 'fim']);
});

test('quadro corrompido pede reenvio com ACK zero', async (t) => {
  const { port } = await start(t);
  const { socket, read } = await connect(t, port);
  socket.write(LOGIN);
  await read();
  const corrupted = Buffer.from(AVL);
  corrupted[30] ^= 1;
  assert.equal(decodeTeltonikaCodec8(corrupted), null);
  socket.write(corrupted);
  assert.equal(await read(), '00000000');
});

test('conexão sem identificação expira', async (t) => {
  const { port } = await start(t, {}, { loginTimeoutMs: 40 });
  const { socket, closed } = await connect(t, port);
  socket.write(hex('00'));
  await closed;
});

test('nova conexão do mesmo dispositivo substitui a anterior', async (t) => {
  const { app, port } = await start(t);
  const first = await connect(t, port);
  first.socket.write(LOGIN);
  await first.read();
  const second = await connect(t, port);
  second.socket.write(LOGIN);
  await second.read();
  await first.closed;
  assert.equal(app.devices.size, 1);
  assert.equal(app.findConnection(IMEI).send(Buffer.from('ok')), true);
  assert.equal(await second.read(), '6f6b');
});
