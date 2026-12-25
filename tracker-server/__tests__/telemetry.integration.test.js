// Requer PostgreSQL migrado: TEST_DATABASE_URL=postgres://... npm test
const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID, randomInt } = require('node:crypto');
const { TelemetryService } = require('../src/services/telemetry');
const { CommandDispatcher } = require('../src/services/commands');

const url = process.env.TEST_DATABASE_URL;
const logger = { info() {}, warn() {}, error() {} };
const START = Date.UTC(2026, 0, 10, 12, 0, 0);
const MINUTE = 60 * 1000;
const POINT = { lat: -23.55, lng: -46.63 };

test('telemetria em PostgreSQL', { skip: !url && 'TEST_DATABASE_URL não definida' }, async (t) => {
  const { createDatabase } = require('../src/services/database');
  const db = createDatabase(url, logger);
  const userId = randomUUID();
  t.after(async () => {
    await db.query('DELETE FROM users WHERE id = $1', [userId]);
    await db.close();
  });
  await db.query("INSERT INTO users (id, name, email, password_hash) VALUES ($1, 'Teste', $2, 'x')", [userId, `${userId}@example.test`]);

  async function fixture() {
    const imei = `35${String(randomInt(1e13)).padStart(13, '0')}`;
    const { rows: [vehicle] } = await db.query(
      "INSERT INTO vehicles (user_id, name, type, plate, device_imei) VALUES ($1, 'Van', 'van', $2, $3) RETURNING id",
      [userId, imei.slice(-7), imei]
    );
    const clock = { now: START };
    const service = new TelemetryService({ db, logger, now: () => clock.now });
    const send = (minute, fields = {}) => {
      clock.now = START + minute * MINUTE;
      return service.ingest(imei, [{
        timestamp: new Date(clock.now).toISOString(), latitude: POINT.lat, longitude: POINT.lng,
        speed: 0, angle: 90, satellites: 9, fixValid: true, ioEvents: {}, ...fields,
      }]);
    };
    const status = async () => (await db.query('SELECT * FROM vehicle_status WHERE vehicle_id = $1', [vehicle.id])).rows[0];
    const count = async (table, type) => Number((await db.query(
      `SELECT count(*) AS n FROM ${table} WHERE vehicle_id = $1 AND type = $2`, [vehicle.id, type]
    )).rows[0].n);
    const trips = async () => (await db.query('SELECT * FROM trips WHERE vehicle_id = $1 ORDER BY id', [vehicle.id])).rows;
    return { imei, vehicleId: vehicle.id, clock, service, send, status, count, trips };
  }

  await t.test('viagem do início ao fim, com distância em km', async () => {
    const f = await fixture();
    await f.send(0, { ignition: true });
    await f.send(1, { ignition: true, speed: 60, latitude: POINT.lat + 0.009 });
    await f.send(2, { ignition: true, speed: 80, latitude: POINT.lat + 0.018 });
    await f.send(3, { ignition: false, latitude: POINT.lat + 0.018 });
    const [trip, ...others] = await f.trips();
    assert.equal(others.length, 0);
    assert.equal(trip.status, 'completed');
    assert.ok(Math.abs(trip.distance - 2) < 0.02, `distância ${trip.distance}`);
    assert.deepEqual([trip.duration, trip.max_speed], [180, 80]);
    assert.equal(await f.count('events', 'ignition_off'), 1);
    assert.equal((await f.status()).status, 'online');
  });

  await t.test('reenvio não duplica e registro atrasado não move a posição', async () => {
    const f = await fixture();
    await f.send(5, { speed: 130 });
    await f.send(5, { speed: 130 });
    assert.equal(await f.count('events', 'location_update'), 1);
    assert.equal(await f.count('alerts', 'speed'), 1);
    await f.send(2, { latitude: 10 });
    assert.equal(await f.count('events', 'location_update'), 2);
    assert.ok(Math.abs((await f.status()).lat - POINT.lat) < 0.0001);
  });

  await t.test('alerta de velocidade e bateria apenas na transição', async () => {
    const f = await fixture();
    await f.send(0, { speed: 130, batteryLevel: 15 });
    await f.send(1, { speed: 140, batteryLevel: 14 });
    assert.deepEqual([await f.count('alerts', 'speed'), await f.count('alerts', 'battery')], [1, 1]);
    await f.send(2, { speed: 90, batteryLevel: 80 });
    await f.send(3, { speed: 125, batteryLevel: 10 });
    assert.deepEqual([await f.count('alerts', 'speed'), await f.count('alerts', 'battery')], [2, 2]);
  });

  await t.test('geocerca: primeira posição é silenciosa, saída e entrada alertam', async () => {
    const f = await fixture();
    await db.query(
      "INSERT INTO geofences (user_id, name, type, coordinates, radius) VALUES ($1, 'Base', 'circle', $2, 200)",
      [userId, JSON.stringify({ center: POINT, radius: 200 })]
    );
    await f.send(0);
    assert.equal(await f.count('alerts', 'geofence'), 0);
    await f.send(1, { latitude: POINT.lat + 0.01, speed: 40 });
    await f.send(2, { latitude: POINT.lat + 0.011, speed: 40 });
    await f.send(3, { speed: 10 });
    assert.equal(await f.count('events', 'geofence_exit'), 1);
    assert.equal(await f.count('events', 'geofence_enter'), 1);
    await db.query('DELETE FROM geofences WHERE user_id = $1', [userId]);
  });

  await t.test('preferência do usuário suprime a notificação, não o alerta', async () => {
    const f = await fixture();
    const notifications = async () => Number((await db.query(
      'SELECT count(*) AS n FROM notifications WHERE user_id = $1', [userId])).rows[0].n);
    await db.query('INSERT INTO user_settings (user_id, notifications) VALUES ($1, $2)', [userId, JSON.stringify({ notification_types: ['geocerca'] })]);
    const before = await notifications();
    await f.send(0, { speed: 150 });
    assert.equal(await notifications(), before);
    assert.equal(await f.count('alerts', 'speed'), 1);
    await f.send(1, { panic: true });
    assert.equal(await notifications(), before + 1);
    await db.query('DELETE FROM user_settings WHERE user_id = $1', [userId]);
  });

  await t.test('sem fix de GPS a última posição é mantida', async () => {
    const f = await fixture();
    await f.send(0);
    await f.send(1, { fixValid: false, latitude: 0, longitude: 0, ignition: true });
    const status = await f.status();
    assert.ok(Math.abs(status.lat - POINT.lat) < 0.0001);
    assert.equal(status.ignition, true);
  });

  await t.test('passos curtos somam distância e alerta guarda a hora do registro', async () => {
    const f = await fixture();
    for (let second = 0; second <= 60; second++) {
      await f.send(second / 60, { ignition: true, speed: second === 60 ? 130 : 30, latitude: POINT.lat + second * 0.000075 });
    }
    const [trip] = await f.trips();
    assert.ok(trip.distance > 0.48 && trip.distance < 0.52, String(trip.distance));
    const { rows: [alert] } = await db.query(
      "SELECT to_char(created_at, 'YYYY-MM-DD HH24:MI:SS') AS at FROM alerts WHERE vehicle_id = $1", [f.vehicleId]
    );
    assert.equal(alert.at, '2026-01-10 12:01:00');
  });

  await t.test('geocerca criada em volta de um veículo parado não gera entrada', async () => {
    const f = await fixture();
    await f.send(0);
    const { rows: [geofence] } = await db.query(
      `INSERT INTO geofences (user_id, name, type, coordinates, radius, is_active)
       VALUES ($1, 'Nova', 'circle', $2, 500, true) RETURNING id`,
      [userId, JSON.stringify({ center: POINT })]
    );
    await f.send(1);
    assert.equal(await f.count('events', 'geofence_enter'), 0);
    await f.send(2, { latitude: POINT.lat + 0.02 });
    assert.equal(await f.count('events', 'geofence_exit'), 1);
    await db.query('DELETE FROM geofences WHERE id = $1', [geofence.id]);
  });

  await t.test('falha no lote desfaz tudo', async () => {
    const f = await fixture();
    const valid = { timestamp: new Date(START).toISOString(), latitude: 1, longitude: 1, speed: 0, ioEvents: {} };
    f.clock.now = START + MINUTE;
    await assert.rejects(f.service.ingest(f.imei, [valid, { ...valid, timestamp: new Date(START + 1000).toISOString(), altitude: 'x' }]));
    assert.equal(await f.count('events', 'location_update'), 0);
  });

  await t.test('perda de sinal marca offline e encerra a viagem', async () => {
    const f = await fixture();
    await f.send(0, { ignition: true });
    await f.send(1, { ignition: true, speed: 50, latitude: POINT.lat + 0.005 });
    f.clock.now = START + 20 * MINUTE;
    await f.service.sweepOffline();
    assert.equal((await f.status()).status, 'offline');
    const [trip] = await f.trips();
    assert.deepEqual([trip.status, trip.duration], ['completed', 60]);
  });

  await t.test('comandos: entrega única, resposta associada e recusa em movimento', async () => {
    const f = await fixture();
    const sent = [];
    const connection = { protocol: 'teltonika', send: (data) => sent.push(data) > 0 };
    const create = () => new CommandDispatcher({ db, logger, findConnection: (imei) => (imei === f.imei ? connection : null) });
    const enqueue = async (type, metadata = {}) => (await db.query(
      `INSERT INTO commands (vehicle_id, user_id, type, status, parameters, sent_at)
       VALUES ($1, $2, $3, 'sent_to_device', $4, NOW() AT TIME ZONE 'UTC') RETURNING id`,
      [f.vehicleId, userId, type, JSON.stringify({ metadata })]
    )).rows[0].id;
    const read = async (id) => (await db.query('SELECT status, error_message FROM commands WHERE id = $1', [id])).rows[0];
    const report = (speed, ageMs = 0) => {
      f.clock.now = Date.now();
      return f.service.ingest(f.imei, [{
        timestamp: new Date(Date.now() - ageMs).toISOString(), latitude: 1, longitude: 1, speed, ignition: true, ioEvents: {},
      }]);
    };

    const unknownSpeed = await enqueue('block_engine');
    await create().tick();
    assert.match((await read(unknownSpeed)).error_message, /velocidade atual desconhecida/);

    await report(80, 5000);
    const fast = await enqueue('block_vehicle');
    await create().tick();
    assert.match((await read(fast)).error_message, /veículo a 80 km\/h/);
    assert.equal(sent.length, 0);

    await report(0);
    const first = await enqueue('block_vehicle');
    const second = await enqueue('request_location');
    await create().tick();
    await create().tick(); // outro processo: não repete a entrega
    assert.equal(sent.length, 1);
    await create().handleDeviceResponse(f.imei, { content: 'DOUT1:1' });
    assert.equal((await read(first)).status, 'executed');
    assert.equal((await read(second)).status, 'sent_to_device');
    await create().tick();
    await create().handleDeviceResponse(f.imei, { content: 'Command cannot be executed: speed over limit' });
    assert.equal((await read(second)).status, 'failed');

    const refused = async (label) => {
      const id = await enqueue('block_engine');
      await create().tick();
      assert.match((await read(id)).error_message || '', /Bloqueio recusado/, label);
      assert.equal(sent.length, 2, label);
    };
    const at = (offsetMs, fields) => f.service.ingest(f.imei, [{
      timestamp: new Date(Date.now() + offsetMs).toISOString(), latitude: 1, longitude: 1, speed: 0, ioEvents: {}, ...fields,
    }]);
    await at(1000, { fixValid: false });
    await refused('registro mais recente sem GPS');
    await at(2000, { speed: NaN });
    await refused('velocidade inválida');
    await at(5 * MINUTE, {});
    await at(3000, { speed: 90 });
    await refused('data futura congela a velocidade');
    await db.query(
      `UPDATE vehicle_status SET speed = 0, ignition = false,
              attributes = attributes || jsonb_build_object('speed_known_at', $2::text, 'cursor', $2::text) WHERE vehicle_id = $1`,
      [f.vehicleId, new Date(Date.now() - 60 * MINUTE).toISOString()]
    );
    await refused('ignição desligada com posição antiga');

    // Posição que acelera entre a leitura da fila e a entrega
    await at(5 * MINUTE + 1000, { speed: 60 });
    const raced = await enqueue('block_engine');
    await create().dispatch({
      id: raced, type: 'block_engine', parameters: { metadata: {} }, device_imei: f.imei, speed: 0, speed_age_ms: 0,
    });
    assert.equal(sent.length, 2, 'velocidade mudou antes da entrega');
    // Telemetria ainda não confirmada: a reserva espera e avalia o valor gravado
    await db.query('UPDATE vehicle_status SET speed = 0 WHERE vehicle_id = $1', [f.vehicleId]);
    let pending;
    await db.transaction(async (query) => {
      await query('UPDATE vehicle_status SET speed = 90 WHERE vehicle_id = $1', [f.vehicleId]);
      pending = create().dispatch({
        id: raced, type: 'block_engine', parameters: { metadata: {} }, device_imei: f.imei, speed: 0, speed_age_ms: 0,
      });
      await new Promise((resolve) => setTimeout(resolve, 500));
    });
    await pending;
    assert.equal(sent.length, 2, 'velocidade em gravação durante a entrega');
    await db.query("UPDATE commands SET status = 'cancelled' WHERE id = $1", [raced]);

    // A varredura zera a velocidade exibida, que deixa de ser uma medição
    f.clock.now = Date.now() + 20 * MINUTE;
    await f.service.sweepOffline();
    assert.equal((await f.status()).attributes.speed_known_at, undefined);
    await refused('velocidade zerada pela varredura');

    const raw = await enqueue('request_location', { raw_command: 'cpureset' });
    await create().tick();
    assert.equal((await read(raw)).status, 'failed');
    assert.equal(sent.length, 2);
  });
});
