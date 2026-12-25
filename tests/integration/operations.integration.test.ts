/** Operações de frota contra um PostgreSQL real (openspec: fleet-operations-completeness). */
import jwt from 'jsonwebtoken';
import { NextRequest } from 'next/server';
import { closePool, getDbPool } from '@/lib/database';
import { GET as configGet, PUT as configPut } from '@/app/api/analytics/dashboard/config/route';
import { POST as analyticsExport } from '@/app/api/analytics/export/route';
import * as metricsRoute from '@/app/api/analytics/metrics/route';
import { POST as loginHandler } from '@/app/api/auth/login/route';
import { GET as meHandler } from '@/app/api/auth/me/route';
import { POST as registerHandler } from '@/app/api/auth/register/route';
import { PUT as resetHandler } from '@/app/api/auth/reset-password/route';
import { POST as updatePasswordHandler } from '@/app/api/auth/update-password/route';
import { POST as assignPost } from '@/app/api/drivers/assign/route';
import { DELETE as driversDelete, GET as driversGet, POST as driversPost, PUT as driversPut } from '@/app/api/drivers/route';
import { GET as geofenceCheck } from '@/app/api/geofences/check/route';
import { POST as exportPost } from '@/app/api/monitoring/export/route';
import { GET as reportDownload } from '@/app/api/reports/[id]/download/route';
import { POST as customReportPost } from '@/app/api/reports/custom/route';
import { GET as reportsGet, POST as reportPost } from '@/app/api/reports/route';
import { GET as notificationsGet, PUT as notificationsPut } from '@/app/api/settings/notifications/route';
import { GET as preferencesGet, PUT as preferencesPut } from '@/app/api/settings/preferences/route';
import { POST as resetLinkPost } from '@/app/api/users/[id]/reset-link/route';
import { GET as eventsGet } from '@/app/api/vehicles/[id]/events/route';
import { GET as tripsGet } from '@/app/api/vehicles/[id]/trips/route';
import { POST as vehicleCommandPost } from '@/app/api/vehicles/commands/route';
import { GET as vehiclesGet, POST as vehiclesPost, PUT as vehiclesPut } from '@/app/api/vehicles/route';
import { createSessionVerifier } from '../../realtime/session';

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

describe('analytics', () => {
  let fleet: Account;
  let secondVehicle = 0;
  const metrics = async (token: string, filters?: unknown) => {
    const query = filters === undefined ? '' : `?filters=${encodeURIComponent(JSON.stringify(filters))}`;
    const response = await metricsRoute.GET(request(`/api/analytics/metrics${query}`, { token }));
    return { status: response.status, data: ((await response.json()) as { data?: Record<string, any> }).data };
  };

  beforeAll(async () => {
    fleet = await createAccount('c');
    const pool = getDbPool();
    const { rows } = await pool.query("INSERT INTO vehicles (user_id, name, plate, type) VALUES ($1, 'segundo', $2, 'car') RETURNING id", [fleet.id, `s${RUN}`]);
    secondVehicle = rows[0].id;
    await pool.query("INSERT INTO trips (vehicle_id, start_time, distance, max_speed) VALUES ($1, now() AT TIME ZONE 'UTC', 10, 50), ($2, now() AT TIME ZONE 'UTC', 30, 100)", [fleet.vehicleId, secondVehicle]);
    await pool.query("INSERT INTO trips (vehicle_id, start_time, distance) VALUES ($1, '2026-01-01 10:00:00', 5.5)", [fleet.vehicleId]);
    await pool.query("INSERT INTO alerts (vehicle_id, type, title) VALUES ($1, 'speed', 'x'), ($2, 'speed', 'x'), ($2, 'geofence', 'x')", [fleet.vehicleId, secondVehicle]);
  });

  it('aplica o filtro de veículo em frota, uso e segurança', async () => {
    const all = await metrics(fleet.token);
    expect([all.data!.fleet.totalVehicles.value, all.data!.fleet.totalDistance.value, all.data!.security.speedingViolations.value]).toEqual([2, 40, 2]);
    const { data } = await metrics(fleet.token, { vehicles: [secondVehicle] });
    expect([data!.fleet.totalVehicles.value, data!.fleet.totalDistance.value]).toEqual([1, 30]);
    expect([data!.security.speedingViolations.value, data!.security.geofenceViolations.value]).toEqual([1, 1]);
    expect(data!.usage.dailyActiveVehicles.data.at(-1).value).toBe(1);
    expect(data!.usage.speedDistribution.values).toEqual([0, 0, 0, 1, 0]);
  });

  it('não expõe veículo de outro usuário mesmo com o identificador no filtro', async () => {
    const { data } = await metrics(other.token, { vehicles: [secondVehicle] });
    expect([data!.fleet.totalVehicles.value, data!.fleet.totalDistance.value, data!.security.speedingViolations.value]).toEqual([0, 0, 0]);
  });

  it('exporta somente os veículos do filtro', async () => {
    const response = await analyticsExport(request('/api/analytics/export', {
      method: 'POST', token: fleet.token, body: { type: 'analytics', format: 'json', filters: { vehicles: [secondVehicle] } },
    }));
    const { data } = (await response.json()) as { data: { downloadUrl: string } };
    const file = JSON.parse(Buffer.from(data.downloadUrl.split(',')[1], 'base64').toString());
    expect(file.metrics.fleet.totalDistance.value).toBe(30);
  });

  it('aplica o período e aponta filtros ignorados', async () => {
    const query = encodeURIComponent(JSON.stringify({ dateRange: { start: '2026-01-01T00:00:00Z', end: '2026-01-02T00:00:00Z' }, vehicles: [String(fleet.vehicleId)], drivers: ['x'], routes: [] }));
    const body = (await (await metricsRoute.GET(request(`/api/analytics/metrics?filters=${query}`, { token: fleet.token }))).json()) as { data: Record<string, any>; ignoredFilters: string[]; unavailable: string[] };
    expect(body.data.security.speedingViolations.value).toBe(0);
    expect(body.data.usage.weeklyDistance.data.map(({ value }: { value: number }) => value)).toEqual([5.5]);
    expect(body.ignoredFilters).toEqual(['drivers']);
    expect(body.unavailable).toEqual(['insights']);
  });

  it('verifica limites com as leituras recebidas e informa o que não avaliou', async () => {
    const pool = getDbPool();
    await pool.query(
      `INSERT INTO events (vehicle_id, type, lat, lng, speed, created_at) VALUES
       ($1, 'location_update', -23, -46, 95, now()), ($1, 'location_update', -23, -46, 70, now()),
       ($1, 'location_update', -23, -46, 120, now() - interval '6 minutes'), ($2, 'location_update', -23, -46, 130, now())`,
      [fleet.vehicleId, other.vehicleId]
    );
    await pool.query(
      'INSERT INTO vehicle_status (vehicle_id, fuel_level) VALUES ($1, 8), ($2, 5) ON CONFLICT (vehicle_id) DO UPDATE SET fuel_level = EXCLUDED.fuel_level',
      [fleet.vehicleId, other.vehicleId]
    );
    const check = async (body: unknown) => metricsRoute.POST(request('/api/analytics/metrics', { method: 'POST', token: fleet.token, body }));
    const result = (await (await check({ thresholds: { maxSpeed: 80, minFuelLevel: 15, maxIdleTime: 5 } })).json()) as Record<string, any>;
    expect(result.data.alerts.map(({ metric, currentValue }: { metric: string; currentValue: number }) => [metric, currentValue])).toEqual([['speed', 95], ['fuel_level', 8]]);
    expect(result.evaluated).toEqual({ maxSpeed: { vehiclesWithData: 1, vehicles: 2 }, minFuelLevel: { vehiclesWithData: 1, vehicles: 2 } });
    expect(result.notEvaluated).toEqual(['maxIdleTime']);
    expect(await (await check({})).json()).toMatchObject({ data: { alerts: [] }, evaluated: {} });
    expect(await (await check({ thresholds: null })).json()).toMatchObject({ data: { alerts: [] }, evaluated: {} });
    expect((await check({ thresholds: { maxSpeed: 'x' } })).status).toBe(400);
  });
});

describe('relatórios', () => {
  const day = { startDate: '2026-01-01', endDate: '2026-01-01' };
  const create = async (body: Record<string, unknown>, handler: (request: NextRequest) => Promise<Response> = reportPost) => {
    const response = await handler(request('/api/reports', { method: 'POST', token: owner.token, body: { ...day, vehicleIds: [String(owner.vehicleId)], ...body } }));
    return { status: response.status, id: response.status === 201 ? ((await response.json()) as { report: { id: string } }).report.id : '' };
  };
  const download = (id: string, format: string, token = owner.token) => reportDownload(request(`/x?format=${format}`, { token }), params(id));
  const csv = async (id: string) => (await (await download(id, 'csv')).text()).split('\r\n');

  it('inclui o último dia do período e mostra as colunas do tipo pedido', async () => {
    const [header, row] = await csv((await create({ reportType: 'geofence' })).id);
    expect(header).toContain('Entradas em geocerca');
    expect(row).toMatch(/,1,0$/);
    expect((await csv((await create({ reportType: 'mileage' })).id))[1]).toContain('5.5');
  });

  it('entrega o arquivo no formato pedido e só ao dono', async () => {
    const { id } = await create({ reportType: 'movement' });
    const start = async (format: string) => Buffer.from(await (await download(id, format)).arrayBuffer()).subarray(0, 4).toString('latin1');
    expect(await start('pdf')).toBe('%PDF');
    expect(await start('excel')).toMatch(/^PK/);
    expect((await download(id, 'pdf', other.token)).status).toBe(404);
    expect((await download(id, 'docx')).status).toBe(400);
  });

  it('aplica campos e filtros do relatório customizado', async () => {
    const custom = (customFilters: unknown[]) => create({ title: 'Meu', customFields: ['timestamp', 'speed'], customFilters }, customReportPost);
    const found = await csv((await custom([{ field: 'speed', operator: 'gt', value: 5 }])).id);
    expect(found[0]).toMatch(/Veículo,Data\/hora \(UTC\),Velocidade \(km\/h\)$/);
    expect(found[1]).toContain('2026-01-01T10:00:00Z,10');
    expect((await csv((await custom([{ field: 'speed', operator: 'gt', value: 50 }])).id))[1]).toBe('');
    expect((await custom([])).status).toBe(201);
    expect((await custom([{ field: 'rpm', operator: 'gt', value: 1 }])).status).toBe(400);
    expect((await custom([{ field: 'speed', operator: 'contains', value: 'x' }])).status).toBe(400);
  });

  it('recusa tipo sem dados de origem', async () => {
    expect((await create({ reportType: 'consumption' })).status).toBe(400);
  });
});

it('guarda idioma e unidade junto das preferências', async () => {
  const save = await preferencesPut(request('/x', { method: 'PUT', token: owner.token, body: { theme: 'dark', language: 'es', distance_unit: 'mi' } }));
  expect(save.status).toBe(200);
  const { data } = (await (await preferencesGet(request('/x', { token: owner.token }))).json()) as { data: { preferences: unknown } };
  expect(data.preferences).toMatchObject({ theme: 'dark', language: 'es', distance_unit: 'mi' });
});

it('completa preferências parciais e aceita primeiras gravações simultâneas', async () => {
  const put = (handler: (request: NextRequest) => Promise<Response>, body: unknown) => handler(request('/x', { method: 'PUT', token: other.token, body }));
  await getDbPool().query('DELETE FROM user_settings WHERE user_id = $1', [other.id]);
  expect((await put(notificationsPut, { notification_types: ['bateria'] })).status).toBe(200);
  const { data } = (await (await preferencesGet(request('/x', { token: other.token }))).json()) as { data: { preferences: unknown } };
  expect(data.preferences).toMatchObject({ theme: 'system', map_settings: { default_zoom: 13, style: 'standard' } });

  await getDbPool().query('DELETE FROM user_settings WHERE user_id = $1', [other.id]);
  const saved = await Promise.all([put(preferencesPut, { theme: 'dark' }), put(notificationsPut, { notification_types: ['bateria'] }), put(preferencesPut, { theme: 'dark' })]);
  expect(saved.map(({ status }) => status)).toEqual([200, 200, 200]);
  const { settings } = (await (await notificationsGet(request('/x', { token: other.token }))).json()) as { settings: { notifications: unknown } };
  expect(settings.notifications).toMatchObject({ notification_types: ['bateria'], time_threshold: 15 });
});

it('lista relatório antigo com formato que o download aceita', async () => {
  await getDbPool().query("INSERT INTO reports (user_id, title, type, status, params, content) VALUES ($1, 'Antigo', 'mileage', 'completed', $2, $3)", [
    owner.id, { start_date: '2026-01-01', end_date: '2026-01-02', vehicle_ids: [], format: 'XLSX', custom_filters: {} }, { vehicles: [], totals: {} },
  ]);
  const { reports } = (await (await reportsGet(request('/api/reports?limit=1', { token: owner.token }))).json()) as { reports: Array<{ id: string; format: string }> };
  expect(reports[0].format).toBe('excel');
  expect((await reportDownload(request('/x?format=excel', { token: owner.token }), params(reports[0].id))).status).toBe(200);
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

describe('cadastro de veículo', () => {
  const imei = String(Date.now()).padStart(15, '3');
  const save = (method: 'POST' | 'PUT', body: Record<string, unknown>, token = owner.token) =>
    (method === 'POST' ? vehiclesPost : vehiclesPut)(request('/api/vehicles', { method, token, body }));
  let id = 0;

  it('grava tipo e IMEI informados', async () => {
    const created = await save('POST', { name: 'Caminhão', licensePlate: `T${RUN}`, type: 'truck', deviceId: imei });
    expect(created.status).toBe(201);
    const vehicle = (await created.json()) as { id: number; type: string; deviceImei: string };
    id = vehicle.id;
    expect(vehicle).toMatchObject({ type: 'truck', deviceImei: imei });
  });

  it('altera só o que foi enviado e desvincula o rastreador com IMEI vazio', async () => {
    expect(await (await save('PUT', { id: String(id), type: 'van' })).json()).toMatchObject({ type: 'van', deviceImei: imei, name: 'Caminhão' });
    expect(await (await save('PUT', { id: String(id), deviceId: '' })).json()).toMatchObject({ type: 'van', deviceImei: null });
  });

  it('aceita vários veículos sem rastreador', async () => {
    expect((await save('POST', { name: 'Sem rastreador', licensePlate: `U${RUN}`, deviceId: '' })).status).toBe(201);
  });

  it('limpa o ano', async () => {
    expect(await (await save('PUT', { id: String(id), year: 2024 })).json()).toMatchObject({ year: '2024' });
    expect(await (await save('PUT', { id: String(id), year: null })).json()).toMatchObject({ year: null });
  });

  it.each([{ type: 'nave' }, { deviceId: '123' }, { status: 'x' }, { vin: 'sem coluna' }])('recusa %j', async (invalid) => {
    expect((await save('PUT', { id: String(id), ...invalid })).status).toBe(400);
  });

  it('não altera veículo de terceiro', async () => {
    expect((await save('PUT', { id: String(id), type: 'car' }, other.token)).status).toBe(404);
    const { vehicles } = (await (await vehiclesGet(request('/api/vehicles', { token: owner.token }))).json()) as { vehicles: Array<{ id: number; type: string }> };
    expect(vehicles.find((vehicle) => vehicle.id === id)?.type).toBe('van');
  });
});

/** Mesmo token, com emissão a `offset` segundos da última troca de senha; legacy omite a versão da senha. */
async function reissuedAtChange(token: string, userId: string, offset = 0, legacy = false): Promise<string> {
  const { rows } = await getDbPool().query('SELECT floor(extract(epoch FROM password_changed_at))::int AS at FROM users WHERE id = $1', [userId]);
  const payload: jwt.JwtPayload = { ...(jwt.decode(token) as jwt.JwtPayload), iat: rows[0].at + offset };
  if (legacy) delete payload.pwd;
  return jwt.sign(payload, process.env.JWT_SECRET!);
}

const realtimeSession = createSessionVerifier({
  verifyJwt: (token: string) => jwt.verify(token, process.env.JWT_SECRET!),
  query: (text: string, values: unknown[]) => getDbPool().query(text, values),
});

/** Situação do token na API e no gateway de tempo real. */
async function accepted(token: string): Promise<boolean[]> {
  return [(await meHandler(request('/api/auth/me', { token }))).status === 200, (await realtimeSession(token)) !== null];
}

describe('senha', () => {
  it('troca a senha, renova o token atual e encerra o anterior', async () => {
    expect(await accepted(other.token)).toEqual([true, true]);
    const response = await updatePasswordHandler(request('/api/auth/update-password', {
      method: 'POST', token: other.token, body: { currentPassword: PASSWORD, newPassword: 'Trocada#123' },
    }));
    const { token } = (await response.json()) as { token: string };
    expect(await accepted(await reissuedAtChange(other.token, other.id))).toEqual([false, false]);
    expect(await accepted(token)).toEqual([true, true]);
    expect(await accepted(await reissuedAtChange(token, other.id, -5, true))).toEqual([false, false]);
    expect(await accepted(await reissuedAtChange(token, other.id, 5, true))).toEqual([true, true]);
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
    expect(await accepted(await reissuedAtChange(other.token, other.id))).toEqual([false, false]);
    const { token } = (await (await login(other.email, 'Redefinida#123')).json()) as { token: string };
    expect(await accepted(token)).toEqual([true, true]);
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
