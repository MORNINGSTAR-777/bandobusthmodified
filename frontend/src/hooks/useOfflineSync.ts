/**
 * useOfflineSync — 5-step sequential sync when coming back online.
 *
 * Step 1: Sync location_queue → POST /api/officer/location-update
 * Step 2: Sync device_status_queue → POST /api/officer/device-status
 * Step 3: Sync violations_queue → POST /api/officer/offline-violations (batch)
 * Step 4: Cleanup synced records from IndexedDB
 * Step 5: Refresh duty cache from GET /api/officer/me
 */
import { useState, useCallback } from "react";
import {
  getUnsynced,
  markSynced,
  clearSynced,
  saveDutyCache,
  type OfflineLocation,
  type OfflineDeviceStatus,
  type OfflineViolation,
} from "@/utils/offlineDB";
import { useAuthStore } from "@/store/auth";

const BASE_URL = "";

export interface SyncState {
  syncing: boolean;
  remaining: number;
  lastSyncedCount: number;
  error: string | null;
}

export function useOfflineSync() {
  const [state, setState] = useState<SyncState>({
    syncing: false,
    remaining: 0,
    lastSyncedCount: 0,
    error: null,
  });
  const token = useAuthStore((s) => s.token);

  const syncOfflineQueue = useCallback(async (): Promise<void> => {
    if (!token) return;
    setState((s) => ({ ...s, syncing: true, error: null }));

    const headers = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    };

    let totalSynced = 0;

    try {
      // ── Step 1: location_queue ──────────────────────────────────────────
      const locations = await getUnsynced<OfflineLocation>("offline_location_queue");
      for (const loc of locations) {
        try {
          setState((s) => ({ ...s, remaining: s.remaining + 1 }));
          const res = await fetch(`${BASE_URL}/api/officer/location-update`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              latitude: loc.latitude,
              longitude: loc.longitude,
              accuracy: loc.accuracy,
              offline_timestamp: loc.timestamp,
            }),
          });
          if (res.ok || res.status === 201) {
            if (loc.id !== undefined) await markSynced("offline_location_queue", loc.id);
            totalSynced++;
            setState((s) => ({ ...s, remaining: Math.max(0, s.remaining - 1) }));
          } else {
            // Stop on failure, retry on next reconnect
            throw new Error(`location-update failed: ${res.status}`);
          }
        } catch (err) {
          setState((s) => ({ ...s, error: String(err), syncing: false }));
          return;
        }
      }

      // ── Step 2: device_status_queue ─────────────────────────────────────
      const statuses = await getUnsynced<OfflineDeviceStatus>("offline_device_status_queue");
      for (const ds of statuses) {
        try {
          const res = await fetch(`${BASE_URL}/api/officer/device-status`, {
            method: "POST",
            headers,
            body: JSON.stringify({
              gps_enabled: ds.gps_enabled,
              network_type: ds.network_type,
              battery_level: ds.battery_level,
              offline_timestamp: ds.timestamp,
            }),
          });
          if (res.ok) {
            if (ds.id !== undefined) await markSynced("offline_device_status_queue", ds.id);
            totalSynced++;
          }
        } catch {
          // Non-blocking — continue
        }
      }

      // ── Step 3: violations_queue (batch, max 500) ────────────────────────
      const violations = await getUnsynced<OfflineViolation>("offline_violations_queue");
      if (violations.length > 0) {
        const batch = violations.slice(0, 500).map((v) => ({
          duty_id: v.duty_id,
          violation_type: v.violation_type,
          timestamp: v.timestamp,
        }));
        try {
          const res = await fetch(`${BASE_URL}/api/officer/offline-violations`, {
            method: "POST",
            headers,
            body: JSON.stringify(batch),
          });
          if (res.ok) {
            for (const v of violations.slice(0, 500)) {
              if (v.id !== undefined) await markSynced("offline_violations_queue", v.id);
              totalSynced++;
            }
          }
        } catch {
          // Non-blocking
        }
      }

      // ── Step 4: Cleanup synced records ───────────────────────────────────
      await clearSynced("offline_location_queue");
      await clearSynced("offline_device_status_queue");
      await clearSynced("offline_violations_queue");

      // ── Step 5: Refresh duty cache ────────────────────────────────────────
      try {
        const meRes = await fetch(`${BASE_URL}/api/officer/me`, { headers });
        if (meRes.ok) {
          const data = await meRes.json();
          if (data.duty) {
            await saveDutyCache({
              duty_id: data.duty.duty_id,
              latitude: data.duty.latitude,
              longitude: data.duty.longitude,
              geofence_radius_m: data.duty.geofence_radius_m,
              duty_start: data.duty.duty_start,
              duty_end: data.duty.duty_end,
              location_name: data.duty.location_name,
              si_group_id: data.duty.si_group_id,
              event_name: data.duty.event_name || "",
              supervisor_name: data.supervisor_name || "",
              cached_at: new Date().toISOString(),
            });
          }
        }
      } catch {
        // Non-blocking
      }

      setState({ syncing: false, remaining: 0, lastSyncedCount: totalSynced, error: null });
    } catch (err) {
      setState((s) => ({ ...s, syncing: false, error: String(err) }));
    }
  }, [token]);

  return { ...state, syncOfflineQueue };
}
