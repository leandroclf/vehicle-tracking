import { analyticsFiltersSchema, ignoredFilters, pendingAlerts, splitThresholds, toScope } from '../analytics-filters';

describe('analyticsFiltersSchema', () => {
  it('sem veículos, vale a frota inteira', () => {
    expect(toScope(analyticsFiltersSchema.parse({}))).toEqual({ vehicleIds: [], from: undefined, to: undefined });
  });

  it('aceita o formato histórico, aplica período e veículos e aponta o que ignora', () => {
    const filters = analyticsFiltersSchema.parse({
      dateRange: { start: '2026-01-01', end: '2026-01-02T03:00:00-03:00', preset: 'week' }, vehicles: ['7'], drivers: ['a'], routes: [],
    });
    expect(toScope(filters)).toEqual({ vehicleIds: [7], from: '2026-01-01T00:00:00.000Z', to: '2026-01-02T06:00:00.000Z' });
    expect(ignoredFilters(filters)).toEqual(['drivers']);
  });

  it('aceita os nomes antigos da exportação', () => {
    const filters = analyticsFiltersSchema.parse({ vehicleIds: ['7'], driverIds: ['a'], regions: ['b'] });
    expect(toScope(filters).vehicleIds).toEqual([7]);
    expect(ignoredFilters(filters)).toEqual(['driverIds', 'regions']);
  });

  it('data final sem hora inclui o dia inteiro', () => {
    expect(toScope(analyticsFiltersSchema.parse({ dateRange: { end: '2026-01-02' } })).to).toBe('2026-01-02T23:59:59.999Z');
  });

  it('recusa data inválida', () => {
    expect(analyticsFiltersSchema.safeParse({ dateRange: { start: 'ontem' } }).success).toBe(false);
  });

  it('recusa identificador que não cabe na coluna', () => {
    for (const id of ['x', 0, 1.5, 2147483648]) expect(analyticsFiltersSchema.safeParse({ vehicles: [id] }).success).toBe(false);
  });
});

describe('pendingAlerts', () => {
  const alerts = [
    { id: 1, vehicleId: 1, acknowledged: false, timestamp: '2026-01-01T10:00:00Z' },
    { id: 2, vehicleId: 2, acknowledged: false, timestamp: '2026-01-01T12:00:00Z' },
    { id: 3, vehicleId: 1, acknowledged: true, timestamp: '2026-01-01T13:00:00Z' },
  ];

  it('lista só os não lidos, do mais recente ao mais antigo', () => {
    expect(pendingAlerts(alerts, []).map(({ id }) => id)).toEqual([2, 1]);
  });

  it('respeita os veículos escolhidos', () => {
    expect(pendingAlerts(alerts, [1]).map(({ id }) => id)).toEqual([1]);
  });
});

describe('splitThresholds', () => {
  it('separa os limites avaliados dos que não têm regra ou vieram zerados', () => {
    expect(splitThresholds({ maxSpeed: 80, minFuelLevel: 0, maxIdleTime: 5 })).toEqual({ evaluated: ['maxSpeed'], notEvaluated: ['minFuelLevel', 'maxIdleTime'] });
    expect(splitThresholds({})).toEqual({ evaluated: [], notEvaluated: [] });
  });
});
