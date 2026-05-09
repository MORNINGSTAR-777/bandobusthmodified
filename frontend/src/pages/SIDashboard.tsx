/**
 * SIDashboard — constables in SI zone + alerts + free time + live map + rating.
 * Mobile optimized.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import { ConstableRow } from "@/components/ConstableRow";
import { AlertFeed } from "@/components/AlertFeed";
import { LiveMap, type OfficerLocation, type TrailPoint, type FoodPin } from "@/components/LiveMap";
import { RatingModal } from "@/components/RatingModal";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { LanguageSelector } from "@/components/LanguageSelector";
import { getPosition, startBackgroundTracking, checkGpsEnabled } from "@/lib/gps";
import { useLocationTracker } from "@/hooks/useLocationTracker";

const SI_GPS_INTERVAL_MS = 15_000; // SI sends location every 15 s

const BASE_URL = "";

type Tab = "dashboard" | "map" | "alerts" | "food";

export default function SIDashboard() {
  const { t } = useTranslation();
  const { token, personnelId, role, logout } = useAuthStore();
  const [tab, setTab] = useState<Tab>("dashboard");
  const [dashboard, setDashboard] = useState<any>(null);
  const [siMe, setSiMe] = useState<any>(null);
  const [siCheckLoading, setSiCheckLoading] = useState(false);
  const [mapData, setMapData] = useState<OfficerLocation[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [ratingTarget, setRatingTarget] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [foodRequests, setFoodRequests] = useState<any[]>([]);
  const [officerTrails, setOfficerTrails] = useState<Record<string, TrailPoint[]>>({});
  const [selectedConstable, setSelectedConstable] = useState<any | null>(null);
  const [foodPins, setFoodPins] = useState<FoodPin[]>([]);
  usePushNotifications(); // register FCM token on every login
  const { isOnline } = useNetworkStatus();
  const gpsTimerRef      = useRef<ReturnType<typeof setInterval> | null>(null);
  const batteryLevelRef  = useRef<number | null>(null);
  const gpsDeniedRef     = useRef<boolean>(false);
  const gpsActiveRef     = useRef<boolean>(false);
  const bgGpsStopRef     = useRef<(() => void) | null>(null);

  useLocationTracker({ isOnline });

  // Subscribe to Battery API once
  useEffect(() => {
    if (!("getBattery" in navigator)) return;
    (navigator as any).getBattery().then((bat: any) => {
      batteryLevelRef.current = Math.round(bat.level * 100);
      bat.addEventListener("levelchange", () => {
        batteryLevelRef.current = Math.round(bat.level * 100);
      });
    }).catch(() => {});
  }, []);

  const headers = { Authorization: `Bearer ${token}` };

  const fetchDashboard = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/si/dashboard`, { headers });
      if (res.ok) setDashboard(await res.json());
    } catch { /* offline */ }
  }, [token]);

  const fetchSiMe = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/officer/me`, { headers });
      if (res.ok) setSiMe(await res.json());
    } catch { /* offline */ }
  }, [token]);

  const handleSiCheckIn = async () => {
    if (!token) return;
    setSiCheckLoading(true);
    try {
      const pos = await getPosition({ highAccuracy: true, maxAge: 0, timeout: 10_000 });
      const res = await fetch(`${BASE_URL}/api/si/checkin`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      });
      if (res.ok) {
        await fetchSiMe();
        // Start background GPS so SI location is tracked even when phone locked
        startBackgroundTracking(
          async (bgPos) => {
            gpsActiveRef.current = true;
            try {
              await fetch(`${BASE_URL}/api/si/location-update`, {
                method: "POST",
                headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({
                  latitude: bgPos.coords.latitude,
                  longitude: bgPos.coords.longitude,
                  accuracy: bgPos.coords.accuracy,
                }),
              });
            } catch { /* offline */ }
          },
          (err) => { if (err?.code === 1) gpsDeniedRef.current = true; },
          { distanceFilter: 25 },
        ).then((stop) => { bgGpsStopRef.current = stop; });
      }
    } catch { /* GPS denied or server error */ }
    finally { setSiCheckLoading(false); }
  };

  const handleSiCheckOut = async () => {
    if (!token) return;
    setSiCheckLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/si/checkout`, {
        method: "POST", headers,
      });
      if (res.ok) {
        await fetchSiMe();
        // Stop background GPS on checkout
        bgGpsStopRef.current?.();
        bgGpsStopRef.current = null;
      }
    } finally { setSiCheckLoading(false); }
  };

  const fetchMap = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/si/live-map`, { headers });
      if (res.ok) setMapData(await res.json());
    } catch { /* offline */ }
  }, [token]);

  const fetchAlerts = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/si/alerts`, { headers });
      if (res.ok) setAlerts(await res.json());
    } catch { /* offline */ }
  }, [token]);

  const fetchFoodRequests = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/food/requests`, { headers });
      if (res.ok) setFoodRequests(await res.json());
    } catch { /* offline */ }
  }, [token]);

  const fetchFoodPins = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/food/map-pins`, { headers });
      if (res.ok) setFoodPins(await res.json());
    } catch { /* offline */ }
  }, [token]);

  const fetchTrails = useCallback(async (liveOfficers: OfficerLocation[]) => {
    if (!token || liveOfficers.length === 0) return;
    const ids = liveOfficers.map((o) => o.personnel_id).join(",");
    try {
      const res = await fetch(`${BASE_URL}/api/map/officer-trails?personnel_ids=${ids}&hours=8`, { headers });
      if (res.ok) setOfficerTrails(await res.json());
    } catch { /* offline */ }
  }, [token]);

  // Send real battery + GPS + network status every 30 s
  const sendDeviceStatus = useCallback(async () => {
    if (!token || !isOnline) return;
    const battery = batteryLevelRef.current;
    const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    const networkType = navigator.onLine ? (conn?.effectiveType || conn?.type || "wifi") : "none";
    // GPS is ON if we have a fix OR permission is granted (don't wait for first fix)
    let gpsEnabled = gpsActiveRef.current && !gpsDeniedRef.current;
    if (!gpsEnabled && !gpsDeniedRef.current) {
      gpsEnabled = await checkGpsEnabled();
    }
    try {
      await fetch(`${BASE_URL}/api/officer/device-status`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          gps_enabled: gpsEnabled,
          ...(battery !== null && { battery_level: battery }),
          network_type: networkType,
        }),
      });
    } catch { /* offline */ }
  }, [token, isOnline]);

  useEffect(() => {
    fetchDashboard();
    fetchSiMe();
    fetchMap();
    fetchAlerts();
    fetchFoodRequests();
    const iv = setInterval(() => {
      fetchDashboard();
      fetchMap();
      fetchAlerts();
    }, 30_000);
    return () => {
      clearInterval(iv);
      if (gpsTimerRef.current) clearInterval(gpsTimerRef.current);
      bgGpsStopRef.current?.();
    };
  }, [fetchDashboard, fetchSiMe, fetchMap, fetchAlerts, fetchFoodRequests, fetchFoodPins]);

  // Send device status immediately then every 30 s
  useEffect(() => {
    sendDeviceStatus();
    const iv = setInterval(sendDeviceStatus, 30_000);
    return () => clearInterval(iv);
  }, [sendDeviceStatus]);

  // Fetch trails + food pins when map tab is active
  useEffect(() => {
    if (tab === "map") {
      if (mapData.length > 0) fetchTrails(mapData);
      fetchFoodPins();
    }
  }, [tab, mapData, fetchTrails, fetchFoodPins]);

  const acknowledgeAlert = async (alertId: string) => {
    await fetch(`${BASE_URL}/api/si/acknowledge-alert/${alertId}`, {
      method: "POST", headers,
    });
    fetchAlerts();
  };

  const approveFreeTime = async (requestId: string) => {
    setLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/si/approve-free-time/${requestId}`, {
        method: "POST", headers,
      });
      if (!res.ok) {
        const d = await res.json();
        alert(d.detail || "Failed");
      }
    } finally { setLoading(false); }
  };

  const constables = dashboard?.constables || [];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-[#003087] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="AP Police" className="w-7 h-7 object-contain rounded-full bg-white/10 p-0.5" />
          <p className="font-bold text-sm">Smart Bandobust — SI</p>
          {dashboard?.si_group_id && (
            <p className="text-xs text-blue-200 font-mono">[{dashboard.si_group_id}]</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <LanguageSelector />
          <button onClick={logout} className="text-xs bg-white/20 px-2 py-1 rounded">
            {t("auth.logout", "Logout")}
          </button>
        </div>
      </header>

      {/* Tabs */}
      <div className="bg-white border-b flex">
        {(["dashboard", "map", "alerts", "food"] as Tab[]).map((t_) => (
          <button
            key={t_}
            onClick={() => setTab(t_)}
            className={`flex-1 py-3 text-sm font-medium ${
              tab === t_ ? "border-b-2 border-[#003087] text-[#003087]" : "text-gray-500"
            }`}
          >
            {t_ === "dashboard" ? t("nav.dashboard", "Dashboard") :
             t_ === "map" ? t("nav.map", "Map") :
             t_ === "food" ? "Food" :
             t("nav.alerts", "Alerts")}
            {t_ === "alerts" && alerts.filter((a) => a.alert_status === "ACTIVE").length > 0 && (
              <span className="ml-1 bg-red-500 text-white text-xs rounded-full px-1.5">
                {alerts.filter((a) => a.alert_status === "ACTIVE").length}
              </span>
            )}
            {t_ === "food" && foodRequests.filter((r) => r.status === "PENDING").length > 0 && (
              <span className="ml-1 bg-orange-500 text-white text-xs rounded-full px-1.5">
                {foodRequests.filter((r) => r.status === "PENDING").length}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="p-4">
        {tab === "dashboard" && (
          <div className="space-y-3">
            {/* SI own duty check-in card */}
            <div className={`bg-white rounded-xl shadow p-4 space-y-2 border-l-4 ${
              siMe?.duty?.status === "ACTIVE"    ? "border-green-500" :
              siMe?.duty?.status === "COMPLETED" ? "border-gray-400"  :
              "border-[#003087]"
            }`}>
              <div className="flex items-center justify-between">
                <p className="font-semibold text-sm text-[#003087]">{t("duty.myDuty", "My Duty")}</p>
                <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  siMe?.duty?.status === "ACTIVE"    ? "bg-green-100 text-green-700" :
                  siMe?.duty?.status === "ASSIGNED"  ? "bg-blue-100 text-blue-700" :
                  siMe?.duty?.status === "COMPLETED" ? "bg-gray-100 text-gray-500" :
                  "bg-gray-100 text-gray-400"
                }`}>
                  {siMe?.duty?.status || "No Duty"}
                </span>
              </div>

              {/* Duty details — always shown when duty exists */}
              {siMe?.duty && (
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">{siMe.duty.location_name}</p>
                  <p className="text-xs text-gray-400">
                    {siMe.duty.duty_start ? new Date(siMe.duty.duty_start).toLocaleTimeString() : "—"}
                    {" – "}
                    {siMe.duty.duty_end ? new Date(siMe.duty.duty_end).toLocaleTimeString() : "—"}
                  </p>
                  {siMe.duty.check_in_time && (
                    <p className="text-xs text-green-600">
                      ✅ Checked in: {new Date(siMe.duty.check_in_time).toLocaleTimeString()}
                    </p>
                  )}
                  {siMe.duty.check_out_time && (
                    <p className="text-xs text-gray-500">
                      🔴 Checked out: {new Date(siMe.duty.check_out_time).toLocaleTimeString()}
                    </p>
                  )}
                </div>
              )}

              {/* Buttons — only for actionable states */}
              <div className="flex gap-2 pt-1">
                {/* Check-In: only when no duty OR assigned but not yet checked in */}
                {(!siMe?.duty || siMe.duty.status === "ASSIGNED") && (
                  <button
                    onClick={handleSiCheckIn}
                    disabled={siCheckLoading}
                    className="flex-1 py-2 bg-[#003087] text-white rounded-lg text-sm font-medium disabled:opacity-50"
                  >
                    {siCheckLoading ? "…" : t("duty.checkIn", "Check In")}
                  </button>
                )}
                {/* Check-Out: only when actively on duty */}
                {siMe?.duty?.status === "ACTIVE" && (
                  <button
                    onClick={handleSiCheckOut}
                    disabled={siCheckLoading}
                    className="flex-1 py-2 bg-red-600 text-white rounded-lg text-sm font-medium disabled:opacity-50"
                  >
                    {siCheckLoading ? "…" : t("duty.checkOut", "Check Out")}
                  </button>
                )}
                {/* Completed — duty is done for today, no further action */}
                {siMe?.duty?.status === "COMPLETED" && (
                  <div className="flex-1 py-2 bg-gray-100 text-gray-500 rounded-lg text-sm font-medium text-center">
                    ✅ Duty completed for today
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <h2 className="font-semibold">
                {t("si.myConstables", "My Constables")} ({constables.length})
              </h2>
              {dashboard?.si_group_id && (
                <span className="text-xs bg-blue-100 text-blue-800 px-2 py-0.5 rounded font-mono">
                  {dashboard.si_group_id}
                </span>
              )}
            </div>
            {constables.map((c: any) => (
              <ConstableRow
                key={c.personnel_id}
                personnelId={c.personnel_id}
                name={c.name}
                badgeId={c.badge_id}
                phone={c.phone}
                siGroupId={c.si_group_id}
                gpsEnabled={c.gps_enabled ?? null}
                networkConnected={c.network_connected ?? null}
                batteryLevel={c.battery_level ?? null}
                isInside={c.is_inside ?? null}
                lastStatusAt={c.last_status_at}
                onClick={() => setSelectedConstable(c)}
              />
            ))}
            {constables.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-4">No constables assigned</p>
            )}
          </div>
        )}

        {tab === "map" && (
          <LiveMap
            officers={mapData}
            officerTrails={officerTrails}
            foodPins={foodPins}
            isOffline={!isOnline}
            height="calc(100vh - 200px)"
          />
        )}

        {tab === "alerts" && (
          <AlertFeed alerts={alerts} onAcknowledge={acknowledgeAlert} />
        )}

        {tab === "food" && (
          <div className="space-y-3">
            <h2 className="font-semibold text-sm">Food Supply Requests</h2>
            {foodRequests.length === 0 ? (
              <p className="text-sm text-gray-400 text-center py-6">No food requests</p>
            ) : (
              foodRequests.map((r) => (
                <div key={r.id} className="bg-white rounded-xl shadow p-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <p className="font-medium text-sm">{r.location_name}</p>
                      <p className="text-xs text-gray-500 mt-0.5 capitalize">
                        {r.food_type} · {r.num_people} people
                      </p>
                    </div>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      r.status === "PENDING" ? "bg-yellow-100 text-yellow-800" :
                      r.status === "PREPARING" ? "bg-blue-100 text-blue-800" :
                      r.status === "DELIVERED" ? "bg-green-100 text-green-800" :
                      "bg-gray-100 text-gray-500"
                    }`}>
                      {r.status}
                    </span>
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    {new Date(r.created_at).toLocaleTimeString()}
                  </p>
                  {r.status === "PENDING" && (
                    <div className="mt-3 flex gap-2">
                      <button
                        onClick={async () => {
                          await fetch(`${BASE_URL}/api/food/requests/${r.id}/status`, {
                            method: "PATCH",
                            headers: { ...headers, "Content-Type": "application/json" },
                            body: JSON.stringify({ status: "PREPARING" }),
                          });
                          fetchFoodRequests();
                        }}
                        className="flex-1 py-2 bg-blue-600 text-white rounded-lg text-xs font-medium"
                      >
                        Start Preparing
                      </button>
                      <button
                        onClick={async () => {
                          await fetch(`${BASE_URL}/api/food/requests/${r.id}/status`, {
                            method: "PATCH",
                            headers: { ...headers, "Content-Type": "application/json" },
                            body: JSON.stringify({ status: "CANCELLED" }),
                          });
                          fetchFoodRequests();
                        }}
                        className="flex-1 py-2 border rounded-lg text-xs font-medium text-red-600"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                  {r.status === "PREPARING" && (
                    <button
                      onClick={async () => {
                        await fetch(`${BASE_URL}/api/food/requests/${r.id}/status`, {
                          method: "PATCH",
                          headers: { ...headers, "Content-Type": "application/json" },
                          body: JSON.stringify({ status: "DELIVERED" }),
                        });
                        fetchFoodRequests();
                      }}
                      className="mt-3 w-full py-2 bg-green-600 text-white rounded-lg text-xs font-medium"
                    >
                      Mark Delivered
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>

      {/* Constable detail modal */}
      {selectedConstable && (
        <div className="fixed inset-0 z-50 flex items-end" onClick={() => setSelectedConstable(null)}>
          <div className="w-full bg-white rounded-t-2xl shadow-2xl p-5 space-y-4 max-h-[85vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-[#003087]">{selectedConstable.name}</h3>
              <button onClick={() => setSelectedConstable(null)} className="text-gray-400 text-2xl leading-none">×</button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-xs text-gray-400 mb-1">Badge</p>
                <p className="font-mono font-bold">{selectedConstable.badge_id || "—"}</p>
              </div>
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-xs text-gray-400 mb-1">Group</p>
                <p className="font-mono font-bold text-blue-700">{selectedConstable.si_group_id || "—"}</p>
              </div>
              <div className="bg-gray-50 rounded-xl p-3 col-span-2">
                <p className="text-xs text-gray-400 mb-1">Phone</p>
                {selectedConstable.phone
                  ? <a href={`tel:${selectedConstable.phone}`} className="font-bold text-blue-700 text-base">📞 {selectedConstable.phone}</a>
                  : <p className="text-gray-500">—</p>}
              </div>
              <div className={`rounded-xl p-3 ${selectedConstable.is_inside === null ? "bg-gray-50" : selectedConstable.is_inside ? "bg-green-50" : "bg-red-50"}`}>
                <p className="text-xs text-gray-400 mb-1">Zone Status</p>
                <p className={`font-bold ${selectedConstable.is_inside === null ? "text-gray-400" : selectedConstable.is_inside ? "text-green-700" : "text-red-700"}`}>
                  {selectedConstable.is_inside === null ? "— No GPS" : selectedConstable.is_inside ? "✅ Inside" : "🔴 Outside"}
                </p>
              </div>
              <div className={`rounded-xl p-3 ${selectedConstable.battery_level === null ? "bg-gray-50" : selectedConstable.battery_level < 20 ? "bg-red-50" : selectedConstable.battery_level < 50 ? "bg-amber-50" : "bg-green-50"}`}>
                <p className="text-xs text-gray-400 mb-1">Battery</p>
                <p className={`font-bold ${selectedConstable.battery_level === null ? "text-gray-400" : selectedConstable.battery_level < 20 ? "text-red-700" : selectedConstable.battery_level < 50 ? "text-amber-700" : "text-green-700"}`}>
                  {selectedConstable.battery_level === null ? "—" : `🔋 ${selectedConstable.battery_level}%`}
                </p>
              </div>
              <div className={`rounded-xl p-3 ${selectedConstable.gps_enabled === null ? "bg-gray-50" : selectedConstable.gps_enabled ? "bg-green-50" : "bg-red-50"}`}>
                <p className="text-xs text-gray-400 mb-1">GPS</p>
                <p className={`font-bold ${selectedConstable.gps_enabled === null ? "text-gray-400" : selectedConstable.gps_enabled ? "text-green-700" : "text-red-700"}`}>
                  {selectedConstable.gps_enabled === null ? "—" : selectedConstable.gps_enabled ? "📡 ON" : "📵 OFF"}
                </p>
              </div>
              <div className={`rounded-xl p-3 ${selectedConstable.network_connected === null ? "bg-gray-50" : selectedConstable.network_connected ? "bg-green-50" : "bg-red-50"}`}>
                <p className="text-xs text-gray-400 mb-1">Network</p>
                <p className={`font-bold ${selectedConstable.network_connected === null ? "text-gray-400" : selectedConstable.network_connected ? "text-green-700" : "text-red-700"}`}>
                  {selectedConstable.network_connected === null ? "—" : selectedConstable.network_connected ? "🌐 Online" : "📴 Offline"}
                </p>
              </div>
            </div>
            {selectedConstable.last_status_at && (
              <p className="text-xs text-gray-400 text-center">
                Last status update: {new Date(selectedConstable.last_status_at).toLocaleString()}
              </p>
            )}
          </div>
        </div>
      )}

      {/* Rating modal */}
      {ratingTarget && (
        <RatingModal
          personnelId={ratingTarget.personnelId}
          personnelName={ratingTarget.personnelName}
          dutyId={ratingTarget.dutyId}
          rateEndpoint="/api/si/rate-constable"
          onClose={() => setRatingTarget(null)}
          onSuccess={() => setRatingTarget(null)}
        />
      )}
    </div>
  );
}
