// Protocolo Queclink @Track (mensagens ASCII delimitadas por "$").

const IMEI = /^\d{15}$/;
const DECIMAL = /^-?\d{1,3}\.\d+$/;
const TIMESTAMP = /^\d{14}$/;
const HOUR_METER = /^\d+:\d{2}:\d{2}$/;
const DEVICE_STATUS = /^[0-9A-F]{6}([0-9A-F]{4})?$/;

const LOCATION_REPORTS = new Set([
  'GTFRI', 'GTTOW', 'GTSOS', 'GTSPD', 'GTRTL', 'GTDIS', 'GTIOB', 'GTGEO', 'GTDOG', 'GTIGL', 'GTHBM', 'GTIGN', 'GTIGF',
]);

function parseTimestamp(value) {
  if (!TIMESTAMP.test(value || '')) return null;
  const [year, month, day, hour, minute, second] = value.match(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/).slice(1).map(Number);
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const number = (value) => {
  const parsed = value ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
};

/**
 * Os campos antes do bloco GPS variam por relatório e modelo. O bloco é localizado pela
 * sequência longitude, latitude e data UTC, precedida por precisão, velocidade, azimute e altitude.
 */
function readPositions(fields, report) {
  const hourMeter = fields.findIndex((field) => HOUR_METER.test(field));
  const tail = hourMeter === -1 ? [] : fields.slice(hourMeter + 1);
  const battery = number(tail[2]);
  const deviceStatus = tail.find((field) => DEVICE_STATUS.test(field));
  let ignition = deviceStatus && /^[12]/.test(deviceStatus) ? deviceStatus[0] === '2' : undefined;
  if (report === 'GTIGN') ignition = true;
  if (report === 'GTIGF') ignition = false;

  const records = [];
  for (let i = 4; i + 2 < fields.length; i++) {
    if (!DECIMAL.test(fields[i]) || !DECIMAL.test(fields[i + 1])) continue;
    const timestamp = parseTimestamp(fields[i + 2]);
    if (!timestamp) continue;
    const accuracy = number(fields[i - 4]);
    const speed = number(fields[i - 3]);
    records.push({
      timestamp,
      longitude: Number(fields[i]),
      latitude: Number(fields[i + 1]),
      altitude: number(fields[i - 1]),
      angle: number(fields[i - 2]),
      speed: speed ?? 0,
      accuracy,
      fixValid: accuracy !== 0 && speed !== undefined,
      ignition,
      moving: deviceStatus ? deviceStatus[1] === '2' : undefined,
      batteryLevel: battery >= 0 && battery <= 100 ? battery : undefined,
      odometerKm: hourMeter === -1 ? undefined : number(fields[hourMeter - 1]),
      panic: report === 'GTSOS',
      ioEvents: { report },
    });
    i += 2;
  }
  return records;
}

function decodeQueclinkData(data) {
  if (!Buffer.isBuffer(data) || data.length < 10) return null;
  const text = data.toString('ascii').trim();
  if (!text.endsWith('$')) return null;
  const fields = text.slice(0, -1).split(',');
  const header = /^\+(ACK|RESP|BUFF):(GT[A-Z]{3})$/.exec(fields[0]);
  if (!header) return null;
  const [, kind, report] = header;
  // O segundo campo é a versão do protocolo; firmwares antigos a omitem.
  const imei = [fields[2], fields[1]].find((field) => IMEI.test(field || ''));
  if (!imei) return null;
  const base = { imei, report, count: fields[fields.length - 1], version: fields[1] };

  if (report === 'GTHBD') return { type: 'heartbeat', ...base };
  if (kind === 'ACK') return { type: 'command_response', ...base, content: text };
  if (LOCATION_REPORTS.has(report)) {
    const records = readPositions(fields, report);
    if (records.length > 0) return { type: 'avl_data', ...base, recordCount: records.length, records };
  }
  return { type: 'unknown', ...base };
}

/** Confirma a mensagem pelo número de sequência recebido. */
function createQueclinkResponse(message) {
  if (message.type === 'heartbeat') return Buffer.from(`+SACK:GTHBD,${message.version},${message.count}$`);
  return Buffer.from(`+SACK:${message.count}$`);
}

module.exports = { decodeQueclinkData, createQueclinkResponse };
