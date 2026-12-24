/** Operações de frota contra um PostgreSQL real (openspec: fleet-operations-completeness). */
import { NextRequest } from 'next/server';
import { closePool, getDbPool } from '@/lib/database';
import { GET as configGet, PUT as configPut } from '@/app/api/analytics/dashboard/config/route';
import { POST as loginHandler } from '@/app/api/auth/login/route';
import { GET as meHandler } from '@/app/api/auth/me/route';
import { POST as registerHandler } from '@/app/api/auth/register/route';
import { PUT as resetHandler } from '@/app/api/auth/reset-password/route';
import { POST as updatePasswordHandler } from '@/app/api/auth/update-password/route';
import { POST as assignPost } from '@/app/api/drivers/assign/route';
import { DELETE as driversDelete, GET as driversGet, POST as driversPost, PUT as driversPut } from '@/app/api/drivers/route';
import { GET as geofenceCheck } from '@/app/api/geofences/check/route';
import { POST as exportPost } from '@/app/api/monitoring/export/route';
import { POST as resetLinkPost } from '@/app/api/users/[id]/reset-link/route';
import { GET as eventsGet } from '@/app/api/vehicles/[id]/events/route';
import { GET as tripsGet } from '@/app/api/vehicles/[id]/trips/route';
import { POST as vehicleCommandPost } from '@/app/api/vehicles/commands/route';

const RUN = `ops${Date.now()}`;
const PASSWORD = 'Operacoes#123';

interface Account { id: string; token: string; email: string; vehicleId: number }
let owner: Account;
let other: Account;

function request(url: string, options: { method?: string; body?: unknown; token?: string } = {}): NextRequest {
  return new NextRequest(`http://localhost${url}`, {
    method: options.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}) },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

const params = (id: string | number) => ({ params: Promise.resolve({ id: String(id) }) });

async function login(email: string, password: string): Promise<Response> {
  return loginHandler(request('/api/auth/login', { method: 'POST', body: { email, password } }));
}

async function createAccount(suffix: string): Promise<Account> {
  const email = `${RUN}-${suffix}@integration.test`;
  const response = await registerHandler(request('/api/auth/register', { method: 'POST', body: { email, password: PASSWORD, name: suffix } }));
  const { token, user } = (await response.json()) as { token: string; user: { id: string } };
  const { rows } = await getDbPool().query(
    "INSERT INTO vehicles (user_id, name, plate, type) VALUES ($1, $2, $3, 'car') RETURNING id",
    [user.id, suffix, `${suffix}${RUN}`]
  );
  return { id: user.id, token, email, vehicleId: rows[0].id };
}

beforeAll(async () => {
  owner = await createAccount('a');
  other = await createAccount('b');
});

afterAll(async () => {
  await getDbPool().query('DELETE FROM users WHERE email LIKE $1', [`${RUN}%`]);
  await closePool();
});

describe('motoristas', () => {
  const driver = { name: 'João Sá', license_number: '123456789', license_type: '', license_expiry: '', phone: '', email: '', status: 'active', notes: '' };
  let id = '';

  it('cadastra, recusa CNH repetida e isola por usuário', async () => {
    const created = await driversPost(request('/api/drivers', { method: 'POST', token: owner.token, body: driver }));
    expect(created.status).toBe(201);
    id = ((await created.json()) as { driver: { id: string } }).driver.id;
    expect((await driversPost(request('/api/drivers', { method: 'POST', token: owner.token, body: driver }))).status).toBe(409);
    const list = (await (await driversGet(request('/api/drivers', { token: other.token }))).json()) as { pagination: { total: number } };
    expect(list.pagination.total).toBe(0);
    expect((await driversPut(request('/api/drivers', { method: 'PUT', token: other.token, body: { id, ...driver } }))).status).toBe(404);
  });

  it('vincula o conjunto de veículos e recusa veículo de terceiro sem alterar vínculos', async () => {
    const assign = (vehicle_ids: number[]) => assignPost(request('/api/drivers/assign', { method: 'POST', token: owner.token, body: { driver_id: id, vehicle_ids } }));
    expect((await assign([owner.vehicleId])).status).toBe(200);
    expect((await assign([other.vehicleId])).status).toBe(404);
    const list = (await (await driversGet(request('/api/drivers', { token: owner.token }))).json()) as { drivers: Array<{ assigned_vehicles: Array<{ id: string }> }> };
    expect(list.drivers[0].assigned_vehicles.map((vehicle) => vehicle.id)).toEqual([String(owner.vehicleId)]);
  });

  it('exclui somente o próprio motorista', async () => {
    expect((await driversDelete(request(`/api/drivers?id=${id}`, { method: 'DELETE', token: other.token }))).status).toBe(404);
    expect((await driversDelete(request(`/api/drivers?id=${id}`, { method: 'DELETE', token: owner.token }))).status).toBe(200);
  });
});

describe('monitoramento', () => {
  beforeAll(async () => {
    const pool = getDbPool();
    await pool.query(
      "INSERT INTO events (vehicle_id, type, lat, lng, speed, timestamp, attributes) VALUES ($1, 'geofence_enter', -23, -46, 10, '2026-01-01 10:00:00', '{\"geofence_name\":\"=Base\"}')",
      [owner.vehicleId]
    );
    await pool.query("INSERT INTO trips (vehicle_id, start_time, distance) VALUES ($1, '2026-01-01 10:00:00', 5.5)", [owner.vehicleId]);
    await pool.query(
      "INSERT INTO geofences (user_id, name, type, coordinates, radius) VALUES ($1, 'Base', 'circle', '{\"center\":{\"lat\":-23,\"lng\":-46}}', 500)",
      [owner.id]
    );
  });

  it('consulta eventos e viagens somente do dono', async () => {
    const events = (await (await eventsGet(request('/x', { token: owner.token }), params(owner.vehicleId))).json()) as { events: Array<{ timestamp: string }> };
    expect(events.events[0].timestamp).toBe('2026-01-01T10:00:00Z');
    const trips = (await (await tripsGet(request('/x', { token: owner.token }), params(owner.vehicleId))).json()) as { trips: Array<{ distance: number }> };
    expect(trips.trips[0].distance).toBe(5.5);
    expect((await eventsGet(request('/x', { token: other.token }), params(owner.vehicleId))).status).toBe(404);
  });

  it('verifica geocerca', async () => {
    const check = async (lat: number) =>
      ((await (await geofenceCheck(request(`/api/geofences/check?vehicle_id=${owner.vehicleId}&lat=${lat}&lng=-46`, { token: owner.token }))).json()) as { inside: boolean }).inside;
    expect(await check(-23.001)).toBe(true);
    expect(await check(-23.1)).toBe(false);
  });

  it.each(['csv', 'xlsx'])('exporta %s na própria resposta', async (format) => {
    const response = await exportPost(request('/api/monitoring/export', {
      method: 'POST', token: owner.token,
      body: { vehicle_id: owner.vehicleId, start_date: '2026-01-01', end_date: '2026-01-02', format, include_events: true },
    }));
    expect(response.status).toBe(200);
    const content = Buffer.from(await response.arrayBuffer());
    if (format === 'csv') expect(content.toString()).toContain("'=Base");
    else expect(content.subarray(0, 2).toString()).toBe('PK');
  });
});

describe('comando pela rota de veículos', () => {
  const send = () => vehicleCommandPost(request('/api/vehicles/commands', { method: 'POST', token: owner.token, body: { vehicleId: owner.vehicleId, type: 'siren' } }));

  it('entra na fila do tracker', async () => {
    const response = await send();
    expect(response.status).toBe(202);
    const { command } = (await response.json()) as { command: { type: string; status: string } };
    expect(command).toMatchObject({ type: 'activate_siren', status: 'sent_to_device' });
  });

  it('é recusado quando o despachante está desligado', async () => {
    process.env.COMMANDS_DISPATCH_ENABLED = 'false';
    try {
      expect((await send()).status).toBe(503);
    } finally {
      process.env.COMMANDS_DISPATCH_ENABLED = 'true';
    }
  });
});

describe('senha', () => {
  it('troca a senha, renova o token atual e encerra o anterior', async () => {
    await new Promise((resolve) => setTimeout(resolve, 1100)); // iat tem precisão de segundos
    const response = await updatePasswordHandler(request('/api/auth/update-password', {
      method: 'POST', token: other.token, body: { currentPassword: PASSWORD, newPassword: 'Trocada#123' },
    }));
    const { token } = (await response.json()) as { token: string };
    expect((await meHandler(request('/api/auth/me', { token: other.token }))).status).toBe(401);
    expect((await meHandler(request('/api/auth/me', { token }))).status).toBe(200);
    other.token = token;
  });

  it('redefine por link de administrador, uma única vez', async () => {
    const link = () => resetLinkPost(request('/x', { method: 'POST', token: owner.token }), params(other.id));
    expect((await link()).status).toBe(403);
    await getDbPool().query("UPDATE profiles SET role_id = (SELECT id FROM roles WHERE name = 'Administrador') WHERE id = $1", [owner.id]);
    const { path } = (await (await link()).json()) as { path: string };
    const reset = () => resetHandler(request('/api/auth/reset-password', { method: 'PUT', body: { resetToken: path.split('token=')[1], newPassword: 'Redefinida#123' } }));
    expect((await reset()).status).toBe(200);
    expect((await reset()).status).toBe(400);
    expect((await login(other.email, 'Redefinida#123')).status).toBe(200);
  });

  it('bloqueia a conta após 10 falhas', async () => {
    for (let attempt = 0; attempt < 10; attempt++) expect((await login(other.email, 'errada')).status).toBe(401);
    const blocked = await login(other.email, 'Redefinida#123');
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThan(0);
  });
});

it('persiste a configuração do painel', async () => {
  const body = { layout: [], theme: 'dark' };
  expect((await configPut(request('/x', { method: 'PUT', token: owner.token, body }))).status).toBe(200);
  expect(((await (await configGet(request('/x', { token: owner.token }))).json()) as { data: unknown }).data).toEqual(body);
});
