const test = require('node:test');
const assert = require('node:assert/strict');
const { FrameBuffer, FrameError } = require('../src/protocols/framing');
const { decodeTeltonikaCodec8, encodeTeltonikaCommand } = require('../teltonika-decoder');
const { decodeQueclinkData, createQueclinkResponse } = require('../queclink-decoder');
const { decodeConcoxData, createConcoxResponse } = require('../concox-decoder');

const hex = (value) => Buffer.from(value.replace(/\s/g, ''), 'hex');

// Exemplos publicados pelos fabricantes. O CRC de cada quadro confirma a transcrição.
const CODEC8 = hex('000000000000003608010000016B40D8EA30010000000000000000000000000000000105021503010101425E0F01F10000601A014E0000000000000000010000C7CF');
const CODEC8E = hex('000000000000004A8E010000016B412CEE000100000000000000000000000000000000010005000100010100010011001D00010010015E2C880002000B000000003544C87A000E000000001DD7E06A00000100002994');
const CODEC16 = hex('000000000000005F10020000016BDBC7833000000000000000000000000000000000000B05040200010000030002000B00270042563A00000000016BDBC7871800000000000000000000000000000000000B05040200010000030002000B00260042563A00000200005FB3');
const QUECLINK_FRI = Buffer.from('+RESP:GTFRI,060100,135790246811220,,,00,1,1,4.3,92,70.0,121.354335,31.222073,20090214013254,0460,0000,18d8,6141,00,2000.0,12345:12:34,,,80,210100,,,,20090214093254,11F0$');
const CONCOX_LOGIN = hex('78780D01012345678901234500018CDD0D0A');
const CONCOX_LOCATION = hex('78781F120B081D112E10CF027AC7EB0C46584900148F01CC00287D001FB8000380810D0A');
const CONCOX_HEARTBEAT = hex('78780A134004040001000FDCEE0D0A');

test('Teltonika: Codec 8', () => {
  const result = decodeTeltonikaCodec8(CODEC8);
  assert.equal(result.codec, 'codec8');
  assert.equal(result.recordCount, 1);
  assert.equal(result.records[0].timestamp, '2019-06-10T10:04:46.000Z');
  assert.equal(result.records[0].ioEvents.gsm_signal, 3);
  assert.equal(result.records[0].ioEvents.external_voltage, 24079);
  assert.equal(result.records[0].fixValid, false);
});

test('Teltonika: Codec 8 Extended e Codec 16', () => {
  const extended = decodeTeltonikaCodec8(CODEC8E);
  assert.equal(extended.codec, 'codec8_extended');
  assert.equal(extended.records[0].odometerKm, 22949.0);
  const codec16 = decodeTeltonikaCodec8(CODEC16);
  assert.equal(codec16.codec, 'codec16');
  assert.equal(codec16.recordCount, 2);
});

test('Teltonika: quadro com CRC inválido é recusado', () => {
  const corrupted = Buffer.from(CODEC8);
  corrupted[20] ^= 0x01;
  assert.equal(decodeTeltonikaCodec8(corrupted), null);
});

test('Teltonika: Codec 12 codifica comando e lê resposta', () => {
  assert.deepEqual(encodeTeltonikaCommand('getinfo'), hex('000000000000000F0C010500000007676574696E666F0100004312'));
  const response = decodeTeltonikaCodec8(hex('00000000000000370C01060000002F4449313A31204449323A30204449333A302041494E313A302041494E323A313639323420444F313A3020444F323A3101000066E3'));
  assert.deepEqual(response, { type: 'command_response', content: 'DI1:1 DI2:0 DI3:0 AIN1:0 AIN2:16924 DO1:0 DO2:1' });
});

test('Queclink: posição, bateria, ignição e IMEI', () => {
  const result = decodeQueclinkData(QUECLINK_FRI);
  assert.equal(result.type, 'avl_data');
  assert.equal(result.imei, '135790246811220');
  const [record] = result.records;
  assert.equal(record.timestamp, '2009-02-14T01:32:54.000Z');
  assert.deepEqual([record.longitude, record.latitude, record.speed, record.angle], [121.354335, 31.222073, 4.3, 92]);
  assert.deepEqual([record.batteryLevel, record.ignition, record.odometerKm], [80, true, 2000]);
  assert.equal(createQueclinkResponse(result).toString(), '+SACK:11F0$');
});

test('Queclink: heartbeat e confirmação de comando', () => {
  const heartbeat = decodeQueclinkData(Buffer.from('+ACK:GTHBD,060100,135790246811220,,20090214093254,11F0$'));
  assert.equal(heartbeat.type, 'heartbeat');
  assert.equal(createQueclinkResponse(heartbeat).toString(), '+SACK:GTHBD,060100,11F0$');
  const ack = decodeQueclinkData(Buffer.from('+ACK:GTOUT,060100,135790246811220,,0000,20090214093254,11F0$'));
  assert.equal(ack.type, 'command_response');
});

test('Concox: login, localização, heartbeat e respostas', () => {
  const login = decodeConcoxData(CONCOX_LOGIN);
  assert.equal(login.imei, '123456789012345');
  assert.deepEqual(createConcoxResponse(login), hex('787805010001D9DC0D0A'));

  const [location] = decodeConcoxData(CONCOX_LOCATION).records;
  assert.equal(location.timestamp, '2011-08-29T17:46:16.000Z');
  assert.ok(Math.abs(location.latitude - 23.1117) < 0.001);
  assert.ok(Math.abs(location.longitude - 114.4093) < 0.001);
  assert.deepEqual([location.angle, location.fixValid], [143, true]);

  const heartbeat = decodeConcoxData(CONCOX_HEARTBEAT);
  assert.equal(heartbeat.type, 'status');
  assert.deepEqual([heartbeat.status.ignition, heartbeat.status.batteryLevel], [false, 67]);
  assert.deepEqual(createConcoxResponse({ protocolId: 0x13, serial: 0x11 }), hex('787805130011F9700D0A'));
});

test('remontagem: quadros fragmentados byte a byte e agrupados', () => {
  const samples = {
    teltonika: [CODEC8, CODEC8E],
    queclink: [QUECLINK_FRI, QUECLINK_FRI],
    concox: [CONCOX_LOGIN, CONCOX_LOCATION],
  };
  for (const [protocol, frames] of Object.entries(samples)) {
    const fragmented = new FrameBuffer(protocol);
    const received = [];
    for (const byte of Buffer.concat(frames)) received.push(...fragmented.push(Buffer.from([byte])));
    assert.deepEqual(received.map((f) => f.toString('hex')), frames.map((f) => f.toString('hex')), protocol);
    assert.equal(new FrameBuffer(protocol).push(Buffer.concat(frames)).length, frames.length);
  }
});

test('remontagem: fluxo inválido ou acima do limite é recusado', () => {
  assert.throws(() => new FrameBuffer('teltonika').push(Buffer.from('GET / HTTP/1.1')), FrameError);
  assert.throws(() => new FrameBuffer('teltonika').push(hex('000000007FFFFFFF')), FrameError);
  assert.throws(() => new FrameBuffer('queclink', 16).push(Buffer.from('+RESP:GTFRI,060100,1357')), FrameError);
});

test('decoders não lançam exceção com bytes aleatórios', () => {
  let seed = 42;
  const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) & 0xff;
  for (let i = 0; i < 2000; i++) {
    const noise = Buffer.from(Array.from({ length: next() }, next));
    for (const decode of [decodeTeltonikaCodec8, decodeQueclinkData, decodeConcoxData]) {
      assert.doesNotThrow(() => decode(noise));
    }
  }
});

test('Queclink: velocidade ausente ou inválida não conta como posição válida', () => {
  for (const speed of ['', 'abc']) {
    const frame = Buffer.from(QUECLINK_FRI.toString().replace(',4.3,', `,${speed},`));
    assert.equal(decodeQueclinkData(frame).records[0].fixValid, false);
  }
});
