/**
 * IndexedDB wrapper using idb library.
 * DB name: bandobust_offline  Version: 1
 *
 * Stores:
 *   offline_location_queue      — GPS pings pending sync
 *   offline_device_status_queue — device status pending sync
 *   offline_violations_queue    — violations pending sync
 *   offline_duty_cache          — active duty (keyPath: duty_id)
 */
import { openDB, type IDBPDatabase } from "idb";

const DB_NAME = "bandobust_offline";
const DB_VERSION = 1;

export interface OfflineLocation {
  id?: number;
  personnel_id: string;
  duty_id: string;
  device_id?: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  is_inside_geofence: boolean;
  timestamp: string; // ISO string
  synced: boolean;
}

export interface OfflineDeviceStatus {
  id?: number;
  personnel_id: string;
  gps_enabled: boolean;
  network_type: string;
  battery_level: number;
  timestamp: string; // ISO string
  synced: boolean;
}

export interface OfflineViolation {
  id?: number;
  personnel_id: string;
  duty_id: string;
  violation_type: string;
  timestamp: string; // ISO string
  synced: boolean;
}

export interface OfflineDutyCache {
  duty_id: string;
  latitude: number;
  longitude: number;
  geofence_radius_m: number;
  duty_start: string;
  duty_end: string;
  location_name: string;
  si_group_id: string | null;
  event_name: string;
  supervisor_name: string;
  cached_at: string; // ISO string
}

let _db: IDBPDatabase | null = null;

async function getDB(): Promise<IDBPDatabase> {
  if (_db) return _db;
  _db = await openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("offline_location_queue")) {
        db.createObjectStore("offline_location_queue", {
          keyPath: "id",
          autoIncrement: true,
        });
      }
      if (!db.objectStoreNames.contains("offline_device_status_queue")) {
        db.createObjectStore("offline_device_status_queue", {
          keyPath: "id",
          autoIncrement: true,
        });
      }
      if (!db.objectStoreNames.contains("offline_violations_queue")) {
        db.createObjectStore("offline_violations_queue", {
          keyPath: "id",
          autoIncrement: true,
        });
      }
      if (!db.objectStoreNames.contains("offline_duty_cache")) {
        db.createObjectStore("offline_duty_cache", { keyPath: "duty_id" });
      }
    },
  });
  return _db;
}

// ── Location queue ────────────────────────────────────────────────────────────

export async function enqueueLocation(item: Omit<OfflineLocation, "id">): Promise<void> {
  const db = await getDB();
  await db.add("offline_location_queue", item);
}

export async function getUnsynced<T>(store: string): Promise<T[]> {
  const db = await getDB();
  const all = await db.getAll(store);
  return (all as T[]).filter((r: any) => !r.synced);
}

export async function markSynced(store: string, id: number): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(store, "readwrite");
  const obj = await tx.store.get(id);
  if (obj) {
    obj.synced = true;
    await tx.store.put(obj);
  }
  await tx.done;
}

export async function clearSynced(store: string): Promise<void> {
  const db = await getDB();
  const all = await db.getAll(store);
  const tx = db.transaction(store, "readwrite");
  for (const item of all as any[]) {
    if (item.synced) {
      await tx.store.delete(item.id);
    }
  }
  await tx.done;
}

// ── Device status queue ───────────────────────────────────────────────────────

export async function enqueueDeviceStatus(
  item: Omit<OfflineDeviceStatus, "id">
): Promise<void> {
  const db = await getDB();
  await db.add("offline_device_status_queue", item);
}

// ── Violations queue ──────────────────────────────────────────────────────────

export async function enqueueViolation(
  item: Omit<OfflineViolation, "id">
): Promise<void> {
  const db = await getDB();
  await db.add("offline_violations_queue", item);
}

// ── Duty cache ────────────────────────────────────────────────────────────────

export async function saveDutyCache(duty: OfflineDutyCache): Promise<void> {
  const db = await getDB();
  await db.put("offline_duty_cache", duty);
}

export async function getDutyCache(duty_id: string): Promise<OfflineDutyCache | undefined> {
  const db = await getDB();
  return db.get("offline_duty_cache", duty_id);
}

export async function getFirstDutyCache(): Promise<OfflineDutyCache | undefined> {
  const db = await getDB();
  const all = await db.getAll("offline_duty_cache");
  return all[0] as OfflineDutyCache | undefined;
}

// ── Counts for UI display ─────────────────────────────────────────────────────

export async function getQueueCounts(): Promise<{
  locations: number;
  violations: number;
}> {
  const db = await getDB();
  const locs = await db.getAll("offline_location_queue");
  const viols = await db.getAll("offline_violations_queue");
  return {
    locations: (locs as any[]).filter((r) => !r.synced).length,
    violations: (viols as any[]).filter((r) => !r.synced).length,
  };
}
