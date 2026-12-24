export interface GeoPoint {
  lat: number;
  lng: number;
}

/** Linha de geofences: { center, radius } para círculo e { paths } para polígono ou retângulo; radius em metros. */
export interface GeofenceShape {
  type: string;
  radius: number | null;
  coordinates: { center?: GeoPoint; radius?: number; paths?: GeoPoint[] } | null;
}

const EARTH_RADIUS_METERS = 6371000;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

export function distanceMeters(a: GeoPoint, b: GeoPoint): number {
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function isInsideGeofence(point: GeoPoint, geofence: GeofenceShape): boolean {
  const { center, paths, radius } = geofence.coordinates ?? {};
  if (geofence.type === 'circle') {
    const meters = Number(geofence.radius ?? radius);
    return Boolean(center) && meters > 0 && distanceMeters(point, center!) <= meters;
  }
  if (!Array.isArray(paths) || paths.length < 3) return false;
  let inside = false;
  for (let i = 0, j = paths.length - 1; i < paths.length; j = i++) {
    const a = paths[i];
    const b = paths[j];
    if (a.lat > point.lat !== b.lat > point.lat && point.lng < ((b.lng - a.lng) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lng) {
      inside = !inside;
    }
  }
  return inside;
}
