import { formatLastContact, getLiveStatus, projectFleet } from '../fleet-view';

describe('projectFleet', () => {
  it('mantém os veículos dentro da área, com norte para cima e leste à direita', () => {
    const [southWest, northEast] = projectFleet([
      { lat: -23.6, lng: -46.7 },
      { lat: -23.5, lng: -46.6 },
    ]);
    expect(southWest.x).toBeLessThan(northEast.x);
    expect(southWest.y).toBeGreaterThan(northEast.y);
    for (const value of [southWest.x, southWest.y, northEast.x, northEast.y]) {
      expect(value).toBeGreaterThanOrEqual(10 - 1e-9);
      expect(value).toBeLessThanOrEqual(90 + 1e-9);
    }
  });

  it('centraliza um único veículo', () => {
    expect(projectFleet([{ lat: 10, lng: 10 }])).toEqual([{ x: 50, y: 50 }]);
    expect(projectFleet([])).toEqual([]);
  });
});

describe('estado e último contato', () => {
  it('só considera movimento quando há conexão', () => {
    expect(getLiveStatus({ connection_status: 'offline', is_moving: true })).toBe('offline');
    expect(getLiveStatus({ connection_status: 'online', is_moving: false })).toBe('idle');
    expect(getLiveStatus({ connection_status: 'online', is_moving: true })).toBe('online');
  });

  it('distingue veículo que nunca reportou', () => {
    const now = Date.UTC(2026, 0, 1, 12);
    expect(formatLastContact(undefined, now)).toBe('Nunca reportou');
    expect(formatLastContact(new Date(now - 5 * 60000).toISOString(), now)).toBe('há 5 min');
    expect(formatLastContact(new Date(now - 3 * 3600000).toISOString(), now)).toBe('há 3 h');
  });
});
