/**
 * syncManager.ts — offline → online sync with retry.
 *
 * Listens for connectivity events.  When the browser comes back online it
 * uploads every unsynced IndexedDB record to the backend /api/routes/sync
 * endpoint.  Failed attempts are retried with exponential back-off.
 *
 * This module is framework-agnostic — import it from OfficerDashboard and
 * call startSyncManager() once on mount.
 */

import {
  getUnsyncedLocations,
  markLocationsSynced,
  purgeSyncedLocations,
} from "@/lib/offlineDB";

const BASE_URL = "";
const MAX_RETRY_ATTEMPTS = 5;
const RETRY_BASE_MS = 2_000;        // doubles each retry: 2 s, 4 s, 8 s …
const BATCH_SIZE = 100;             // records per HTTP call
const POLL_INTERVAL_MS = 60_000;   // re-check every 60 s even if no event

export type SyncStatus = "idle" | "syncing" | "success" | "error" | "offline";

export interface SyncState {
  status: SyncStatus;
  pendingCount: number;
  lastSyncAt: Date | null;
  lastError: string | null;
}

type SyncListener = (state: SyncState) => void;

let _listeners: SyncListener[] = [];
let _state: SyncState = {
  status: "idle",
  pendingCount: 0,
  lastSyncAt: null,
  lastError: null,
};
let _token: string | null = null;
let _dutyId: string | null = null;
let _running = false;
let _pollTimer: ReturnType<typeof setInterval> | null = null;
let _retryCount = 0;

// ── Public API ────────────────────────────────────────────────────────────────

/** Call once on mount.  Provide the JWT token and optional active duty id. */
export function startSyncManager(token: string, dutyId?: string | null): void {
  _token  = token;
  _dutyId = dutyId ?? null;

  window.addEventListener("online",  _onOnline);
  window.addEventListener("offline", _onOffline);

  // Poll even without connectivity-change events (e.g. service-worker contexts)
  _pollTimer = setInterval(_conditionalSync, POLL_INTERVAL_MS);

  _conditionalSync();
}

/** Call on unmount to remove event listeners. */
export function stopSyncManager(): void {
  window.removeEventListener("online",  _onOnline);
  window.removeEventListener("offline", _onOffline);
  if (_pollTimer) { clearInterval(_pollTimer); _pollTimer = null; }
}

/** Update token (e.g. after token refresh). */
export function setSyncToken(token: string): void { _token = token; }

/** Update active duty id. */
export function setSyncDutyId(dutyId: string | null): void { _dutyId = dutyId; }

/** Subscribe to sync state changes (call from React via useEffect). */
export function onSyncStateChange(listener: SyncListener): () => void {
  _listeners.push(listener);
  listener(_state);                  // immediately emit current state
  return () => { _listeners = _listeners.filter((l) => l !== listener); };
}

// ── Internal ──────────────────────────────────────────────────────────────────

function _emit(patch: Partial<SyncState>): void {
  _state = { ..._state, ...patch };
  _listeners.forEach((l) => l(_state));
}

function _onOnline(): void {
  _retryCount = 0;
  _conditionalSync();
}

function _onOffline(): void {
  _emit({ status: "offline" });
}

async function _conditionalSync(): Promise<void> {
  if (!navigator.onLine)  { _emit({ status: "offline" }); return; }
  if (_running || !_token) return;
  const pending = await getUnsyncedLocations();
  if (pending.length === 0) {
    _emit({ status: "idle", pendingCount: 0 });
    return;
  }
  _emit({ pendingCount: pending.length });
  await _syncWithRetry();
}

async function _syncWithRetry(): Promise<void> {
  if (_running) return;
  _running = true;
  _emit({ status: "syncing" });

  try {
    const allPending = await getUnsyncedLocations();
    if (allPending.length === 0) { _emit({ status: "idle" }); return; }

    // Upload in batches to avoid payload limits
    for (let offset = 0; offset < allPending.length; offset += BATCH_SIZE) {
      const batch = allPending.slice(offset, offset + BATCH_SIZE);

      const body = {
        duty_id:   _dutyId,
        device_id: _getDeviceId(),
        locations: batch.map((r) => ({
          latitude:           r.latitude,
          longitude:          r.longitude,
          accuracy:           r.accuracy,
          speed:              r.speed,
          heading:            r.heading,
          timestamp:          r.timestamp,
          inside_geofence:    r.insideGeofence,
          route_deviation:    r.routeDeviation,
          distance_from_route: r.distanceFromRoute,
        })),
      };

      const res = await fetch(`${BASE_URL}/api/routes/sync`, {
        method:  "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization:  `Bearer ${_token}`,
        },
        body: JSON.stringify(body),
      });

      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const ids = batch.map((r) => r.id!).filter(Boolean);
      await markLocationsSynced(ids);
    }

    // Clean up old synced records
    await purgeSyncedLocations();

    _retryCount = 0;
    _emit({ status: "success", pendingCount: 0, lastSyncAt: new Date(), lastError: null });
  } catch (err: any) {
    _retryCount++;
    const delay = RETRY_BASE_MS * 2 ** Math.min(_retryCount - 1, MAX_RETRY_ATTEMPTS - 1);
    _emit({ status: "error", lastError: err?.message ?? "Sync failed" });

    if (_retryCount < MAX_RETRY_ATTEMPTS) {
      setTimeout(_syncWithRetry, delay);
    }
  } finally {
    _running = false;
  }
}

/** Stable per-browser device fingerprint stored in localStorage. */
function _getDeviceId(): string {
  const KEY = "bandobusth_device_id";
  let id = localStorage.getItem(KEY);
  if (!id) {
    id = `web-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
    localStorage.setItem(KEY, id);
  }
  return id;
}
