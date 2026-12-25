import { distanceMeters, isInsideGeofence } from '../geofence-geometry';

describe('geofence-geometry', () => {
  it('mede a distância em metros', () => {
    expect(distanceMeters({ lat: 0, lng: 0 }, { lat: 0, lng: 1 })).toBeCloseTo(111195, -1);
  });

  it('usa o raio em metros no círculo', () => {
    const circle = { type: 'circle', radius: 500, coordinates: { center: { lat: -23, lng: -46 } } };
    expect(isInsideGeofence({ lat: -23.004, lng: -46 }, circle)).toBe(true);
    expect(isInsideGeofence({ lat: -23.005, lng: -46 }, circle)).toBe(false);
  });

  it('respeita a concavidade do polígono', () => {
    const paths = [[0, 0], [0, 4], [4, 4], [4, 3], [1, 3], [1, 1], [4, 1], [4, 0]].map(([lat, lng]) => ({ lat, lng }));
    const shape = { type: 'polygon', radius: null, coordinates: { paths } };
    expect(isInsideGeofence({ lat: 0.5, lng: 2 }, shape)).toBe(true);
    expect(isInsideGeofence({ lat: 2, lng: 2 }, shape)).toBe(false);
  });

  it('trata forma incompleta como fora', () => {
    expect(isInsideGeofence({ lat: 0, lng: 0 }, { type: 'circle', radius: 100, coordinates: null })).toBe(false);
  });
});
