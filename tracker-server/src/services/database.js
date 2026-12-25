const { Pool } = require('pg');

/** Em produção a conexão verifica o certificado. DATABASE_SSL=disable vale somente para rede privada. */
function databaseSsl(env = process.env) {
  if (env.DATABASE_SSL === 'disable' || env.NODE_ENV !== 'production') return false;
  return { rejectUnauthorized: true, ca: env.DATABASE_CA_CERT || undefined };
}

/** Acesso ao PostgreSQL com consultas avulsas e transações. */
function createDatabase(connectionString, logger) {
  if (!connectionString) throw new Error('DATABASE_URL não configurada');
  const pool = new Pool({ connectionString, ssl: databaseSsl(), max: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
  pool.on('error', (error) => logger.error(`Conexão ociosa com o banco falhou: ${error.message}`));

  return {
    query: (text, params) => pool.query(text, params),

    async transaction(work) {
      const client = await pool.connect();
      let failure;
      try {
        await client.query('BEGIN');
        const result = await work((text, params) => client.query(text, params));
        await client.query('COMMIT');
        return result;
      } catch (error) {
        failure = error;
        await client.query('ROLLBACK').catch(() => {});
        throw error;
      } finally {
        client.release(failure);
      }
    },

    close: () => pool.end(),
  };
}

module.exports = { createDatabase };
