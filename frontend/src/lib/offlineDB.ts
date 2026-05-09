/**
 * offlineDB.ts — IndexedDB wrapper for offline-first location tracking.
 *
 * Stores GPS fixes, route-deviation violations, and sync-queue status
 * locally so nothing is lost when the device has no internet.
 *
 * Uses the native browser IndexedDB API — no extra dependency needed.
 */

const DB_NAME = "bandobusth_offline";
const DB_VERSION = 1;

export interface OfflineLocation {
  id?: number;               // auto-increment key
  latitude: number;
  longitude: number;
  accuracy?: number;
  speed?: number;
  heading?: number;
  timestamp: string;         // ISO-8601
  insideGeofence: boolean;
  routeDeviation: boolean;
  distanceFromRoute?: number;
  dutyId?: string;
  synced: boolean;
}

export interface OfflineViolation {
  id?: number;
  type: "route_deviation" | "geofence_breach";
  latitude: number;
  longitude: number;
  timestamp: string;
  dutyId?: string;
  distanceFromRoute?: number;
  synced: boolean;
}

// ── DB bootstrap ─────────────────────────────────────────────────────────────

let _db: IDBDatabase | null = null;

function openDB(): Promise<IDBDatabase> {
  if (_db) return Promise.resolve(_db);
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains("locations")) {
        const ls = db.createObjectStore("locations", { keyPath: "id", autoIncrement: true });
        ls.createIndex("synced",    "synced",    { unique: false });
        ls.createIndex("timestamp", "timestamp", { unique: false });
      }

      if (!db.objectStoreNames.contains("violations")) {
        const vs = db.createObjectStore("violations", { keyPath: "id", autoIncrement: true });
        vs.createIndex("synced", "synced", { unique: false });
      }
    };

    req.onsuccess  = (e) => { _db = (e.target as IDBOpenDBRequest).result; resolve(_db!); };
    req.onerror    = () => reject(req.error);
  });
}

// ── Generic helpers ───────────────────────────────────────────────────────────

function tx(
  db: IDBDatabase,
  store: string,
  mode: IDBTransactionMode,
): IDBObjectStore {
  return db.transaction(store, mode).objectStore(store);
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((res, rej) => {
    req.onsuccess = () => res(req.result);
    req.onerror   = () => rej(req.error);
  });
}

function getAll<T>(store: IDBObjectStore): Promise<T[]> {
  return new Promise((res, rej) => {
    const req = store.getAll();
    req.onsuccess = () => res(req.result as T[]);
    req.onerror   = () => rej(req.error);
  });
}

// ── Location API ──────────────────────────────────────────────────────────────

/** Append a single GPS fix to the local queue. */
export async function saveLocation(loc: Omit<OfflineLocation, "id">): Promise<void> {
  const db = await openDB();
  await wrap(tx(db, "locations", "readwrite").add(loc));
}

/** Return all unsynced location records. */
export async function getUnsyncedLocations(): Promise<OfflineLocation[]> {
  const db   = await openDB();
  const st   = tx(db, "locations", "readonly");
  const idx  = st.index("synced");
  return new Promise((res, rej) => {
    const req = idx.getAll(IDBKeyRange.only(false));
    req.onsuccess = () => res(req.result as OfflineLocation[]);
    req.onerror   = () => rej(req.error);
  });
}

/** Mark location records as synced by their auto-increment ids. */
export async function markLocationsSynced(ids: number[]): Promise<void> {
  const db  = await openDB();
  const st  = tx(db, "locations", "readwrite");
  await Promise.all(ids.map(async (id) => {
    const rec: OfflineLocation = await wrap(st.get(id));
    if (rec) { rec.synced = true; await wrap(st.put(rec)); }
  }));
}

/** Purge synced records older than `olderThanMs` ms (default 7 days). */
export async function purgeSyncedLocations(olderThanMs = 7 * 86_400_000): Promise<void> {
  const db    = await openDB();
  const st    = tx(db, "locations", "readwrite");
  const cutoff = new Date(Date.now() - olderThanMs).toISOString();
  const all: OfflineLocation[] = await getAll(st);
  await Promise.all(
    all
      .filter((r) => r.synced && r.timestamp < cutoff && r.id != null)
      .map((r) => wrap(st.delete(r.id!))),
  );
}

/** Total unsynced count (for UI badge). */
export async function unsyncedCount(): Promise<number> {
  const locs = await getUnsyncedLocations();
  return locs.length;
}

// ── Violation API ─────────────────────────────────────────────────────────────

export async function saveViolation(v: Omit<OfflineViolation, "id">): Promise<void> {
  const db = await openDB();
  await wrap(tx(db, "violations", "readwrite").add(v));
}

export async function getUnsyncedViolations(): Promise<OfflineViolation[]> {
  const db  = await openDB();
  const st  = tx(db, "violations", "readonly");
  const idx = st.index("synced");
  return new Promise((res, rej) => {
    const req = idx.getAll(IDBKeyRange.only(false));
    req.onsuccess = () => res(req.result as OfflineViolation[]);
    req.onerror   = () => rej(req.error);
  });
}
