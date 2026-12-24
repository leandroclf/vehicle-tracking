/** Em produção a conexão verifica o certificado. DATABASE_SSL=disable vale somente para rede privada. */
function databaseSsl(env = process.env) {
  if (env.DATABASE_SSL === 'disable' || env.NODE_ENV !== 'production') return false;
  return { rejectUnauthorized: true, ca: env.DATABASE_CA_CERT || undefined };
}

module.exports = { databaseSsl };
