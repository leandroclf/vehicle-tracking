require('dotenv').config();
const winston = require('winston');
const { createDatabase } = require('./src/services/database');
const { TelemetryService } = require('./src/services/telemetry');
const { CommandDispatcher } = require('./src/services/commands');
const { TrackerApp } = require('./src/app');

const { env } = process;
const number = (name, fallback) => {
  const value = Number(env[name] ?? fallback);
  if (!Number.isFinite(value) || value < 0) throw new Error(`${name} deve ser um número não negativo`);
  return value;
};

const logger = winston.createLogger({
  level: env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.printf(({ level, message, timestamp }) => `[${timestamp}] ${level.toUpperCase()}: ${message}`)
  ),
  transports: [new winston.transports.Console()],
});

async function main() {
  const host = env.TRACKER_HOST || '0.0.0.0';
  const db = createDatabase(env.DATABASE_URL, logger);
  const telemetry = new TelemetryService({
    db,
    logger,
    options: {
      speedLimitKmh: number('SPEED_LIMIT_KMH', 120),
      lowBatteryPercent: number('LOW_BATTERY_PERCENT', 20),
      offlineAfterMs: number('OFFLINE_AFTER_MS', 10 * 60 * 1000),
    },
  });
  const app = new TrackerApp({
    telemetry,
    logger,
    onCommandResponse: (imei, message) => dispatcher.handleDeviceResponse(imei, message),
    healthCheck: () => db.query('SELECT 1'),
  }, { maxConnections: number('TRACKER_MAX_CONNECTIONS', 5000) });
  const dispatcher = new CommandDispatcher({ db, logger, findConnection: (imei) => app.findConnection(imei) }, {
    pollIntervalMs: number('COMMANDS_POLL_INTERVAL_MS', 5000),
    timeoutMs: number('COMMANDS_TIMEOUT_MS', 60000),
    blockMaxSpeedKmh: number('COMMANDS_BLOCK_MAX_SPEED_KMH', 20),
    maxPositionAgeMs: number('COMMANDS_MAX_POSITION_AGE_MS', 2 * 60 * 1000),
    allowRaw: env.COMMANDS_ALLOW_RAW === 'true',
    env,
  });

  await app.listen('teltonika', number('TRACKER_TCP_PORT', 5027), host);
  await app.listen('queclink', number('QUECLINK_TCP_PORT', 5029), host);
  await app.listen('concox', number('CONCOX_TCP_PORT', 5030), host);
  await app.listenHealth(number('TRACKER_HEALTH_PORT', 5080), host);

  if (env.COMMANDS_DISPATCH_ENABLED === 'true') dispatcher.start();
  else logger.info('Despacho de comandos desativado (COMMANDS_DISPATCH_ENABLED)');

  const sweep = setInterval(() => {
    telemetry.sweepOffline().catch((error) => logger.error(`Varredura de veículos sem sinal: ${error.message}`));
  }, 60 * 1000);

  const shutdown = async () => {
    clearInterval(sweep);
    dispatcher.stop();
    await app.close();
    await db.close();
    process.exit(0);
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
}

// Após um erro não tratado o estado é desconhecido: encerra e deixa o orquestrador reiniciar.
const fail = (error) => {
  logger.error(`Erro fatal: ${error?.stack || error}`);
  process.exitCode = 1;
  setTimeout(() => process.exit(1), 100);
};
process.on('uncaughtException', fail);
process.on('unhandledRejection', fail);
main().catch(fail);
