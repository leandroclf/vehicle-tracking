// Protocolo Teltonika: Codec 8, 8 Extended e 16 (dados AVL) e Codec 12 (comandos).
const { crc16Ibm } = require('./src/protocols/crc');

const CODECS = {
  0x08: { name: 'codec8', idBytes: 1, countBytes: 1 },
  0x8e: { name: 'codec8_extended', idBytes: 2, countBytes: 2, variableLength: true },
  0x10: { name: 'codec16', idBytes: 2, countBytes: 1, generationType: true },
};
const CODEC_12 = 0x0c;

// IDs de AVL da família FMB usados pelo produto; os demais são mantidos como io_<id>.
const IO_NAMES = {
  16: 'total_odometer',
  21: 'gsm_signal',
  48: 'obd_fuel_level',
  66: 'external_voltage',
  67: 'battery_voltage',
  89: 'can_fuel_level',
  113: 'battery_level',
  239: 'ignition',
  240: 'movement',
};

class Reader {
  constructor(buffer) {
    this.buffer = buffer;
    this.offset = 0;
  }

  uint(bytes) {
    const start = this.offset;
    this.offset += bytes;
    if (bytes === 8) return this.buffer.readBigUInt64BE(start);
    return this.buffer.readUIntBE(start, bytes);
  }

  int(bytes) {
    const start = this.offset;
    this.offset += bytes;
    return this.buffer.readIntBE(start, bytes);
  }

  hex(bytes) {
    const start = this.offset;
    this.offset += bytes;
    if (this.offset > this.buffer.length) throw new RangeError('campo variável excede o quadro');
    return this.buffer.toString('hex', start, this.offset);
  }
}

function readIoElements(reader, codec) {
  const eventId = reader.uint(codec.idBytes);
  if (codec.generationType) reader.uint(1);
  reader.uint(codec.countBytes); // total, redundante com os grupos
  const io = {};
  for (const size of [1, 2, 4, 8]) {
    const count = reader.uint(codec.countBytes);
    for (let i = 0; i < count; i++) {
      const id = reader.uint(codec.idBytes);
      const value = reader.uint(size);
      io[IO_NAMES[id] || `io_${id}`] = typeof value === 'bigint' ? value.toString() : value;
    }
  }
  if (codec.variableLength) {
    const count = reader.uint(2);
    for (let i = 0; i < count; i++) {
      const id = reader.uint(2);
      io[IO_NAMES[id] || `io_${id}`] = reader.hex(reader.uint(2));
    }
  }
  return { eventId, io };
}

function readRecord(reader, codec) {
  const timestamp = new Date(Number(reader.uint(8))).toISOString();
  const priority = reader.uint(1);
  const longitude = reader.int(4) / 1e7;
  const latitude = reader.int(4) / 1e7;
  const altitude = reader.int(2);
  const angle = reader.uint(2);
  const satellites = reader.uint(1);
  const speed = reader.uint(2);
  const { eventId, io } = readIoElements(reader, codec);
  const fuelLevel = io.can_fuel_level ?? io.obd_fuel_level;
  return {
    timestamp,
    priority,
    longitude,
    latitude,
    altitude,
    angle,
    satellites,
    speed,
    fixValid: satellites > 0 && !(latitude === 0 && longitude === 0),
    ignition: io.ignition === undefined ? undefined : io.ignition === 1,
    moving: io.movement === undefined ? undefined : io.movement === 1,
    batteryLevel: io.battery_level,
    fuelLevel,
    odometerKm: io.total_odometer === undefined ? undefined : io.total_odometer / 1000,
    eventId,
    ioEvents: io,
  };
}

/**
 * Decodifica um quadro completo (login por IMEI, dados AVL ou resposta de comando).
 * Devolve null quando o quadro é malformado ou o CRC não confere.
 */
function decodeTeltonikaCodec8(data) {
  if (!Buffer.isBuffer(data) || data.length < 10) return null;

  if (data[0] === 0 && data[1] > 0) {
    const imei = data.toString('ascii', 2, 2 + data[1]);
    return data.length === 2 + data[1] && /^\d{14,17}$/.test(imei) ? { type: 'imei', imei } : null;
  }

  if (data.readUInt32BE(0) !== 0 || data.length !== data.readUInt32BE(4) + 12) return null;
  const body = data.subarray(8, data.length - 4);
  if (body.length < 3 || data.readUInt32BE(data.length - 4) !== crc16Ibm(body)) return null;

  try {
    if (body[0] === CODEC_12) {
      if (body[2] !== 0x06) return null;
      const size = body.readUInt32BE(3);
      if (body.length !== size + 8) return null;
      return { type: 'command_response', content: body.toString('ascii', 7, 7 + size) };
    }

    const codec = CODECS[body[0]];
    if (!codec) return null;
    const recordCount = body[1];
    const reader = new Reader(body.subarray(0, body.length - 1));
    reader.offset = 2;
    const records = Array.from({ length: recordCount }, () => readRecord(reader, codec));
    // A contagem final e o fim do corpo confirmam que nenhum campo foi mal interpretado.
    if (reader.offset !== body.length - 1 || body[body.length - 1] !== recordCount) return null;
    return { type: 'avl_data', codec: codec.name, recordCount, records };
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

/** ACK de dados AVL: quantidade de registros aceitos, em 4 bytes. */
function createTeltonikaResponse(recordCount) {
  const response = Buffer.alloc(4);
  response.writeUInt32BE(recordCount, 0);
  return response;
}

/** Envelopa um comando de texto em Codec 12. */
function encodeTeltonikaCommand(text) {
  const command = Buffer.from(text, 'ascii');
  const body = Buffer.alloc(command.length + 8);
  body[0] = CODEC_12;
  body[1] = 1;
  body[2] = 0x05;
  body.writeUInt32BE(command.length, 3);
  command.copy(body, 7);
  body[body.length - 1] = 1;
  const frame = Buffer.alloc(body.length + 12);
  frame.writeUInt32BE(body.length, 4);
  body.copy(frame, 8);
  frame.writeUInt32BE(crc16Ibm(body), frame.length - 4);
  return frame;
}

module.exports = { decodeTeltonikaCodec8, createTeltonikaResponse, encodeTeltonikaCommand };
