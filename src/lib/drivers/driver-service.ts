import { getDbPool } from '@/lib/database';
import { withTransaction } from '@/lib/transaction';

export interface DriverInput {
  name: string;
  license_number: string;
  license_type?: string;
  license_expiry?: string;
  phone?: string;
  email?: string;
  status: 'active' | 'inactive';
  notes?: string;
}

export interface Driver extends DriverInput {
  id: string;
  created_at: string;
  updated_at: string;
  assigned_vehicles: Array<{ id: string; name: string; license_plate: string }>;
}

export interface DriverAssignment {
  id: string;
  driver_id: string;
  vehicle_id: string;
  is_primary: boolean;
  start_date: string;
  end_date: string | null;
}

export class DriverError extends Error {
  constructor(message: string, readonly status: 404 | 409) {
    super(message);
  }
}

const DRIVER_COLUMNS = `d.id::text AS id, d.name, d.license_number, d.license_type,
  to_char(d.license_expiry, 'YYYY-MM-DD') AS license_expiry, d.phone, d.email, d.status, d.notes,
  to_char(d.created_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS created_at,
  to_char(d.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS"Z"') AS updated_at,
  COALESCE((
    SELECT json_agg(json_build_object('id', v.id::text, 'name', v.name, 'license_plate', v.plate) ORDER BY v.name)
    FROM driver_vehicle_assignments a JOIN vehicles v ON v.id = a.vehicle_id
    WHERE a.driver_id = d.id AND a.unassigned_at IS NULL AND (a.end_date IS NULL OR a.end_date >= CURRENT_DATE)
  ), '[]'::json) AS assigned_vehicles`;

const ASSIGNMENT_COLUMNS = `a.id::text AS id, a.driver_id::text AS driver_id, a.vehicle_id::text AS vehicle_id,
  a.is_primary, to_char(a.start_date, 'YYYY-MM-DD') AS start_date, to_char(a.end_date, 'YYYY-MM-DD') AS end_date`;

const values = (input: DriverInput) => [
  input.name, input.license_number, input.license_type ?? null, input.license_expiry ?? null,
  input.phone ?? null, input.email ?? null, input.status, input.notes ?? null,
];

function translateError(error: unknown): never {
  if ((error as { code?: string }).code === '23505') {
    throw new DriverError('Já existe um motorista com esta CNH', 409);
  }
  throw error;
}

export async function listDrivers(
  userId: string,
  { limit, offset, search, status }: { limit: number; offset: number; search?: string; status?: string }
): Promise<{ drivers: Driver[]; total: number }> {
  const filter = `d.user_id = $1 AND ($2::text IS NULL OR d.status = $2::text)
    AND ($3::text IS NULL OR strpos(lower(d.name), lower($3::text)) > 0 OR strpos(d.license_number, $3::text) > 0)`;
  const params = [userId, status ?? null, search || null];
  const pool = getDbPool();
  const [page, total] = await Promise.all([
    pool.query(`SELECT ${DRIVER_COLUMNS} FROM drivers d WHERE ${filter} ORDER BY d.name, d.id LIMIT $4 OFFSET $5`, [...params, limit, offset]),
    pool.query(`SELECT count(*)::int AS total FROM drivers d WHERE ${filter}`, params),
  ]);
  return { drivers: page.rows as Driver[], total: total.rows[0].total as number };
}

async function getDriver(userId: string, id: number): Promise<Driver> {
  const { rows } = await getDbPool().query(`SELECT ${DRIVER_COLUMNS} FROM drivers d WHERE d.id = $1 AND d.user_id = $2`, [id, userId]);
  if (rows.length === 0) throw new DriverError('Motorista não encontrado', 404);
  return rows[0] as Driver;
}

export async function createDriver(userId: string, input: DriverInput): Promise<Driver> {
  const { rows } = await getDbPool().query(
    `INSERT INTO drivers (name, license_number, license_type, license_expiry, phone, email, status, notes, user_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [...values(input), userId]
  ).catch(translateError);
  return getDriver(userId, rows[0].id);
}

export async function updateDriver(userId: string, id: number, input: DriverInput): Promise<Driver> {
  const { rows } = await getDbPool().query(
    `UPDATE drivers SET name = $1, license_number = $2, license_type = $3, license_expiry = $4, phone = $5,
            email = $6, status = $7, notes = $8, updated_at = now()
     WHERE id = $9 AND user_id = $10 RETURNING id`,
    [...values(input), id, userId]
  ).catch(translateError);
  if (rows.length === 0) throw new DriverError('Motorista não encontrado', 404);
  return getDriver(userId, id);
}

export async function deleteDriver(userId: string, id: number): Promise<void> {
  const { rows } = await getDbPool().query('DELETE FROM drivers WHERE id = $1 AND user_id = $2 RETURNING id', [id, userId]);
  if (rows.length === 0) throw new DriverError('Motorista não encontrado', 404);
}

type Query = (text: string, params: unknown[]) => Promise<{ rows: any[] }>;

/** Bloqueia o motorista e confere que ele e todos os veículos pertencem ao usuário. */
async function lockOwned(query: Query, userId: string, driverId: number, vehicleIds: number[]): Promise<void> {
  const driver = await query('SELECT id FROM drivers WHERE id = $1 AND user_id = $2 FOR UPDATE', [driverId, userId]);
  if (driver.rows.length === 0) throw new DriverError('Motorista não encontrado', 404);
  const owned = await query('SELECT id FROM vehicles WHERE user_id = $1 AND id = ANY($2::int[])', [userId, vehicleIds]);
  if (owned.rows.length !== vehicleIds.length) throw new DriverError('Veículo não encontrado', 404);
}

/** Define o conjunto completo de veículos do motorista; lista vazia remove todos os vínculos. */
export async function setDriverVehicles(userId: string, driverId: number, vehicleIds: number[]): Promise<Driver> {
  const ids = Array.from(new Set(vehicleIds));
  await withTransaction(async (client) => {
    await lockOwned((text, params) => client.query(text, params), userId, driverId, ids);
    await client.query(
      `UPDATE driver_vehicle_assignments SET unassigned_at = now(), end_date = GREATEST(start_date, CURRENT_DATE)
       WHERE driver_id = $1 AND unassigned_at IS NULL AND NOT (vehicle_id = ANY($2::int[]))`,
      [driverId, ids]
    );
    await client.query(
      `INSERT INTO driver_vehicle_assignments (driver_id, vehicle_id)
       SELECT $1::int, unnest($2::int[])
       ON CONFLICT (driver_id, vehicle_id) WHERE unassigned_at IS NULL
       DO UPDATE SET start_date = CURRENT_DATE, end_date = NULL WHERE driver_vehicle_assignments.end_date < CURRENT_DATE`,
      [driverId, ids]
    );
  });
  return getDriver(userId, driverId);
}

export async function assignVehicle(
  userId: string,
  input: { driver_id: number; vehicle_id: number; start_date?: string; end_date?: string; is_primary: boolean }
): Promise<DriverAssignment> {
  return withTransaction(async (client) => {
    await lockOwned((text, params) => client.query(text, params), userId, input.driver_id, [input.vehicle_id]);
    const { rows } = await client.query(
      `INSERT INTO driver_vehicle_assignments AS a (driver_id, vehicle_id, start_date, end_date, is_primary)
       VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4::date, $5)
       ON CONFLICT (driver_id, vehicle_id) WHERE unassigned_at IS NULL
       DO UPDATE SET start_date = EXCLUDED.start_date, end_date = EXCLUDED.end_date, is_primary = EXCLUDED.is_primary
       RETURNING ${ASSIGNMENT_COLUMNS}`,
      [input.driver_id, input.vehicle_id, input.start_date ?? null, input.end_date ?? null, input.is_primary]
    );
    return rows[0] as DriverAssignment;
  });
}

export async function listAssignments(
  userId: string,
  { driverId, vehicleId }: { driverId?: number; vehicleId?: number }
): Promise<DriverAssignment[]> {
  const { rows } = await getDbPool().query(
    `SELECT ${ASSIGNMENT_COLUMNS} FROM driver_vehicle_assignments a JOIN drivers d ON d.id = a.driver_id
     WHERE d.user_id = $1 AND a.unassigned_at IS NULL AND (a.end_date IS NULL OR a.end_date >= CURRENT_DATE)
       AND ($2::int IS NULL OR a.driver_id = $2::int) AND ($3::int IS NULL OR a.vehicle_id = $3::int)
     ORDER BY a.is_primary DESC, a.id`,
    [userId, driverId ?? null, vehicleId ?? null]
  );
  return rows as DriverAssignment[];
}

export async function removeAssignment(userId: string, id: number): Promise<void> {
  const { rows } = await getDbPool().query(
    `UPDATE driver_vehicle_assignments a SET unassigned_at = now(), end_date = GREATEST(a.start_date, CURRENT_DATE)
     FROM drivers d WHERE a.id = $1 AND a.driver_id = d.id AND d.user_id = $2 AND a.unassigned_at IS NULL RETURNING a.id`,
    [id, userId]
  );
  if (rows.length === 0) throw new DriverError('Vínculo não encontrado', 404);
}
