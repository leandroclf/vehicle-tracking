// Protocolo Concox GT06 (pacotes 0x7878 e 0x7979).
const { crc16X25 } = require('./src/protocols/crc');

const LOCATION = new Set([0x10, 0x11, 0x12, 0x22]);
const ALARM = new Set([0x16, 0x26]);
const HEARTBEAT = new Set([0x13, 0x23]);
const COMMAND_RESPONSE = new Set([0x15, 0x21]);
const SOS_ALARM = 0x01;

function readTimestamp(content) {
  const [year, month, day, hour, minute, second] = content;
  const date = new Date(Date.UTC(2000 + year, month - 1, day, hour, minute, second));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function readTerminalStatus(info, voltageLevel, gsmSignal) {
  return {
    ignition: (info & 0x02) !== 0,
    charging: (info & 0x04) !== 0,
    batteryLevel: voltageLevel <= 6 ? Math.round((voltageLevel / 6) * 100) : undefined,
    ioEvents: { gsm_signal: gsmSignal, fuel_cut: (info & 0x80) !== 0 },
  };
}

function readLocation(content) {
  const timestamp = readTimestamp(content);
  if (!timestamp) return null;
  const course = content.readUInt16BE(16);
  const north = (course & 0x0400) !== 0;
  const west = (course & 0x0800) !== 0;
  return {
    timestamp,
    satellites: content[6] & 0x0f,
    latitude: (content.readUInt32BE(7) / 1800000) * (north ? 1 : -1),
    longitude: (content.readUInt32BE(11) / 1800000) * (west ? -1 : 1),
    speed: content[15],
    angle: course & 0x03ff,
    fixValid: (course & 0x1000) !== 0,
    ioEvents: {},
  };
}

/** Decodifica um pacote completo. Devolve null quando é malformado ou o CRC não confere. */
function decodeConcoxData(data) {
  if (!Buffer.isBuffer(data) || data.length < 10) return null;
  const marker = data.readUInt16BE(0);
  if (marker !== 0x7878 && marker !== 0x7979) return null;
  const lengthBytes = marker === 0x7878 ? 1 : 2;
  const length = data.readUIntBE(2, lengthBytes);
  if (data.length !== 2 + lengthBytes + length + 2) return null;
  if (data.readUInt16BE(data.length - 2) !== 0x0d0a) return null;
  if (data.readUInt16BE(data.length - 4) !== crc16X25(data.subarray(2, data.length - 4))) return null;

  const protocolId = data[2 + lengthBytes];
  const content = data.subarray(3 + lengthBytes, data.length - 6);
  const base = { protocolId, serial: data.readUInt16BE(data.length - 6) };

  try {
    if (protocolId === 0x01) {
      const imei = data.toString('hex', 3 + lengthBytes, 11 + lengthBytes).replace(/^0/, '');
      return /^\d{15}$/.test(imei) ? { type: 'imei', ...base, imei } : null;
    }
    if (LOCATION.has(protocolId) || ALARM.has(protocolId)) {
      const record = readLocation(content);
      if (!record) return null;
      if (protocolId === 0x22 && content.length > 26) record.ignition = content[26] === 1;
      if (ALARM.has(protocolId) && content.length >= 32) {
        const status = content.length - 5;
        Object.assign(record, readTerminalStatus(content[status], content[status + 1], content[status + 2]));
        record.panic = content[status + 3] === SOS_ALARM;
      }
      return { type: 'avl_data', ...base, recordCount: 1, records: [record] };
    }
    if (HEARTBEAT.has(protocolId)) {
      return { type: 'status', ...base, status: readTerminalStatus(content[0], content[1], content[2]) };
    }
    if (COMMAND_RESPONSE.has(protocolId)) {
      const text = content.subarray(5).toString('latin1').replace(/[^\x20-\x7e]/g, '');
      return { type: 'command_response', ...base, content: text };
    }
    return { type: 'unknown', ...base };
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
}

function buildPacket(protocolId, content, serial) {
  const packet = Buffer.alloc(content.length + 10);
  packet.writeUInt16BE(0x7878, 0);
  packet[2] = content.length + 5;
  packet[3] = protocolId;
  content.copy(packet, 4);
  packet.writeUInt16BE(serial, content.length + 4);
  packet.writeUInt16BE(crc16X25(packet.subarray(2, content.length + 6)), content.length + 6);
  packet.writeUInt16BE(0x0d0a, content.length + 8);
  return packet;
}

/** Confirma um pacote repetindo protocolo e número de sequência. */
function createConcoxResponse({ protocolId, serial }) {
  return buildPacket(protocolId, Buffer.alloc(0), serial);
}

/** Envelopa um comando de texto no pacote 0x80. */
function encodeConcoxCommand(text, serial, serverFlag = 0) {
  const command = Buffer.from(text, 'ascii');
  const content = Buffer.alloc(command.length + 7);
  content[0] = command.length + 4;
  content.writeUInt32BE(serverFlag, 1);
  command.copy(content, 5);
  content.writeUInt16BE(0x0002, command.length + 5); // idioma: inglês
  return buildPacket(0x80, content, serial);
}

module.exports = { decodeConcoxData, createConcoxResponse, encodeConcoxCommand };
