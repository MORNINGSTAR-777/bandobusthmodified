import { create } from "zustand";
import { persist } from "zustand/middleware";
import {
  apiGetDashboard, apiGetLiveMap, apiGetPerformance,
  apiAssignDuty, apiSendBroadcast,
  apiGetMyDuty, apiCheckIn, apiCheckOut, apiUpdateLocation,
  apiGetMyAlerts, apiCreateFoodRequest, apiGetMyFoodRequests,
  apiGetFoodRequests, apiUpdateFoodStatus, apiGetAllOfficers,
  apiSendSos, apiRateDuty,
  apiGetMyRoute, apiGetZones, apiGetOfficerRoute,
  type UserOut, type DutyOut, type AlertOut, type LiveOfficerLocation,
  type OfficerPerformance, type FoodRequestOut, type FoodRequestStatus,
  type RouteOut, type ZoneOut,
} from "@/api";
import { useAuthStore } from "./auth";
export { useAuthStore } from "./auth";

// ── Helper types (frontend-only extensions of API types) ──────────────────────
export type { UserOut, DutyOut, AlertOut, FoodRequestOut };

export interface LiveLocation {
  personnelId: string;
  lat: number;
  lng: number;
  accuracy: number;
  insideGeofence: boolean;
  lastUpdate: string;
  speed?: number;
  heading?: number;
  outsideGeofenceSince?: string;
  fiveMinAlertSent?: boolean;
}

export interface FrontendAlert {
  alertId: string;
  type: "violation" | "high_alert" | "checkin" | "checkout" | "no_movement" | "geofence_breach" | "assignment" | "food_request";
  personnelId: string;
  message: string;
  messageTE: string;
  timestamp: string;
  status: "pending" | "acknowledged";
  priority: "low" | "medium" | "high" | "critical";
}

export interface OfficerStat {
  personnelId: string;
  complianceScore: number;
  totalDuties: number;
  violationCount: number;
  averageRating: number;
  inTimeCheckIns: number;
  lateCheckIns: number;
}

export interface Attendance {
  officerId: string;
  date: string;
  checkIn?: string;
  checkOut?: string;
  status: "present" | "absent" | "late";
}

// ── GeofenceStatus ────────────────────────────────────────────────────────────
export type GeofenceStatus = "inside" | "gray" | "red";

export function getGeofenceStatus(loc?: LiveLocation | null): GeofenceStatus {
  if (!loc || loc.insideGeofence) return "inside";
  if (!loc.outsideGeofenceSince) return "gray";
  const elapsed = (Date.now() - new Date(loc.outsideGeofenceSince).getTime()) / 60000;
  return elapsed >= 10 ? "red" : "gray";
}
export function formatDuration(ms: number): string {
  if (ms < 0) ms = 0;
  const totalMin = Math.floor(ms / 60000);
  if (totalMin < 60) return `${totalMin}m`;
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${h}h ${m}m`;
}

// ── Duty / Data Store ─────────────────────────────────────────────────────────
interface DutyState {
  // Supervisor data (fetched from API)
  duties: DutyOut[];
  officerStats: OfficerPerformance[];
  allOfficers: UserOut[];
  apiAlerts: AlertOut[];
  foodRequests: FoodRequestOut[];
  liveMapData: LiveOfficerLocation[];

  // Real-time state (from GPS / WebSocket)
  liveLocations: LiveLocation[];
  inAppAlerts: FrontendAlert[];
  movementHistory: Record<string, { lat: number; lng: number; ts: string }[]>;
  attendance: Attendance[];

  // Officer's own data
  myDuty: DutyOut | null;
  myAlerts: AlertOut[];
  myFoodRequests: FoodRequestOut[];

  // Route-based geofencing
  myRoute: RouteOut | null;
  zones: ZoneOut[];
  officerRoutes: Record<string, RouteOut>;  // keyed by officer_id

  fetchMyRoute: () => Promise<void>;
  fetchZones: () => Promise<void>;
  fetchOfficerRoute: (officerId: string) => Promise<void>;

  // Loading states
  isLoadingDuties: boolean;
  isLoadingPerformance: boolean;

  // Supervisor fetch actions
  fetchDashboard: () => Promise<void>;
  fetchLiveMap: () => Promise<void>;
  fetchPerformance: () => Promise<void>;
  fetchFoodRequests: () => Promise<void>;
  fetchAllOfficers: () => Promise<void>;
  assignDuty: (data: Parameters<typeof apiAssignDuty>[1]) => Promise<DutyOut[] | null>;
  sendBroadcast: (data: Parameters<typeof apiSendBroadcast>[1]) => Promise<boolean>;
  updateFoodStatus: (id: string, status: FoodRequestStatus) => Promise<void>;

  // Officer fetch actions
  fetchMyDuty: () => Promise<void>;
  fetchMyAlerts: () => Promise<void>;
  fetchMyFoodRequests: () => Promise<void>;
  checkIn: (dutyId: string, lat: number, lng: number) => Promise<boolean>;
  checkOut: (dutyId: string, lat: number, lng: number) => Promise<boolean>;
  sendSos: (lat: number, lng: number, message?: string) => Promise<boolean>;
  rateDuty: (dutyId: string, rating: number, notes?: string) => Promise<DutyOut | null>;
  submitLocationUpdate: (lat: number, lng: number, accuracy?: number, speed?: number) => Promise<{ inside_geofence: boolean; status: string; duty_id?: string } | null>;
  createFoodRequest: (data: Parameters<typeof apiCreateFoodRequest>[1]) => Promise<FoodRequestOut | null>;

  // Real-time / local actions
  updateLocation: (loc: LiveLocation) => void;
  addFrontendAlert: (alert: FrontendAlert) => void;
  dismissInAppAlert: (alertId: string) => void;
  addMovementPoint: (personnelId: string, lat: number, lng: number) => void;
}

export const useDutyStore = create<DutyState>()((set, get) => ({
  duties: [],
  officerStats: [],
  allOfficers: [],
  apiAlerts: [],
  foodRequests: [],
  liveMapData: [],
  liveLocations: [],
  inAppAlerts: [],
  movementHistory: {},
  attendance: [],
  myDuty: null,
  myAlerts: [],
  myFoodRequests: [],
  myRoute: null,
  zones: [],
  officerRoutes: {},
  isLoadingDuties: false,
  isLoadingPerformance: false,

  // ── Supervisor actions ─────────────────────────────────────────────────────
  fetchDashboard: async () => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    set({ isLoadingDuties: true });
    try {
      const data = await apiGetDashboard(token);
      set({
        duties: data.active_duties,
        apiAlerts: data.recent_alerts,
        isLoadingDuties: false,
      });
    } catch { set({ isLoadingDuties: false }); }
  },

  fetchLiveMap: async () => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    try {
      const data = await apiGetLiveMap(token);
      set({ liveMapData: data });
      // Sync live locations into local store
      const locs: LiveLocation[] = data.map((l) => ({
        personnelId: l.officer_id,
        lat: l.latitude,
        lng: l.longitude,
        accuracy: 10,
        insideGeofence: l.inside_geofence,
        lastUpdate: l.last_update,
      }));
      set((s) => ({
        liveLocations: locs.map((newLoc) => {
          const prev = s.liveLocations.find((p) => p.personnelId === newLoc.personnelId);
          return prev ? { ...prev, ...newLoc } : newLoc;
        }),
      }));
    } catch { }
  },

  fetchPerformance: async () => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    set({ isLoadingPerformance: true });
    try {
      const data = await apiGetPerformance(token);
      set({ officerStats: data, isLoadingPerformance: false });
    } catch { set({ isLoadingPerformance: false }); }
  },

  fetchFoodRequests: async () => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    try {
      const data = await apiGetFoodRequests(token);
      set({ foodRequests: data });
    } catch { }
  },

  fetchAllOfficers: async () => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    try {
      const data = await apiGetAllOfficers(token);
      set({ allOfficers: data });
    } catch { }
  },

  assignDuty: async (data) => {
    const { token } = useAuthStore.getState();
    if (!token) return null;
    try {
      const duties = await apiAssignDuty(token, data);
      set((s) => ({ duties: [...s.duties, ...duties] }));
      return duties;
    } catch { return null; }
  },

  sendBroadcast: async (data) => {
    const { token } = useAuthStore.getState();
    if (!token) return false;
    try {
      await apiSendBroadcast(token, data);
      return true;
    } catch { return false; }
  },

  updateFoodStatus: async (id, status) => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    try {
      const updated = await apiUpdateFoodStatus(token, id, status);
      set((s) => ({
        foodRequests: s.foodRequests.map((f) => f.id === id ? updated : f),
      }));
    } catch { }
  },

  // ── Officer actions ────────────────────────────────────────────────────────
  fetchMyDuty: async () => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    try {
      const duty = await apiGetMyDuty(token);
      set({ myDuty: duty });
    } catch { set({ myDuty: null }); }
  },

  fetchMyAlerts: async () => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    try {
      const alerts = await apiGetMyAlerts(token);
      set({ myAlerts: alerts });
    } catch { }
  },

  fetchMyFoodRequests: async () => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    try {
      const reqs = await apiGetMyFoodRequests(token);
      set({ myFoodRequests: reqs });
    } catch { }
  },

  checkIn: async (dutyId, lat, lng) => {
    const { token } = useAuthStore.getState();
    if (!token) return false;
    try {
      await apiCheckIn(token, dutyId, lat, lng);
      await get().fetchMyDuty();
      return true;
    } catch { return false; }
  },

  checkOut: async (dutyId, lat, lng) => {
    const { token } = useAuthStore.getState();
    if (!token) return false;
    try {
      await apiCheckOut(token, dutyId, lat, lng);
      await get().fetchMyDuty();
      return true;
    } catch { return false; }
  },

  sendSos: async (lat, lng, message) => {
    const { token } = useAuthStore.getState();
    if (!token) return false;
    try {
      await apiSendSos(token, lat, lng, message);
      return true;
    } catch { return false; }
  },

  rateDuty: async (dutyId, rating, notes) => {
    const { token } = useAuthStore.getState();
    if (!token) return null;
    try {
      const updated = await apiRateDuty(token, dutyId, rating, notes);
      set((s) => ({ duties: s.duties.map((d) => d.id === dutyId ? updated : d) }));
      return updated;
    } catch { return null; }
  },

  submitLocationUpdate: async (lat, lng, accuracy, speed) => {
    const { token } = useAuthStore.getState();
    const { myDuty } = get();
    if (!token) return null;
    try {
      const result = await apiUpdateLocation(token, {
        duty_id: myDuty?.id,
        latitude: lat,
        longitude: lng,
        accuracy,
        speed,
      });
      // Update local live location
      const { personnelId } = useAuthStore.getState();
      if (personnelId) {
        get().updateLocation({
          personnelId: personnelId,
          lat,
          lng,
          accuracy: accuracy || 10,
          insideGeofence: result.inside_geofence,
          lastUpdate: new Date().toISOString(),
          speed,
        });
      }
      return result;
    } catch { return null; }
  },

  createFoodRequest: async (data) => {
    const { token } = useAuthStore.getState();
    if (!token) return null;
    try {
      const req = await apiCreateFoodRequest(token, data);
      set((s) => ({ myFoodRequests: [req, ...s.myFoodRequests] }));
      return req;
    } catch { return null; }
  },

  // ── Real-time / local ──────────────────────────────────────────────────────
  updateLocation: (loc) => {
    const duty = get().myDuty;
    let insideGeofence = loc.insideGeofence;

    // Client-side geofence check if we have duty coords
    if (duty && duty.status === "ACTIVE") {
      insideGeofence = haversineMeters(loc.lat, loc.lng, duty.latitude, duty.longitude) <= duty.geofence_radius;
    } else if (!duty) {
      insideGeofence = true; // no active duty = never a geofence violation
    }

    const prev = get().liveLocations.find((l) => l.personnelId === loc.personnelId);
    let outsideGeofenceSince = prev?.outsideGeofenceSince;
    let fiveMinAlertSent = prev?.fiveMinAlertSent || false;

    if (!insideGeofence) {
      if (!outsideGeofenceSince) outsideGeofenceSince = new Date().toISOString();
    } else {
      outsideGeofenceSince = undefined;
      fiveMinAlertSent = false;
    }

    const updatedLoc: LiveLocation = { ...loc, insideGeofence, outsideGeofenceSince, fiveMinAlertSent };

    set((s) => ({
      liveLocations: s.liveLocations.some((l) => l.personnelId === loc.personnelId)
        ? s.liveLocations.map((l) => l.personnelId === loc.personnelId ? updatedLoc : l)
        : [...s.liveLocations, updatedLoc],
    }));
    get().addMovementPoint(loc.personnelId, loc.lat, loc.lng);
  },

  addFrontendAlert: (alert) => {
    set((s) => ({
      inAppAlerts: [alert, ...s.inAppAlerts].slice(0, 50),
    }));
  },

  dismissInAppAlert: (alertId) => {
    set((s) => ({ inAppAlerts: s.inAppAlerts.filter((a) => a.alertId !== alertId) }));
  },

  addMovementPoint: (personnelId, lat, lng) => {
    set((s) => {
      const history = s.movementHistory[personnelId] || [];
      const last = history[history.length - 1];
      if (last && haversineMeters(last.lat, last.lng, lat, lng) < 3) return s;
      return {
        movementHistory: {
          ...s.movementHistory,
          [personnelId]: [...history.slice(-300), { lat, lng, ts: new Date().toISOString() }],
        },
      };
    });
  },

  // ── Route-based geofencing actions ────────────────────────────────────────
  fetchMyRoute: async () => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    try {
      const route = await apiGetMyRoute(token);
      set({ myRoute: route ?? null });
    } catch { /* offline — keep existing */ }
  },

  fetchZones: async () => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    try {
      const zones = await apiGetZones(token);
      set({ zones });
    } catch { }
  },

  fetchOfficerRoute: async (officerId: string) => {
    const { token } = useAuthStore.getState();
    if (!token) return;
    try {
      const route = await apiGetOfficerRoute(token, officerId);
      if (route) {
        set((s) => ({ officerRoutes: { ...s.officerRoutes, [officerId]: route } }));
      }
    } catch { }
  },
}));

// ── Language Store ────────────────────────────────────────────────────────────
interface LangState {
  language: "en" | "te";
  setLanguage: (lang: "en" | "te") => void;
}

export const useLangStore = create<LangState>()(
  persist(
    (set) => ({ language: "en", setLanguage: (lang) => set({ language: lang }) }),
    { name: "lang-store" }
  )
);

// ── Haversine ─────────────────────────────────────────────────────────────────
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
