const { Pool } = require('pg');

/** Acesso ao PostgreSQL com consultas avulsas e transações. */
function createDatabase(connectionString, logger) {
  if (!connectionString) throw new Error('DATABASE_URL não configurada');
  const pool = new Pool({ connectionString, max: 20, idleTimeoutMillis: 30000, connectionTimeoutMillis: 5000 });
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
