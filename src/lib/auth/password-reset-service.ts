import { createHash, randomBytes } from 'crypto';
import bcrypt from 'bcryptjs';
import { getDbPool } from '@/lib/database';
import { withTransaction } from '@/lib/transaction';
import { clearLoginAttempts } from './login-rate-limit';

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
  const tokenHash = hashToken(token);
  // Recusa antes do bcrypt, que é caro; o UPDATE abaixo continua decidindo o uso único.
  const pending = await getDbPool().query(
    'SELECT id FROM password_reset_tokens WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()',
    [tokenHash]
  );
  if (pending.rows.length === 0) return false;

  const passwordHash = await bcrypt.hash(newPassword, 12);
  const email = await withTransaction(async (client): Promise<string | null> => {
    const { rows } = await client.query(
      `UPDATE password_reset_tokens SET used_at = now()
       WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now() RETURNING user_id`,
      [tokenHash]
    );
    if (rows.length === 0) return null;
    const updated = await client.query(
      "UPDATE users SET password_hash = $1, password_changed_at = date_trunc('milliseconds', now() AT TIME ZONE 'UTC'), updated_at = now() WHERE id = $2 RETURNING email",
      [passwordHash, rows[0].user_id]
    );
    return updated.rows[0].email as string;
  });
  if (email === null) return false;
  await clearLoginAttempts(email);
  return true;
}
