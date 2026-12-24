export interface GeoPoint {
  lat: number;
  lng: number;
}

export type LiveStatus = 'online' | 'idle' | 'offline';

export const LIVE_STATUS_LABEL: Record<LiveStatus, string> = {
  online: 'Em movimento',
  idle: 'Parado',
  offline: 'Sem sinal',
};

export function getLiveStatus(vehicle: { connection_status?: string; is_moving?: boolean }): LiveStatus {
  if (vehicle.connection_status !== 'online') return 'offline';
  return vehicle.is_moving ? 'online' : 'idle';
}

const MIN_SPAN_DEGREES = 0.01;
const MARGIN_PERCENT = 10;

/**
 * Projeta posições em porcentagem da área visível, com a mesma escala nos dois eixos,
 * norte para cima e margem fixa.
 */
export function projectFleet(points: GeoPoint[]): Array<{ x: number; y: number }> {
  if (points.length === 0) return [];
  const lats = points.map((point) => point.lat);
  const lngs = points.map((point) => point.lng);
  const center = {
    lat: (Math.min(...lats) + Math.max(...lats)) / 2,
    lng: (Math.min(...lngs) + Math.max(...lngs)) / 2,
  };
  const lngScale = Math.cos((center.lat * Math.PI) / 180);
  const span = Math.max(
    Math.max(...lats) - Math.min(...lats),
    (Math.max(...lngs) - Math.min(...lngs)) * lngScale,
    MIN_SPAN_DEGREES
  );
  const scale = (100 - 2 * MARGIN_PERCENT) / span;
  return points.map((point) => ({
    x: 50 + (point.lng - center.lng) * lngScale * scale,
    y: 50 - (point.lat - center.lat) * scale,
  }));
}

export function formatLastContact(timestamp: string | undefined, now: number = Date.now()): string {
  const at = timestamp ? Date.parse(timestamp) : NaN;
  if (Number.isNaN(at)) return 'Nunca reportou';
  const minutes = Math.floor(Math.max(0, now - at) / 60000);
  if (minutes < 1) return 'Agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `há ${hours} h` : `há ${Math.floor(hours / 24)} d`;
}
