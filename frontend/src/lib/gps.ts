/**
 * gps.ts — Unified GPS abstraction
 *
 * On Android APK (Capacitor native) → @capacitor/geolocation (native GPS,
 *   works in background with ACCESS_BACKGROUND_LOCATION permission)
 * On web / PWA                       → navigator.geolocation
 *
 * @capacitor/core and @capacitor/geolocation both have proper Vite-compatible
 * exports and can be statically imported without any bundling issues.
 */
import { Capacitor } from "@capacitor/core";
import { Geolocation } from "@capacitor/geolocation";

// ── Foreground position ───────────────────────────────────────────────────────

/**
 * Async replacement for navigator.geolocation.getCurrentPosition.
 * Returns a GeolocationPosition-shaped object so existing handlers work as-is.
 */
export async function getPosition(opts?: {
  highAccuracy?: boolean;
  maxAge?: number;
  timeout?: number;
}): Promise<GeolocationPosition> {
  const highAccuracy = opts?.highAccuracy ?? true;
  const maxAge = opts?.maxAge ?? 10_000;
  const timeout = opts?.timeout ?? 10_000;

  if (Capacitor.isNativePlatform()) {
    try { await Geolocation.requestPermissions(); } catch { /* ignore */ }
    const raw = await Geolocation.getCurrentPosition({
      enableHighAccuracy: highAccuracy,
      timeout,
      maximumAge: maxAge,
    });
    return toGeolocationPosition(raw);
  }

  // Web fallback
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject({ code: 2, message: "Geolocation not available" });
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: highAccuracy,
      timeout,
      maximumAge: maxAge,
    });
  });
}

// ── Continuous / background tracking ─────────────────────────────────────────

/**
 * Start continuous GPS tracking.
 *
 * On Android APK: uses @capacitor/geolocation watchPosition (native GPS,
 * continues in background when ACCESS_BACKGROUND_LOCATION is granted).
 *
 * On web/PWA: falls back to navigator.geolocation.watchPosition.
 *
 * Returns a cleanup function — call it on checkout / component unmount.
 */
export async function startBackgroundTracking(
  onPos: (pos: GeolocationPosition) => void,
  onErr?: (err: any) => void,
  opts?: { distanceFilter?: number },
): Promise<() => void> {
  if (Capacitor.isNativePlatform()) {
    try { await Geolocation.requestPermissions(); } catch { /* ignore */ }
    const watchId = await Geolocation.watchPosition(
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 5_000 },
      (pos, err) => {
        if (err) { onErr?.(err); return; }
        if (pos) onPos(toGeolocationPosition(pos));
      },
    );
    return () => {
      try { Geolocation.clearWatch({ id: watchId }); } catch { /* ignore */ }
    };
  }

  // Web fallback
  if (!navigator.geolocation) return () => {};
  const wid = navigator.geolocation.watchPosition(
    onPos,
    (err) => onErr?.(err),
    { enableHighAccuracy: true, maximumAge: 10_000, timeout: 15_000 },
  );
  return () => navigator.geolocation.clearWatch(wid);
}

// ── GPS permission / enabled check ───────────────────────────────────────────

/**
 * Returns true if the device GPS permission is granted.
 * Uses permission APIs (instant, no need to wait for a fix).
 * On Android: Capacitor Geolocation.checkPermissions()
 * On web: navigator.permissions API
 */
export async function checkGpsEnabled(): Promise<boolean> {
  if (Capacitor.isNativePlatform()) {
    try {
      const status = await Geolocation.checkPermissions();
      return status.location === "granted" || status.coarseLocation === "granted";
    } catch {
      return false;
    }
  }
  // Web fallback — use Permissions API if available
  try {
    if ("permissions" in navigator) {
      const perm = await (navigator as any).permissions.query({ name: "geolocation" });
      return perm.state === "granted";
    }
  } catch { /* ignore */ }
  return !!navigator.geolocation;
}

// ── GPS readiness check (permission + hardware) ───────────────────────────────

export type GpsStatus = "ok" | "permission_denied" | "hardware_off";

/**
 * Full check: permission state + whether GPS hardware is turned on.
 *
 * Returns:
 *  "ok"               — permission granted AND hardware is on
 *  "permission_denied"— user denied location permission
 *  "hardware_off"     — permission OK but GPS/Location disabled in Android settings
 */
export async function checkGpsReady(): Promise<GpsStatus> {
  if (Capacitor.isNativePlatform()) {
    // 1. Check / request permission
    let perms;
    try {
      perms = await Geolocation.checkPermissions();
    } catch {
      return "permission_denied";
    }
    if (perms.location === "denied") return "permission_denied";
    if (perms.location === "prompt" || perms.location === "prompt-with-rationale") {
      try {
        const result = await Geolocation.requestPermissions();
        if (result.location === "denied") return "permission_denied";
      } catch {
        return "permission_denied";
      }
    }
    // 2. Permission granted — verify hardware is on with a quick fix attempt
    try {
      await Geolocation.getCurrentPosition({
        enableHighAccuracy: false,
        timeout: 4_000,
        maximumAge: 30_000,
      });
      return "ok";
    } catch (err: any) {
      // code 2 = POSITION_UNAVAILABLE = GPS hardware disabled
      if (err?.code === 2) return "hardware_off";
      // code 3 = TIMEOUT — hardware is on but fix is slow, treat as ok
      return "ok";
    }
  }

  // Web fallback
  try {
    if ("permissions" in navigator) {
      const perm = await (navigator as any).permissions.query({ name: "geolocation" });
      if (perm.state === "denied") return "permission_denied";
    }
  } catch { /* ignore */ }
  return "ok";
}

/**
 * Open Android Location Settings so the user can enable GPS.
 * Falls back to a browser alert on web.
 */
export function openGpsSettings(): void {
  if (Capacitor.isNativePlatform()) {
    // Android deep-link to Location Source Settings
    window.open(
      "intent:#Intent;action=android.settings.LOCATION_SOURCE_SETTINGS;end",
      "_system",
    );
  } else {
    alert("Please enable Location access in your browser / device settings.");
  }
}

// ── Helper ────────────────────────────────────────────────────────────────────

function toGeolocationPosition(raw: any): GeolocationPosition {
  const c = raw.coords ?? raw;
  return {
    coords: {
      latitude: c.latitude,
      longitude: c.longitude,
      accuracy: c.accuracy ?? 10,
      altitude: c.altitude ?? null,
      altitudeAccuracy: c.altitudeAccuracy ?? null,
      heading: c.heading ?? null,
      speed: c.speed ?? null,
      toJSON() { return { ...this }; },
    },
    timestamp: raw.timestamp ?? Date.now(),
    toJSON() { return { coords: this.coords, timestamp: this.timestamp }; },
  } as unknown as GeolocationPosition;
}
