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
       AND (password_changed_at IS NULL OR date_trunc('second', password_changed_at) <= to_timestamp($2) AT TIME ZONE 'UTC')`,
      [claims.id, claims.iat]
    );
    return rows.length > 0 ? { userId: claims.id, expiresAt: claims.exp * 1000 } : null;
  };
}

module.exports = { createSessionVerifier };
