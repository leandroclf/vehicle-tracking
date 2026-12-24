import { createHash, randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { withTransaction } from '@/lib/transaction';

const VALIDITY_MINUTES = 30;
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** Cria um token de uso único e invalida os anteriores do usuário. Devolve null se ele não existir. */
export async function createPasswordResetToken(userId: string, createdBy: string): Promise<{ token: string; expiresInMinutes: number } | null> {
  const token = randomBytes(32).toString('base64url');
  return withTransaction(async (client) => {
    const user = await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
    if (user.rows.length === 0) return null;
    await client.query('DELETE FROM password_reset_tokens WHERE user_id = $1 AND used_at IS NULL', [userId]);
    await client.query(
      `INSERT INTO password_reset_tokens (user_id, token_hash, created_by, expires_at)
       VALUES ($1, $2, $3, now() + $4 * interval '1 minute')`,
      [userId, hashToken(token), createdBy, VALIDITY_MINUTES]
    );
    return { token, expiresInMinutes: VALIDITY_MINUTES };
  });
}

/** Troca a senha e encerra as sessões anteriores. Devolve false para token inválido, usado ou expirado. */
export async function resetPassword(token: string, newPassword: string): Promise<boolean> {
  const passwordHash = await bcrypt.hash(newPassword, 12);
  return withTransaction(async (client) => {
    const { rows } = await client.query(
      `UPDATE password_reset_tokens SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`,
      [hashToken(token)]
    );
    if (rows.length === 0) return false;
    await client.query(
      "UPDATE users SET password_hash = $1, password_changed_at = now() AT TIME ZONE 'UTC', updated_at = now() WHERE id = $2",
      [passwordHash, rows[0].user_id]
    );
    return true;
  });
}
