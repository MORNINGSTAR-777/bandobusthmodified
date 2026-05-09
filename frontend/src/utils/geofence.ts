/**
 * Geofence utilities — Haversine formula (exact spec implementation).
 * Used by BOTH online tracker (immediate feedback) AND offline mode (sole truth).
 */

export function haversineDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000; // Earth radius in meters
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(Δφ / 2) ** 2 +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function isInsideGeofence(
  currentLat: number,
  currentLon: number,
  dutyLat: number,
  dutyLon: number,
  radiusM: number
): boolean {
  return (
    haversineDistance(currentLat, currentLon, dutyLat, dutyLon) <= radiusM
  );
}
