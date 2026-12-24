import { getDbPool } from '@/lib/database';

/** Papel de administrador conforme profiles.role_id. Erro de consulta nega o acesso. */
export async function isAdministrator(userId: string): Promise<boolean> {
  try {
    const { rows } = await getDbPool().query(
      "SELECT 1 AS admin FROM profiles p JOIN roles r ON r.id = p.role_id WHERE p.id = $1 AND r.name = 'Administrador'",
      [userId]
    );
    return rows.length > 0;
  } catch {
    return false;
  }
}
