const CHANNEL = 'realtime_changes';
// O PostgreSQL limita o payload de NOTIFY a 8000 bytes.
const MAX_PAYLOAD_BYTES = 7900;

/** Publica uma mudança na transação corrente: só é entregue se houver COMMIT. */
async function publishChange(query, { table, operation, userId, data }) {
  const change = { table, operation, userId, data, timestamp: new Date().toISOString() };
  let payload = JSON.stringify(change);
  if (Buffer.byteLength(payload) > MAX_PAYLOAD_BYTES) {
    payload = JSON.stringify({ ...change, data: { id: data.id, vehicle_id: data.vehicle_id, truncated: true } });
  }
  await query('SELECT pg_notify($1, $2)', [CHANNEL, payload]);
}

module.exports = { CHANNEL, publishChange };
