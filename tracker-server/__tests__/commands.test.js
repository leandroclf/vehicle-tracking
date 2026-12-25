const test = require('node:test');
const assert = require('node:assert/strict');
const { CommandDispatcher } = require('../src/services/commands');

test('falha em um comando não impede a entrega dos demais', async () => {
  const errors = [];
  const sent = [];
  const row = (id) => ({ id, type: 'request_location', parameters: {}, device_imei: `imei-${id}`, speed: null, speed_age_ms: null });
  const db = {
    query: async (text, params) => {
      if (text.includes('DISTINCT ON')) return { rows: [row(1), row(2)] };
      if (text.includes('RETURNING c.id')) {
        if (params[0] === 1) throw new Error('deadlock detected');
        return { rows: [{ id: params[0] }] };
      }
      return { rows: [] };
    },
  };
  const dispatcher = new CommandDispatcher({
    db,
    findConnection: (imei) => ({ protocol: 'concox', send: () => sent.push(imei) }),
    logger: { info() {}, warn() {}, error: (message) => errors.push(message) },
  });
  await dispatcher.tick();
  assert.deepEqual(sent, ['imei-2']);
  assert.equal(errors.length, 1);
});
