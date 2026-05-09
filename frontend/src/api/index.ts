/**
 * Smart Bandobusth – API Client (FIXED FOR RENDER)
 * Production build – All requests go directly to the deployed FastAPI backend
 */

// ── BASE URL (Production Render Deployment) ────────────────────────────────
const BASE_URL = "";

// ── Types ─────────────────────────────────────────────────────────────────────
export type UserRole = "SUPERVISOR" | "FIELD_OFFICER";
export type DutyStatus = "PENDING" | "ACTIVE" | "COMPLETED" | "CANCELLED";
export type AlertType = "GEOFENCE_BREACH" | "NO_MOVEMENT" | "HIGH_ALERT" | "CHECKIN" | "CHECKOUT" | "ASSIGNMENT" | "VIOLATION" | "SOS";
export type AlertPriority = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
export type AlertStatus = "PENDING" | "ACKNOWLEDGED" | "DISMISSED";
export type FoodRequestStatus = "PENDING" | "PREPARING" | "DELIVERED" | "CANCELLED";

export interface UserOut {
  id: string;
  badge_id: string;
  phone: string;
  name: string;
  name_telugu?: string;
  rank: string;
  rank_telugu?: string;
  role: UserRole;
  photo_url?: string;
  photo_data?: string;
  total_duties: number;
  average_rating: number;
  compliance_score: number;
  last_login?: string;
}

export interface DutyOut {
  id: string;
  officer_id: string;
  supervisor_id: string;
  location_name: string;
  location_name_telugu?: string;
  event_name?: string;
  event_name_telugu?: string;
  latitude: number;
  longitude: number;
  geofence_radius: number;
  status: DutyStatus;
  start_time: string;
  end_time: string;
  check_in_time?: string;
  check_out_time?: string;
  check_in_face_verified: boolean;
  rating?: number;
  created_at: string;
}

export interface AlertOut {
  id: string;
  officer_id: string;
  duty_id?: string;
  alert_type: AlertType;
  priority: AlertPriority;
  status: AlertStatus;
  message: string;
  message_telugu?: string;
  latitude?: number;
  longitude?: number;
  timestamp: string;
  acknowledged_at?: string;
}

export interface LiveOfficerLocation {
  officer_id: string;
  officer_name: string;
  badge_id: string;
  latitude: number;
  longitude: number;
  inside_geofence: boolean;
  last_update: string;
  duty_id?: string;
  duty_location?: string;
  event_name?: string;
  geofence_radius?: number;
  duty_lat?: number;
  duty_lng?: number;
}

export interface DashboardOverview {
  total_officers: number;
  on_duty: number;
  checked_in: number;
  violations_today: number;
  avg_compliance: number;
  active_duties: DutyOut[];
  recent_alerts: AlertOut[];
}

export interface OfficerPerformance {
  officer: UserOut;
  total_duties: number;
  average_rating: number;
  compliance_score: number;
  violation_count: number;
  in_time_checkins: number;
  late_checkins: number;
  recent_duties: DutyOut[];
}

export interface FoodRequestOut {
  id: string;
  officer_id: string;
  duty_id?: string;
  location_name: string;
  latitude: number;
  longitude: number;
  num_people: number;
  food_type: string;
  notes?: string;
  status: FoodRequestStatus;
  created_at: string;
  updated_at: string;
}

// ── Core fetch helper (now using production BASE_URL) ───────────────────────
class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function req<T>(
  endpoint: string,
  options: RequestInit = {},
  token?: string | null,
): Promise<T> {
  // Ensure endpoint starts with /
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;

  const url = `${BASE_URL}${cleanEndpoint}`;

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> || {}),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });

  if (!res.ok) {
    let detail = `HTTP ${res.status}`;
    try {
      const json = await res.json();
      detail = json.detail || detail;
    } catch {}
    throw new ApiError(res.status, detail);
  }

  // Some endpoints return 204 No Content
  if (res.status === 204) return undefined as T;
  return res.json();
}

// ── Auth ──────────────────────────────────────────────────────────────────────
export async function apiLogin(identifier: string, password: string) {
  return req<{ access_token: string; role: UserRole; user_id: string; name: string }>(
    "/api/auth/login",
    { method: "POST", body: JSON.stringify({ identifier, password }) },
  );
}

/** Phone + 6-digit PIN login (new 4-role system) */
export async function apiLoginPin(phone: string, pin: string) {
  return req<{ access_token: string; role: string; personnel_id: string; name: string }>(
    "/api/auth/login",
    { method: "POST", body: JSON.stringify({ phone, pin }) },
  );
}

export async function apiGetMe(token: string) {
  return req<UserOut>("/api/auth/me", {}, token);
}

export async function apiLogout(token: string) {
  return req<{ message: string }>("/api/auth/logout", { method: "POST" }, token);
}

// ── Officer ───────────────────────────────────────────────────────────────────
export async function apiGetMyDuty(token: string) {
  return req<DutyOut>("/api/officer/my-duty", {}, token);
}

export async function apiCheckIn(token: string, duty_id: string, latitude: number, longitude: number) {
  return req<{ message: string; attendance_id: string }>(
    "/api/officer/checkin",
    { method: "POST", body: JSON.stringify({ duty_id, latitude, longitude }) },
    token,
  );
}

export async function apiCheckOut(token: string, duty_id: string, latitude: number, longitude: number) {
  return req<{ message: string; compliance_score: number }>(
    "/api/officer/checkout",
    { method: "POST", body: JSON.stringify({ duty_id, latitude, longitude }) },
    token,
  );
}

export async function apiDeviceStatus(token: string, data: {
  gps_enabled: boolean;
  network_type: string;
  battery_level: number;
  offline_timestamp?: string;
}) {
  return req<{ status: string }>(
    "/api/officer/device-status",
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

export async function apiFreeTimeRequest(token: string, data: {
  duration_minutes: number;
  reason?: string;
}) {
  return req<{ message: string; request_id: string }>(
    "/api/officer/free-time-request",
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

export async function apiFreeTimeStatus(token: string) {
  return req<{
    has_active: boolean;
    expires_at?: string;
    duration_minutes?: number;
    reason?: string;
  }>("/api/officer/free-time-status", {}, token);
}

export async function apiOfflineViolations(token: string, violations: {
  duty_id: string;
  violation_type: string;
  timestamp: string;
}[]) {
  return req<{ accepted: number }>(
    "/api/officer/offline-violations",
    { method: "POST", body: JSON.stringify(violations) },
    token,
  );
}

export async function apiSendSos(token: string, latitude: number, longitude: number, message?: string) {
  return req<AlertOut>(
    "/api/officer/sos",
    { method: "POST", body: JSON.stringify({ latitude, longitude, message }) },
    token,
  );
}

export async function apiRateDuty(token: string, duty_id: string, rating: number, rating_notes?: string) {
  return req<DutyOut>(
    "/api/supervisor/rate-duty",
    { method: "POST", body: JSON.stringify({ duty_id, rating, rating_notes }) },
    token,
  );
}

export async function apiUpdateLocation(token: string, data: {
  duty_id?: string; latitude: number; longitude: number;
  accuracy?: number; speed?: number; heading?: number;
}) {
  return req<{ status: string; inside_geofence: boolean; duty_id?: string }>(
    "/api/officer/location-update",
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

export async function apiGetMyAlerts(token: string) {
  return req<AlertOut[]>("/api/officer/alerts", {}, token);
}

export async function apiGetMyFoodRequests(token: string) {
  return req<FoodRequestOut[]>("/api/food/my-requests", {}, token);
}

export async function apiCreateFoodRequest(token: string, data: {
  location_name: string; latitude: number; longitude: number;
  num_people: number; food_type: string; notes?: string; duty_id?: string;
}) {
  return req<FoodRequestOut>(
    "/api/food/request",
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

// ── Supervisor ────────────────────────────────────────────────────────────────
export async function apiGetDashboard(token: string) {
  return req<DashboardOverview>("/api/supervisor/dashboard-overview", {}, token);
}

export async function apiGetLiveMap(token: string) {
  return req<LiveOfficerLocation[]>("/api/supervisor/live-map", {}, token);
}

export async function apiAssignDuty(token: string, data: {
  officer_ids: string[];
  location_name: string;
  location_name_telugu?: string;
  event_name?: string;
  event_name_telugu?: string;
  latitude: number;
  longitude: number;
  geofence_radius: number;
  start_time: string;
  end_time: string;
}) {
  return req<DutyOut[]>(
    "/api/supervisor/assign-duty",
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

export async function apiSendBroadcast(token: string, data: {
  message: string; message_telugu?: string;
  target_type: "all" | "team" | "individual";
  officer_ids?: string[]; priority?: string;
}) {
  return req<AlertOut[]>(
    "/api/supervisor/send-high-alert",
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

export async function apiGetPerformance(token: string) {
  return req<OfficerPerformance[]>("/api/supervisor/officers-performance", {}, token);
}

export async function apiGetAllOfficers(token: string) {
  return req<UserOut[]>("/api/supervisor/all-officers", {}, token);
}

export async function apiGetFoodRequests(token: string) {
  return req<FoodRequestOut[]>("/api/food/requests", {}, token);
}

export async function apiUpdateFoodStatus(token: string, requestId: string, status: FoodRequestStatus) {
  return req<FoodRequestOut>(
    `/api/food/requests/${requestId}/status`,
    { method: "PATCH", body: JSON.stringify({ status }) },
    token,
  );
}

export async function apiDownloadReport(token: string): Promise<Blob> {
  const res = await fetch(`${BASE_URL}/api/reports/download`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new ApiError(res.status, "Failed to download report");
  return res.blob();
}

// ── Route-based geofencing ────────────────────────────────────────────────────

export interface RouteOut {
  id: string;
  officer_id: string;
  duty_id?: string;
  name: string;
  corridor_width: number;
  waypoints: [number, number][];  // [[lat, lng], ...]
}

export interface ZoneOut {
  id: string;
  name: string;
  description?: string;
  coordinates: [number, number][];
}

export async function apiGetMyRoute(token: string) {
  try {
    return await req<RouteOut | null>("/api/routes/my-route", {}, token);
  } catch {
    return null;
  }
}

export async function apiGetOfficerRoute(token: string, officerId: string) {
  try {
    return await req<RouteOut | null>(`/api/routes/officer/${officerId}`, {}, token);
  } catch {
    return null;
  }
}

export async function apiAssignRoute(token: string, data: {
  officer_id: string;
  duty_id?: string;
  name?: string;
  corridor_width?: number;
  waypoints: [number, number][];
}) {
  return req<RouteOut>(
    "/api/routes/assign",
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

export async function apiGetZones(token: string) {
  try {
    return await req<ZoneOut[]>("/api/routes/zones", {}, token);
  } catch {
    return [] as ZoneOut[];
  }
}

export async function apiCreateZone(token: string, data: {
  name: string; description?: string; coordinates: [number, number][];
}) {
  return req<ZoneOut>(
    "/api/routes/zones",
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

// ── Admin ─────────────────────────────────────────────────────────────────────
export async function apiGetGroups(token: string) {
  return req<{
    group_id: string;
    si_name: string;
    location_name: string;
    zone_color_hex: string;
    total_count: number;
    inside_count: number;
    low_battery_count: number;
    gps_off_count: number;
    constables: {
      personnel_id: string;
      name: string;
      badge_number: string;
      si_group_id: string;
      is_inside_geofence: boolean;
      battery_level: number;
      gps_enabled: boolean;
      network_type: string;
      last_location_time: string | null;
    }[];
  }[]>("/api/admin/groups", {}, token);
}

export async function apiSearchOfficers(token: string, q: string) {
  return req<{
    personnel_id: string;
    name: string;
    badge_number: string;
    role: string;
    si_group_id?: string;
    is_inside_geofence: boolean;
  }[]>(`/api/admin/search-officers?q=${encodeURIComponent(q)}`, {}, token);
}

export async function apiImportDutyExcel(token: string, file: File) {
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${BASE_URL}/api/admin/import-duty-excel`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: formData,
  });
  if (!res.ok) {
    const d = await res.json().catch(() => ({}));
    throw new ApiError(res.status, d.detail || `HTTP ${res.status}`);
  }
  return res.json() as Promise<{
    rows_processed: number;
    errors: string[];
    warnings: string[];
    groups_created: string[];
    generated_pins: { name: string; phone: string; pin: string }[];
  }>;
}

export async function apiExportExcel(token: string): Promise<Blob> {
  const res = await fetch(`${BASE_URL}/api/admin/export-excel`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw new ApiError(res.status, "Export failed");
  return res.blob();
}

export async function apiBroadcast(token: string, data: {
  message: string;
  target_type: "ALL" | "DSP" | "SI" | "CONSTABLE";
  si_group_id?: string;
}) {
  return req<{ message: string; sent_to: number }>(
    "/api/admin/broadcast",
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

// ── DSP ───────────────────────────────────────────────────────────────────────
export async function apiDSPGroups(token: string) {
  return req<{
    si_group_id: string;
    si_name: string;
    location_name: string;
    zone_color_hex: string;
    inside_count: number;
    total_count: number;
    low_battery_count: number;
    gps_off_count: number;
  }[]>("/api/dsp/groups", {}, token);
}

export async function apiDSPLiveMap(token: string) {
  return req<{
    personnel_id: string;
    name: string;
    role: string;
    si_group_id: string;
    latitude: number;
    longitude: number;
    is_inside_geofence: boolean;
    zone_color_hex: string;
    battery_level: number;
    timestamp: string;
  }[]>("/api/dsp/live-map", {}, token);
}

export async function apiDSPPerformance(token: string) {
  return req<{
    personnel_id: string;
    name: string;
    si_group_id: string;
    avg_compliance: number;
    avg_rating: number;
    total_duties: number;
    violations: number;
  }[]>("/api/dsp/performance", {}, token);
}

export async function apiRateSI(token: string, siId: string, data: {
  duty_id: string;
  rating: number;
  notes?: string;
}) {
  return req<{ message: string }>(
    `/api/dsp/rate-si/${siId}`,
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

// ── SI ────────────────────────────────────────────────────────────────────────
export async function apiSIConstables(token: string) {
  return req<{
    personnel_id: string;
    name: string;
    badge_number: string;
    si_group_id: string;
    is_inside_geofence: boolean;
    battery_level: number;
    gps_enabled: boolean;
    network_type: string;
    last_location_time: string | null;
  }[]>("/api/si/constables", {}, token);
}

export async function apiSIAlerts(token: string) {
  return req<{
    alert_id: string;
    alert_type: string;
    personnel_id: string;
    personnel_name: string;
    message: string;
    timestamp: string;
    acknowledged: boolean;
    is_offline_sync: boolean;
  }[]>("/api/si/alerts", {}, token);
}

export async function apiAcknowledgeAlert(token: string, alertId: string) {
  return req<{ message: string }>(
    `/api/si/acknowledge-alert/${alertId}`,
    { method: "POST" },
    token,
  );
}

export async function apiRateConstable(token: string, constableId: string, data: {
  duty_id: string;
  rating: number;
  notes?: string;
}) {
  return req<{ message: string }>(
    `/api/si/rate-constable/${constableId}`,
    { method: "POST", body: JSON.stringify(data) },
    token,
  );
}

export async function apiApproveFreeTime(token: string, requestId: string) {
  return req<{ message: string; coverage_pct: number }>(
    `/api/si/approve-free-time/${requestId}`,
    { method: "POST" },
    token,
  );
}

// ── Map ───────────────────────────────────────────────────────────────────────
export async function apiGetMovementTrail(token: string, personnelId: string) {
  return req<{
    track_id: string;
    latitude: number;
    longitude: number;
    is_inside_geofence: boolean;
    is_offline_sync: boolean;
    timestamp: string;
    accuracy_m: number;
  }[]>(`/api/map/movement-trail/${personnelId}`, {}, token);
}

export async function apiGetHeatmap(token: string) {
  return req<{ latitude: number; longitude: number; weight: number }[]>(
    "/api/map/heatmap",
    {},
    token,
  );
}

// ── Legacy offline-sync route ─────────────────────────────────────────────────
export async function apiOfflineSync(token: string, payload: {
  duty_id?: string | null;
  device_id?: string;
  locations: {
    latitude: number; longitude: number; accuracy?: number;
    speed?: number; heading?: number; timestamp: string;
    inside_geofence: boolean; route_deviation: boolean;
    distance_from_route?: number;
  }[];
}) {
  return req<{ status: string; records_accepted: number }>(
    "/api/routes/sync",
    { method: "POST", body: JSON.stringify(payload) },
    token,
  );
}