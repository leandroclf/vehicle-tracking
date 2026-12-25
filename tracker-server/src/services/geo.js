const EARTH_RADIUS_KM = 6371;
const radians = (degrees) => (degrees * Math.PI) / 180;

/** Distância em km entre dois pontos { lat, lng } (Haversine). */
function distanceKm(a, b) {
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(radians(a.lat)) * Math.cos(radians(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

function insidePolygon(point, vertices) {
  let inside = false;
  for (let i = 0, j = vertices.length - 1; i < vertices.length; j = i++) {
    const a = vertices[i];
    const b = vertices[j];
    const crosses = a.lat > point.lat !== b.lat > point.lat;
    if (crosses && point.lng < ((b.lng - a.lng) * (point.lat - a.lat)) / (b.lat - a.lat) + a.lng) inside = !inside;
  }
  return inside;
}

/**
 * Avalia uma linha da tabela geofences. A tela grava { center, radius } para círculo
 * e { paths } para polígono e retângulo; radius é dado em metros.
 */
function isInsideGeofence(point, geofence) {
  const { center, paths, radius } = geofence.coordinates || {};
  if (geofence.type === 'circle') {
    const meters = Number(geofence.radius ?? radius);
    return Boolean(center) && meters > 0 && distanceKm(point, center) * 1000 <= meters;
  }
  return Array.isArray(paths) && paths.length >= 3 && insidePolygon(point, paths);
}

module.exports = { distanceKm, isInsideGeofence };
