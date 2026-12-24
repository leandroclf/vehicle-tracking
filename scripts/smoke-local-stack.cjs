// Smoke test da stack local: rastreador -> banco -> API e gateway. Cria uma conta própria e a remove ao final.
const assert = require('node:assert/strict');
const { randomBytes } = require('node:crypto');
const { once } = require('node:events');
const net = require('node:net');
const { Client } = require('pg');
const WebSocket = require('ws');
const { databaseSsl } = require('./database-ssl.cjs');

const API = process.env.SMOKE_API_URL || 'http://127.0.0.1:3000';
const GATEWAY = process.env.SMOKE_WS_URL || 'ws://realtime:3001';
const ORIGIN = process.env.SMOKE_ORIGIN || 'http://localhost:3000';
const [TRACKER_HOST, TRACKER_PORT] = (process.env.SMOKE_TRACKER || 'tracker:5027').split(':');
const STEP_TIMEOUT_MS = 10000;

const run = randomBytes(5).toString('hex');
const email = `smoke-${run}@local.test`;
let token;

async function api(path, { method = 'GET', body, status = 200 } = {}) {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(STEP_TIMEOUT_MS),
  });
  const text = await response.text();
  assert.equal(response.status, status, `${method} ${path}: ${text.slice(0, 300)}`);
  return response.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text;
}

async function step(name, action) {
  const result = await action();
  console.log(`ok  ${name}`);
  return result;
}

function crc16(data) {
  let crc = 0;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc;
}

/** Pacote Teltonika Codec 8 com um registro e nenhum elemento de I/O. */
function teltonikaPacket({ timestamp, lat, lng, speed }) {
  const data = Buffer.alloc(33);
  data[0] = 0x08;
  data[1] = 1;
  data.writeBigUInt64BE(BigInt(timestamp), 2);
  data.writeInt32BE(Math.round(lng * 1e7), 11);
  data.writeInt32BE(Math.round(lat * 1e7), 15);
  data.writeUInt16BE(90, 21);
  data[23] = 9;
  data.writeUInt16BE(speed, 24);
  data[32] = 1;
  const packet = Buffer.alloc(45);
  packet.writeUInt32BE(data.length, 4);
  data.copy(packet, 8);
  packet.writeUInt32BE(crc16(data), 41);
  return packet;
}

const receive = async (emitter, event) => (await once(emitter, event, { signal: AbortSignal.timeout(STEP_TIMEOUT_MS) }))[0];

async function main() {
  const imei = `35${String(Date.now()).padStart(13, '0')}`;
  let socket;
  let tracker;
  try {
    ({ token } = await step('registra a conta', () =>
      api('/api/auth/register', { method: 'POST', body: { email, password: randomBytes(12).toString('hex'), name: 'Smoke' } })));
    const vehicle = await step('cadastra o veículo', () =>
      api('/api/vehicles', { method: 'POST', status: 201, body: { name: 'Smoke', licensePlate: `SM${run}`, deviceId: imei } }));

    socket = new WebSocket(GATEWAY, { origin: ORIGIN });
    await receive(socket, 'open');
    const messages = [];
    socket.on('message', (raw) => messages.push(JSON.parse(raw.toString())));
    const waitFor = async (match, label) => {
      const deadline = Date.now() + STEP_TIMEOUT_MS;
      while (!messages.some(match)) {
        assert.ok(Date.now() < deadline, `tempo esgotado: ${label}`);
        await new Promise((resolve) => setTimeout(resolve, 50));
      }
    };
    await step('autentica no gateway', async () => {
      socket.send(JSON.stringify({ type: 'auth', token }));
      await waitFor((message) => message.type === 'connected', 'autenticação');
      socket.send(JSON.stringify({ type: 'subscribe', table: 'vehicle_status' }));
      await waitFor((message) => message.type === 'subscription_success', 'inscrição');
    });

    tracker = net.connect(Number(TRACKER_PORT), TRACKER_HOST);
    await receive(tracker, 'connect');
    await step('rastreador faz login e envia posições', async () => {
      tracker.write(Buffer.concat([Buffer.from([0, 15]), Buffer.from(imei)]));
      assert.equal((await receive(tracker, 'data')).toString('hex'), '01');
      for (const [index, speed] of [40, 60].entries()) {
        tracker.write(teltonikaPacket({ timestamp: Date.now() - 60000 + index * 30000, lat: -23.55 - index * 0.003, lng: -46.63, speed }));
        assert.equal((await receive(tracker, 'data')).toString('hex'), '00000001');
      }
    });
    await step('gateway entrega a posição', () =>
      waitFor((message) => message.type === 'db_change' && message.table === 'vehicle_status' && message.data.speed === 60, 'posição em tempo real'));

    await step('API devolve posição, eventos e viagem', async () => {
      const { vehicles } = await api('/api/vehicles');
      assert.equal(vehicles.length, 1);
      assert.ok(Math.abs(vehicles[0].currentStatus.lat + 23.553) < 1e-4);
      const { events } = await api(`/api/vehicles/${vehicle.id}/events?type=location_update`);
      assert.equal(events.length, 2);
      const { trips } = await api(`/api/vehicles/${vehicle.id}/trips`);
      assert.equal(trips.length, 1);
      assert.ok(trips[0].distance > 0.3 && trips[0].distance < 0.4, `distância ${trips[0].distance}`);
    });
    await step('motorista é cadastrado e vinculado', async () => {
      const { driver } = await api('/api/drivers', { method: 'POST', status: 201, body: { name: 'Smoke', license_number: '123456789', status: 'active' } });
      const assigned = await api('/api/drivers/assign', { method: 'POST', body: { driver_id: driver.id, vehicle_ids: [String(vehicle.id)] } });
      assert.equal(assigned.driver.assigned_vehicles.length, 1);
    });
    await step('exporta o monitoramento', async () => {
      const day = 24 * 60 * 60 * 1000;
      const csv = await api('/api/monitoring/export', {
        method: 'POST',
        body: { vehicle_id: vehicle.id, start_date: new Date(Date.now() - day).toISOString(), end_date: new Date(Date.now() + day).toISOString() },
      });
      assert.equal(csv.trim().split('\r\n').length, 3);
    });
  } finally {
    socket?.terminate();
    tracker?.destroy();
    const database = new Client({ connectionString: process.env.DATABASE_URL, ssl: databaseSsl() });
    await database.connect();
    await database.query('DELETE FROM users WHERE email = $1', [email]);
    await database.end();
  }
}

main().then(
  () => console.log('Smoke test aprovado'),
  (error) => {
    console.error(`Smoke test reprovado: ${error.stack}`);
    process.exitCode = 1;
  }
);
