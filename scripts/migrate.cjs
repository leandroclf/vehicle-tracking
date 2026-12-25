// Aplica as migrações de drizzle/ na ordem do journal. Usa somente dependências de produção.
const path = require('node:path');
const { drizzle } = require('drizzle-orm/node-postgres');
const { migrate } = require('drizzle-orm/node-postgres/migrator');
const { Client } = require('pg');
const { databaseSsl } = require('./database-ssl.cjs');

// Chave arbitrária e fixa: impede duas execuções simultâneas no mesmo banco.
const LOCK_KEY = 727001;

async function main() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL não definida');
  const client = new Client({
    connectionString: process.env.DATABASE_URL,
    ssl: databaseSsl(),
    connectionTimeoutMillis: 10000,
  });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock($1)', [LOCK_KEY]);
    // Falha em vez de enfileirar as consultas da aplicação atrás de um ALTER TABLE em espera.
    await client.query("SET lock_timeout = '10s'");
    const startedAt = Date.now();
    await migrate(drizzle(client), { migrationsFolder: path.join(__dirname, '..', 'drizzle') });
    console.log(`Migrações concluídas em ${Date.now() - startedAt} ms`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('Falha ao aplicar migrações:', error);
  process.exit(1);
});
