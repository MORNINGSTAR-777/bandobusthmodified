/**
 * useLocationTracker — polls GPS every 30 seconds.
 * Online: POSTs to /api/officer/location-update, reads server-side inside/outside result.
 * Offline: writes to offline_location_queue (IndexedDB) + checks geofence locally.
 *
 * Callbacks:
 *   onInsideChange(isInside) — called every ping with server-authoritative result
 *   onConsecutiveOutside(count) — called with consecutive outside ping count (0 = back inside)
 */
import { useEffect, useRef, useCallback } from "react";
import { isInsideGeofence } from "@/utils/geofence";
import {
  enqueueLocation,
  enqueueViolation,
  getFirstDutyCache,
} from "@/utils/offlineDB";
import { useAuthStore } from "@/store/auth";

const BASE_URL = "";
const MIN_INTERVAL_MS = 10_000;   // 10 seconds
const MAX_INTERVAL_MS = 15_000;   // 15 seconds

const randomInterval = () =>
  Math.floor(Math.random() * (MAX_INTERVAL_MS - MIN_INTERVAL_MS + 1)) + MIN_INTERVAL_MS;

function getDeviceId(): string | null {
  if (typeof window === "undefined") return null; // SSR guard
  const STORAGE_KEY = "bandobust_device_id";
  let id = localStorage.getItem(STORAGE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(STORAGE_KEY, id);
  }
  return id;
}

interface TrackerOptions {
  isOnline: boolean;
  dutyId?: string | null;
  onInsideChange?: (isInside: boolean) => void;
  onConsecutiveOutside?: (count: number) => void;
}

export function useLocationTracker({
  isOnline,
  dutyId,
  onInsideChange,
  onConsecutiveOutside,
}: TrackerOptions) {
  const token = useAuthStore((s) => s.token);
  const personnelId = useAuthStore((s) => s.personnelId);
  const wasInsideRef = useRef<boolean>(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deviceId = useRef<string | null>(getDeviceId());

  const track = useCallback(async () => {
    if (!token || !personnelId || !deviceId.current) return;

    navigator.geolocation.getCurrentPosition(async (pos) => {
      const { latitude, longitude, accuracy } = pos.coords;
      const timestamp = new Date().toISOString();

      if (isOnline) {
        // Online: send to backend and use server-authoritative response
        try {
          const res = await fetch(`${BASE_URL}/api/officer/location-update`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({ latitude, longitude, accuracy, device_id: deviceId.current, last_seen: Date.now() }),
          });
          if (res.ok) {
            const data = await res.json();
            const serverInside: boolean = data.inside_geofence ?? true;
            const consecutiveOutside: number = data.consecutive_outside ?? 0;
            wasInsideRef.current = serverInside;
            onInsideChange?.(serverInside);
            onConsecutiveOutside?.(consecutiveOutside);
          }
        } catch {
          // Fall through to offline queue on network error
          await saveOffline(latitude, longitude, accuracy, timestamp);
        }
      } else {
        // Offline: compute geofence locally from duty cache
        await saveOffline(latitude, longitude, accuracy, timestamp);
      }
    });
  }, [isOnline, token, personnelId, dutyId, onInsideChange, onConsecutiveOutside]);

  async function saveOffline(
    latitude: number,
    longitude: number,
    accuracy: number,
    timestamp: string
  ) {
    const dutyCache = await getFirstDutyCache();
    if (!dutyCache || !personnelId) return;

    const inside = isInsideGeofence(
      latitude,
      longitude,
      dutyCache.latitude,
      dutyCache.longitude,
      dutyCache.geofence_radius_m
    );

    await enqueueLocation({
      personnel_id: personnelId,
      duty_id: dutyCache.duty_id,
      device_id: deviceId.current ?? undefined,
      latitude,
      longitude,
      accuracy,
      is_inside_geofence: inside,
      timestamp,
      synced: false,
    });

    // Record violation if was inside and now outside
    if (wasInsideRef.current && !inside) {
      await enqueueViolation({
        personnel_id: personnelId,
        duty_id: dutyCache.duty_id,
        violation_type: "ZONE_EXIT",
        timestamp,
        synced: false,
      });
    }

    wasInsideRef.current = inside;
    onInsideChange?.(inside);
    // In offline mode we don't have consecutive count from server, pass 0
    if (!inside) onConsecutiveOutside?.(2);  // treat offline outside as alarm
    else onConsecutiveOutside?.(0);
  }

  useEffect(() => {
    let cancelled = false;

    const schedule = async () => {
      await track();
      if (!cancelled) {
        timerRef.current = setTimeout(schedule, randomInterval());
      }
    };

    schedule(); // immediate first tick
    return () => {
      cancelled = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [track]);
}
