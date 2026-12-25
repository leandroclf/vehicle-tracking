/* eslint-disable @typescript-eslint/no-require-imports */
const http = require('node:http');
const jwt = require('jsonwebtoken');
const { Client, Pool } = require('pg');
const { WebSocketServer } = require('ws');
const { RealtimeGateway } = require('./gateway');
const { createSessionVerifier } = require('./session');
const { databaseSsl } = require('../scripts/database-ssl.cjs');

const CHANNEL = 'realtime_changes';
const { DATABASE_URL, JWT_SECRET } = process.env;
if (!DATABASE_URL) throw new Error('DATABASE_URL não configurada');
if (!JWT_SECRET || JWT_SECRET.length < 32) throw new Error('JWT_SECRET deve ter ao menos 32 caracteres');

const port = Number(process.env.WS_PORT || 3001);
const allowedOrigins = new Set((process.env.WS_ALLOWED_ORIGINS || 'http://localhost:3000').split(',').map((origin) => origin.trim()));
const log = (level) => (message) => console[level](`[${new Date().toISOString()}] ${message}`);
const logger = { info: log('info'), warn: log('warn'), error: log('error') };

const pool = new Pool({ connectionString: DATABASE_URL, ssl: databaseSsl(), max: 5, connectionTimeoutMillis: 5000 });
pool.on('error', (error) => logger.error(`Conexão ociosa com o banco falhou: ${error.message}`));

const gateway = new RealtimeGateway({
  logger,
  authenticate: createSessionVerifier({
    verifyJwt: (token) => jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }),
    query: (text, params) => pool.query(text, params),
  }),
});

let listener = null;
let stopping = false;

async function listen() {
  const client = new Client({ connectionString: DATABASE_URL, ssl: databaseSsl(), keepAlive: true, connectionTimeoutMillis: 5000 });
  let lost = false;
  const retry = (reason) => {
    if (lost) return;
    lost = true;
    if (listener === client) {
      listener = null;
      gateway.closeAll();
    }
    client.end().catch(() => {});
    if (stopping) return;
    logger.warn(`Escuta do banco interrompida: ${reason}`);
    setTimeout(listen, 2000);
  };
  client.on('error', (error) => retry(error.message));
  client.on('end', () => retry('conexão encerrada'));
  client.on('notification', ({ payload }) => gateway.dispatch(payload));
  try {
    await client.connect();
    await client.query(`LISTEN ${CHANNEL}`);
    if (lost) return;
    listener = client;
    logger.info('Escutando mudanças do banco');
  } catch (error) {
    retry(error.message);
  }
}

const server = http.createServer((request, response) => {
  if (request.url !== '/health') return response.writeHead(404).end();
  response.writeHead(listener ? 200 : 503, { 'content-type': 'application/json' });
  return response.end(JSON.stringify({ status: listener ? 'ok' : 'unavailable' }));
});
const sockets = new WebSocketServer({
  server,
  maxPayload: 8 * 1024,
  verifyClient: ({ origin }) => Boolean(listener) && allowedOrigins.has(origin),
});
sockets.on('connection', (socket) => gateway.accept(socket));

const heartbeat = setInterval(() => {
  gateway.heartbeat().catch((error) => logger.error(`Verificação de sessões: ${error.message}`));
}, 30 * 1000);

server.listen(port, process.env.WS_HOST || '0.0.0.0', () => logger.info(`Gateway de tempo real na porta ${server.address().port}`));
listen();

async function shutdown() {
  stopping = true;
  clearInterval(heartbeat);
  gateway.closeAll();
  server.close();
  await listener?.end().catch(() => {});
  await pool.end();
  process.exit(0);
}
process.once('SIGTERM', shutdown);
process.once('SIGINT', shutdown);
