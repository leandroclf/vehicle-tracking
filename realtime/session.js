/* eslint-disable @typescript-eslint/no-require-imports */
/** Valida o JWT da aplicação e confere no banco se o usuário existe e se a senha não mudou depois da emissão. */
function createSessionVerifier({ verifyJwt, query }) {
  return async (token) => {
    let claims;
    try {
      claims = verifyJwt(token);
    } catch {
      return null;
    }
    if (typeof claims?.id !== 'string' || !claims.exp || !claims.iat) return null;
    const { rows } = await query(
      `SELECT 1 AS valid FROM users WHERE id = $1::uuid
       AND CASE WHEN $3::bigint IS NULL -- token sem \`pwd\`, emitido por versão anterior
             THEN password_changed_at IS NULL OR date_trunc('second', password_changed_at) <= to_timestamp($2) AT TIME ZONE 'UTC'
             ELSE COALESCE(floor(extract(epoch FROM password_changed_at) * 1000), 0) = $3::bigint END`,
      [claims.id, claims.iat, Number.isSafeInteger(claims.pwd) ? claims.pwd : null]
    );
    return rows.length > 0 ? { userId: claims.id, expiresAt: claims.exp * 1000 } : null;
  };
}

module.exports = { createSessionVerifier };
