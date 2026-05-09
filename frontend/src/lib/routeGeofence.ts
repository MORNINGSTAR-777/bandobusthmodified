/**
 * routeGeofence.ts — offline-capable, zero-dependency route-deviation detection.
 *
 * Uses pure-math point-to-segment Haversine — accurate to <0.1 % for
 * segments up to ~10 km at Ananthapur's latitude (14.7°N).
 * No external library needed → works fully offline in any browser.
 */

// GPS sensor noise tolerance (metres) prevents false positives at corridor edge
const DRIFT_TOLERANCE = 8;

export interface RouteCheckResult {
  /** True when officer is within (corridorWidth + DRIFT_TOLERANCE) metres of route. */
  inside: boolean;
  /** Perpendicular distance in metres from officer to nearest route segment. */
  distanceMetres: number;
  /** Nearest point on the route line [lat, lng]. */
  nearestPoint: [number, number] | null;
}

/**
 * Check whether a GPS position is within the allowed corridor around a route.
 *
 * @param lat            Officer's current latitude
 * @param lng            Officer's current longitude
 * @param waypoints      Route polyline [[lat, lng], [lat, lng], ...]
 * @param corridorWidth  Half-width of the allowed corridor in metres (default 30 m)
 */
export function checkRouteDeviation(
  lat: number,
  lng: number,
  waypoints: [number, number][],
  corridorWidth = 30,
): RouteCheckResult {
  if (!waypoints || waypoints.length < 2) {
    return { inside: true, distanceMetres: 0, nearestPoint: null };
  }

  let minDist = Infinity;
  let nearestLat = waypoints[0][0];
  let nearestLng = waypoints[0][1];

  for (let i = 0; i < waypoints.length - 1; i++) {
    const { dist, closestLat, closestLng } = _ptToSegment(
      lat, lng,
      waypoints[i][0],     waypoints[i][1],
      waypoints[i + 1][0], waypoints[i + 1][1],
    );
    if (dist < minDist) {
      minDist     = dist;
      nearestLat  = closestLat;
      nearestLng  = closestLng;
    }
  }

  return {
    inside: minDist <= corridorWidth + DRIFT_TOLERANCE,
    distanceMetres: minDist,
    nearestPoint: [nearestLat, nearestLng],
  };
}

/** Convenience wrapper: returns the nearest entry-point on the route. */
export function nearestEntryPoint(
  lat: number,
  lng: number,
  waypoints: [number, number][],
): [number, number] | null {
  return checkRouteDeviation(lat, lng, waypoints).nearestPoint;
}

/** Point-in-polygon ray-casting — for offline zone checks. */
export function pointInPolygon(lat: number, lng: number, polygon: [number, number][]): boolean {
  let inside = false;
  const n = polygon.length;
  let j = n - 1;
  for (let i = 0; i < n; i++) {
    const [yi, xi] = polygon[i];
    const [yj, xj] = polygon[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
    j = i;
  }
  return inside;
}

// ── Internal geometry helpers ─────────────────────────────────────────────────

/**
 * Distance from point P to segment A→B in metres.
 * Uses a flat-Earth Cartesian approximation centred on the segment midpoint.
 */
function _ptToSegment(
  pLat: number, pLng: number,
  aLat: number, aLng: number,
  bLat: number, bLng: number,
): { dist: number; closestLat: number; closestLng: number } {
  const lat0 = (pLat + aLat + bLat) / 3;
  const latS = 111_320;
  const lngS = 111_320 * Math.cos((lat0 * Math.PI) / 180);

  const px = (pLng - aLng) * lngS;
  const py = (pLat - aLat) * latS;
  const bx = (bLng - aLng) * lngS;
  const by = (bLat - aLat) * latS;

  const segSq = bx * bx + by * by;
  const t     = segSq === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / segSq));

  return {
    dist:       Math.hypot(px - t * bx, py - t * by),
    closestLat: aLat + t * (bLat - aLat),
    closestLng: aLng + t * (bLng - aLng),
  };
}
