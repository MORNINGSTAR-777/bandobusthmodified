/**
 * ConstableDashboard — duty card + check-in/out + free time + offline additions.
 * NO MAP — duty card only per spec.
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import { OfflineBanner } from "@/components/OfflineBanner";
import { FreeTimeModal } from "@/components/FreeTimeModal";
import { AlertFeed } from "@/components/AlertFeed";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { useOfflineSync } from "@/hooks/useOfflineSync";
import { useLocationTracker } from "@/hooks/useLocationTracker";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { haversineDistance } from "@/utils/geofence";
import { saveDutyCache, getQueueCounts } from "@/utils/offlineDB";
import { LanguageSelector } from "@/components/LanguageSelector";
import { getPosition, startBackgroundTracking, checkGpsEnabled, checkGpsReady, openGpsSettings, type GpsStatus } from "@/lib/gps";

const BASE_URL = "";

const FOOD_TYPES = ["Food", "Water", "Snacks", "Tea"];

/**
 * Food request is only allowed during official meal/break windows:
 *   Morning  09:00 – 10:00
 *   Lunch    13:00 – 15:00
 *   Night    20:00 – 21:00
 */
function isFoodWindow(): boolean {
  const h = new Date().getHours();
  const m = new Date().getMinutes();
  const mins = h * 60 + m;
  return (
    (mins >= 9 * 60     && mins < 10 * 60) ||  // 09:00 – 10:00
    (mins >= 13 * 60    && mins < 15 * 60) ||  // 13:00 – 15:00
    (mins >= 20 * 60    && mins < 21 * 60)      // 20:00 – 21:00
  );
}

function nextFoodWindowLabel(): string {
  const h = new Date().getHours();
  if (h < 9)  return "Available from 9:00 AM";
  if (h < 13) return "Available from 1:00 PM";
  if (h < 20) return "Available from 8:00 PM";
  return "Available tomorrow 9:00 AM";
}

interface DutyCard {
  duty_id: string;
  location_name: string;
  duty_start: string;
  duty_end: string;
  geofence_radius_m: number;
  latitude: number;
  longitude: number;
  si_group_id: string | null;
  zone_color_hex: string;
  status: string;
}

interface MeData {
  personnel_id: string;
  name: string;
  badge_id: string;
  role: string;
  supervisor_name: string;
  duty: DutyCard | null;
}

export default function ConstableDashboard() {
  const { t } = useTranslation();
  const { token, logout } = useAuthStore();
  const [me, setMe] = useState<MeData | null>(null);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [showFreeTimeModal, setShowFreeTimeModal] = useState(false);
  const [freeTimeCountdown, setFreeTimeCountdown] = useState<number | null>(null);
  const [currentPosition, setCurrentPosition] = useState<{ lat: number; lng: number } | null>(null);
  const [queueCounts, setQueueCounts] = useState({ locations: 0, violations: 0 });
  const [lastGpsTime, setLastGpsTime] = useState<Date | null>(null);
  const [showFoodModal, setShowFoodModal] = useState(false);
  const [foodType, setFoodType] = useState("Food");
  const [foodPeople, setFoodPeople] = useState(1);
  const [foodLoading, setFoodLoading] = useState(false);
  const [foodWindowOpen, setFoodWindowOpen] = useState(isFoodWindow());
  const [foodSent, setFoodSent] = useState(false);
  const [sosLoading, setSosLoading] = useState(false);
  const [sosSent, setSosSent] = useState(false);

  // ── GPS prompt state ──────────────────────────────────────────────────────
  const [gpsStatus, setGpsStatus] = useState<GpsStatus>("ok");
  const [gpsChecking, setGpsChecking] = useState(false);

  // ── Zone exit alarm state ─────────────────────────────────────────────────
  const [alarmActive, setAlarmActive] = useState(false);
  const [alarmMuted, setAlarmMuted] = useState(false);
  const alarmMutedRef = useRef(false);
  const alarmIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const stopAlarmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

  usePushNotifications(); // register FCM token on every login

  const { syncOfflineQueue, syncing, remaining, lastSyncedCount } = useOfflineSync();
  const { isOnline } = useNetworkStatus(syncOfflineQueue);

  // Real device state — read from hardware, never faked
  const batteryLevelRef = useRef<number | null>(null);
  const gpsDeniedRef    = useRef<boolean>(false);
  const gpsActiveRef    = useRef<boolean>(false); // true once we get at least one fix
  const bgGpsStopRef    = useRef<(() => void) | null>(null);

  // Subscribe to Battery API once on mount
  useEffect(() => {
    if (!("getBattery" in navigator)) return;
    (navigator as any).getBattery().then((bat: any) => {
      batteryLevelRef.current = Math.round(bat.level * 100);
      bat.addEventListener("levelchange", () => {
        batteryLevelRef.current = Math.round(bat.level * 100);
      });
    }).catch(() => {});
  }, []);

  // Re-check food window every minute so the button appears/disappears automatically
  useEffect(() => {
    const iv = setInterval(() => setFoodWindowOpen(isFoodWindow()), 60_000);
    return () => clearInterval(iv);
  }, []);

  // ── GPS readiness check — runs on mount + when app returns to foreground ───
  const runGpsCheck = useCallback(async () => {
    setGpsChecking(true);
    const status = await checkGpsReady();
    setGpsStatus(status);
    setGpsChecking(false);
  }, []);

  useEffect(() => {
    runGpsCheck();
    // Re-check when user returns from Settings (page becomes visible again)
    const onVisible = () => { if (document.visibilityState === "visible") runGpsCheck(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [runGpsCheck]);

  const dutyId = me?.duty?.duty_id || null;

  // ── Audio Unlock (Required by browsers to play sound) ─────────────────────
  const unlockAudio = useCallback(() => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      ctx.resume();
    }
    // Play silent beep to fully unlock
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);
    gain.gain.value = 0;
    osc.start(ctx.currentTime);
    osc.stop(ctx.currentTime + 0.1);
  }, []);

  useEffect(() => {
    // Unlock audio on first user interaction
    const handleInteraction = () => {
      unlockAudio();
      document.removeEventListener("click", handleInteraction);
      document.removeEventListener("touchstart", handleInteraction);
    };
    document.addEventListener("click", handleInteraction);
    document.addEventListener("touchstart", handleInteraction);
    return () => {
      document.removeEventListener("click", handleInteraction);
      document.removeEventListener("touchstart", handleInteraction);
    };
  }, [unlockAudio]);

  // ── Alarm helpers ─────────────────────────────────────────────────────────
  const playBeep = useCallback(() => {
    if (alarmMutedRef.current) return;
    try {
      if (!audioCtxRef.current) {
        audioCtxRef.current = new (
          window.AudioContext || (window as any).webkitAudioContext
        )();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = "square";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.4, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.7);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 0.7);
    } catch { /* Audio API not supported */ }
  }, []);

  const stopAlarm = useCallback(() => {
    if (alarmIntervalRef.current) {
      clearInterval(alarmIntervalRef.current);
      alarmIntervalRef.current = null;
    }
    setAlarmActive(false);
    setAlarmMuted(false);
    alarmMutedRef.current = false;
  }, []);

  const startAlarm = useCallback(() => {
    if (alarmIntervalRef.current) return; // already sounding
    setAlarmActive(true);
    playBeep();
    alarmIntervalRef.current = setInterval(playBeep, 800); // Faster, more urgent beeping
  }, [playBeep]);

  const muteAlarm = useCallback(() => {
    setAlarmMuted(true);
    alarmMutedRef.current = true;
  }, []);

  // Called every location ping with consecutive outside count from server
  const handleConsecutiveOutside = useCallback((count: number) => {
    if (count >= 1) {
      if (stopAlarmTimeoutRef.current) {
        clearTimeout(stopAlarmTimeoutRef.current);
        stopAlarmTimeoutRef.current = null;
      }
      startAlarm();
    } else if (count === 0) {
      // officer back inside — wait 30 seconds before stopping
      if (!stopAlarmTimeoutRef.current && alarmIntervalRef.current) {
        stopAlarmTimeoutRef.current = setTimeout(() => {
          stopAlarm();
          stopAlarmTimeoutRef.current = null;
        }, 30_000);
      }
    }
  }, [startAlarm, stopAlarm]);

  const handleInsideChange = useCallback((_inside: boolean) => {
    // Inside/outside state is handled via handleConsecutiveOutside
  }, []);

  useLocationTracker({
    isOnline,
    dutyId,
    onInsideChange: handleInsideChange,
    onConsecutiveOutside: handleConsecutiveOutside,
  });

  // Current distance from zone
  const distanceFromZone = me?.duty && currentPosition
    ? Math.round(haversineDistance(
        currentPosition.lat, currentPosition.lng,
        me.duty.latitude, me.duty.longitude
      ))
    : null;

  const fetchMe = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/officer/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data: MeData = await res.json();
        setMe(data);
        // Cache duty for offline use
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
            event_name: "",
            supervisor_name: data.supervisor_name,
            cached_at: new Date().toISOString(),
          });
        }
      }
    } catch { /* offline */ }
  }, [token]);

  const fetchAlerts = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/officer/alerts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setAlerts(await res.json());
    } catch { /* offline */ }
  }, [token]);

  // Send real battery + GPS + network status to backend
  const sendDeviceStatus = useCallback(async () => {
    if (!token || !isOnline) return;
    const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    const networkType: string = navigator.onLine
      ? (conn?.effectiveType || conn?.type || "wifi")
      : "none";
    // GPS is ON if:
    //   a) we already received a fix (gpsActiveRef), OR
    //   b) permission is granted but first fix not yet arrived (checkGpsEnabled)
    // This ensures the FIRST ping reports "on" immediately, not after first fix arrives.
    let gpsEnabled = gpsActiveRef.current && !gpsDeniedRef.current;
    if (!gpsEnabled && !gpsDeniedRef.current) {
      gpsEnabled = await checkGpsEnabled();
    }
    const battery = batteryLevelRef.current; // null when Battery API unavailable — that's fine
    try {
      await fetch(`${BASE_URL}/api/officer/device-status`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          gps_enabled: gpsEnabled,
          network_type: networkType,
          ...(battery !== null && { battery_level: battery }),
        }),
      });
    } catch { /* offline — useOfflineSync will retry */ }
  }, [token, isOnline]);

  useEffect(() => {
    fetchMe();
    fetchAlerts();
    // Background GPS tracking — works even when phone is locked on Android
    let stopBgGps = () => {};
    startBackgroundTracking(
      (pos) => {
        gpsActiveRef.current = true;
        gpsDeniedRef.current = false;
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        setCurrentPosition({ lat, lng });
        setLastGpsTime(new Date());

        // Instant local geofence check
        if (me?.duty?.status === "ACTIVE" && me.duty.latitude && me.duty.longitude) {
          const dist = haversineDistance(
            lat, lng,
            me.duty.latitude, me.duty.longitude
          );
          if (dist > me.duty.geofence_radius_m) {
            startAlarm(); // Trigger instantly without waiting for server poll
            if (stopAlarmTimeoutRef.current) {
              clearTimeout(stopAlarmTimeoutRef.current);
              stopAlarmTimeoutRef.current = null;
            }
          } else {
            // Back inside: start the 30s stop timer if not already running
            if (!stopAlarmTimeoutRef.current && alarmIntervalRef.current) {
              stopAlarmTimeoutRef.current = setTimeout(() => {
                stopAlarm();
                stopAlarmTimeoutRef.current = null;
              }, 30_000);
            }
          }
        }
      },
      (err) => { if (err?.code === 1) gpsDeniedRef.current = true; },
      { distanceFilter: 10 }, // More sensitive for instant triggering
    ).then((stop) => {
      stopBgGps = stop;
      bgGpsStopRef.current = stop;
    });
    // Update queue counts
    const queueInterval = setInterval(async () => {
      const c = await getQueueCounts();
      setQueueCounts(c);
    }, 5000);
    return () => {
      stopBgGps();
      clearInterval(queueInterval);
    };
  }, [fetchMe, fetchAlerts]);

  // Send device status immediately on mount, then every 30 s
  useEffect(() => {
    sendDeviceStatus();
    const iv = setInterval(sendDeviceStatus, 30_000);
    return () => clearInterval(iv);
  }, [sendDeviceStatus]);

  const handleCheckIn = async () => {
    if (!token) return;
    setLoading(true);
    try {
      // Use last known position or get fresh GPS; fallback to 0,0 so server check-in always works
      let pos = currentPosition ?? { lat: 0, lng: 0 };
      if (!currentPosition) {
        try {
          const p = await getPosition({ highAccuracy: true, maxAge: 30_000, timeout: 8_000 });
          pos = { lat: p.coords.latitude, lng: p.coords.longitude };
        } catch { /* use fallback 0,0 */ }
      }
      const res = await fetch(`${BASE_URL}/api/officer/checkin`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ latitude: pos.lat, longitude: pos.lng }),
      });
      if (res.ok) fetchMe();
    } finally { setLoading(false); }
  };

  const handleSOS = async () => {
    if (!token) return;
    if (!window.confirm("Send emergency SOS? Admin will be immediately notified.")) return;
    setSosLoading(true);
    try {
      await fetch(`${BASE_URL}/api/officer/sos`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      setSosSent(true);
      setTimeout(() => setSosSent(false), 60_000);
    } finally { setSosLoading(false); }
  };

  const handleFoodRequest = async () => {
    if (!token || !me?.duty) return;
    setFoodLoading(true);
    try {
      await fetch(`${BASE_URL}/api/food/request`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          location_name: me.duty.location_name,
          latitude: me.duty.latitude,
          longitude: me.duty.longitude,
          num_people: foodPeople,
          food_type: foodType.toLowerCase(),
          duty_id: me.duty.duty_id,
        }),
      });
      setFoodSent(true);
      setShowFoodModal(false);
      setTimeout(() => setFoodSent(false), 5000);
    } finally {
      setFoodLoading(false);
    }
  };

  const handleCheckOut = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/officer/checkout`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) fetchMe();
    } finally { setLoading(false); }
  };

  // Free time countdown
  useEffect(() => {
    if (freeTimeCountdown === null) return;
    if (freeTimeCountdown <= 0) {
      setFreeTimeCountdown(null);
      return;
    }
    const t = setTimeout(() => setFreeTimeCountdown((v) => (v || 0) - 1), 1000);
    return () => clearTimeout(t);
  }, [freeTimeCountdown]);

  const formatCountdown = (sec: number) => {
    const m = Math.floor(sec / 60).toString().padStart(2, "0");
    const s = (sec % 60).toString().padStart(2, "0");
    return `${m}:${s}`;
  };

  // ── GPS blocking prompt ───────────────────────────────────────────────────
  if (gpsStatus !== "ok") {
    const isHardwareOff = gpsStatus === "hardware_off";
    return (
      <div className="min-h-screen bg-[#003087] flex flex-col items-center justify-center px-6 text-white text-center gap-6">
        <img src="/logo.png" alt="AP Police" className="w-20 h-20 object-contain rounded-full bg-white/10 p-2" />
        <div className="text-5xl">{isHardwareOff ? "📍" : "🔒"}</div>
        <div>
          <h1 className="text-2xl font-extrabold mb-2">
            {isHardwareOff ? "GPS is Turned Off" : "Location Permission Required"}
          </h1>
          <p className="text-blue-200 text-sm leading-relaxed">
            {isHardwareOff
              ? "This app needs GPS to track your duty location. Please turn on Location Services in your device Settings."
              : "This app needs Location permission to monitor your duty. Please allow Location access when prompted."}
          </p>
        </div>
        <button
          onClick={async () => {
            if (isHardwareOff) {
              openGpsSettings();
            } else {
              await runGpsCheck();
            }
          }}
          className="w-full max-w-xs py-4 bg-white text-[#003087] rounded-2xl font-extrabold text-base shadow-lg active:bg-gray-100"
        >
          {isHardwareOff ? "Open Location Settings" : "Allow GPS Permission"}
        </button>
        {gpsChecking && (
          <p className="text-blue-300 text-sm animate-pulse">Checking GPS…</p>
        )}
        <button
          onClick={runGpsCheck}
          className="text-blue-300 text-sm underline"
        >
          I've enabled it — Re-check
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <OfflineBanner
        isOnline={isOnline}
        syncing={syncing}
        lastSyncedCount={lastSyncedCount}
        onSyncNow={syncOfflineQueue}
      />

      {/* Header */}
      <header className="bg-[#003087] text-white px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="AP Police" className="w-7 h-7 object-contain rounded-full bg-white/10 p-0.5" />
          <span className="font-bold text-sm">Smart Bandobust</span>
          {!isOnline && (
            <span className="bg-red-500 text-white text-xs px-2 py-0.5 rounded-full font-bold">
              OFFLINE MODE
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <LanguageSelector />
          <button
            onClick={logout}
            className="text-xs bg-white/20 px-2 py-1 rounded hover:bg-white/30"
          >
            {t("auth.logout", "Logout")}
          </button>
        </div>
      </header>

      <div className="p-4 space-y-4 max-w-md mx-auto">

        {/* Offline stats */}
        {!isOnline && (
          <div className="bg-yellow-50 border border-yellow-300 rounded-lg p-3 text-sm space-y-1">
            <p className="text-yellow-800 font-medium">
              ⚠️ No Internet — Offline Mode Active. Data is being saved locally.
            </p>
            <p className="text-yellow-700">
              Queued: {queueCounts.locations} location pings | {queueCounts.violations} violations
            </p>
            {lastGpsTime && (
              <p className="text-yellow-700">
                Last GPS: {lastGpsTime.toLocaleTimeString()}
              </p>
            )}
          </div>
        )}

        {/* Duty card */}
        {me?.duty ? (
          <div
            className="bg-white rounded-xl shadow p-4 border-t-4"
            style={{ borderTopColor: me.duty.zone_color_hex || "#003087" }}
          >
            <div className="flex items-start justify-between mb-3">
              <h2 className="font-bold text-base text-[#003087]">
                {t("officer.dutyCard", "Duty Card")}
              </h2>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                  me.duty.status === "ACTIVE"
                    ? "bg-green-100 text-green-800"
                    : "bg-blue-100 text-blue-800"
                }`}
              >
                {me.duty.status}
              </span>
            </div>

            {/* ── VENUE HIGHLIGHT CARD ─────────────────────────────────── */}
            <div
              className="rounded-xl px-4 py-3 mb-3 flex items-center justify-between gap-3"
              style={{ background: `linear-gradient(135deg, ${me.duty.zone_color_hex || "#003087"}18, ${me.duty.zone_color_hex || "#003087"}35)`, border: `2px solid ${me.duty.zone_color_hex || "#003087"}` }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-2xl flex-shrink-0">📍</span>
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-gray-500 mb-0.5">
                    {t("officer.assignedVenue", "Assigned Venue")}
                  </p>
                  <p
                    className="font-extrabold text-base leading-tight break-words"
                    style={{ color: me.duty.zone_color_hex || "#003087" }}
                  >
                    {me.duty.location_name}
                  </p>
                  {distanceFromZone !== null && (
                    <span
                      className={`inline-block mt-1 text-xs font-bold px-2 py-0.5 rounded-full ${
                        distanceFromZone > me.duty.geofence_radius_m
                          ? "bg-red-100 text-red-700"
                          : "bg-green-100 text-green-700"
                      }`}
                    >
                      {distanceFromZone > me.duty.geofence_radius_m ? "🔴" : "✅"} {distanceFromZone}m away
                    </span>
                  )}
                </div>
              </div>
              <a
                href={`https://maps.google.com/?q=${me.duty.latitude},${me.duty.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-shrink-0 flex flex-col items-center gap-0.5 bg-white rounded-lg px-3 py-2 shadow-sm active:bg-gray-50"
                style={{ border: `1.5px solid ${me.duty.zone_color_hex || "#003087"}` }}
              >
                <span className="text-xl">🗺️</span>
                <span className="text-[10px] font-bold" style={{ color: me.duty.zone_color_hex || "#003087" }}>Navigate</span>
              </a>
            </div>
            {/* ─────────────────────────────────────────────────────────── */}

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">{t("officer.start", "Start")}</span>
                <span>{new Date(me.duty.duty_start).toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">{t("officer.end", "End")}</span>
                <span>{new Date(me.duty.duty_end).toLocaleString()}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">{t("officer.supervisor", "Supervisor")}</span>
                <span className="font-medium">{me.supervisor_name || "—"}</span>
              </div>
            </div>

            {/* Action buttons */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              {me.duty.status === "ASSIGNED" && (
                <button
                  onClick={handleCheckIn}
                  disabled={loading}
                  className="col-span-2 py-3 bg-green-600 text-white rounded-lg font-semibold text-sm disabled:opacity-50"
                >
                  {loading ? "…" : t("officer.checkIn", "Check In")}
                </button>
              )}
              {me.duty.status === "ACTIVE" && (
                <>
                  <button
                    onClick={handleCheckOut}
                    disabled={loading}
                    className="col-span-2 py-3 bg-red-600 text-white rounded-lg font-semibold text-sm disabled:opacity-50"
                  >
                    {loading ? "…" : t("officer.checkOut", "Check Out")}
                  </button>
                  {foodWindowOpen ? (
                    <button
                      onClick={() => setShowFoodModal(true)}
                      className="col-span-2 py-2.5 bg-green-600 text-white rounded-lg font-semibold text-sm"
                    >
                      🍱 {t("food.requestFood", "Request Food / Water")}
                    </button>
                  ) : (
                    <div className="col-span-2 text-center py-2 text-xs text-gray-400 bg-gray-50 rounded-lg">
                      🍱 Food request not available — {nextFoodWindowLabel()}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl shadow p-6 text-center">
            <p className="text-gray-500 text-sm">{t("officer.noDuty", "No active duty assigned")}</p>
          </div>
        )}

        {/* Zone Exit Alarm Banner — shown when consecutive outside >= 2 */}
        {alarmActive && (
          <div className={`w-full rounded-xl p-4 flex items-center justify-between shadow-lg border-2 ${
            alarmMuted
              ? "bg-yellow-50 border-yellow-400 text-yellow-800"
              : "bg-red-600 border-red-700 text-white animate-pulse"
          }`}>
            <div className="flex items-center gap-2">
              <span className="text-xl">{alarmMuted ? "🔕" : "🚨"}</span>
              <div>
                <p className="font-bold text-sm">
                  {alarmMuted ? "Alarm muted — return to zone" : "ZONE EXIT ALARM"}
                </p>
                <p className={`text-xs ${alarmMuted ? "text-yellow-700" : "text-red-100"}`}>
                  {alarmMuted ? "Alarm will stop automatically" : "You are outside your assigned zone!"}
                </p>
              </div>
            </div>
            <button
              onClick={alarmMuted ? undefined : muteAlarm}
              disabled={alarmMuted}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                alarmMuted
                  ? "bg-yellow-200 text-yellow-600 cursor-default"
                  : "bg-white text-red-600 active:scale-95"
              }`}
            >
              {alarmMuted ? "Muted" : "Mute"}
            </button>
          </div>
        )}

        {/* SOS Emergency Button — always visible */}
        <button
          onClick={handleSOS}
          disabled={sosLoading || sosSent}
          className={`w-full py-4 rounded-xl font-bold text-base shadow-lg flex items-center justify-center gap-2 transition-all ${
            sosSent
              ? "bg-green-600 text-white"
              : "bg-red-600 text-white active:scale-95"
          } disabled:opacity-60`}
        >
          {sosLoading ? "Sending SOS…" : sosSent ? "✅ SOS Sent — Admin Notified" : "🆘 EMERGENCY SOS"}
        </button>

        {/* Alerts */}
        <div className="bg-white rounded-xl shadow p-4">
          <h3 className="font-semibold text-sm mb-3">{t("officer.alerts", "Alerts")}</h3>
          <AlertFeed alerts={alerts} />
        </div>
      </div>


      {/* Food request success toast */}
      {foodSent && (
        <div className="fixed bottom-4 left-4 right-4 bg-green-600 text-white rounded-xl p-3 text-sm text-center font-medium z-50">
          ✅ Food request sent! Your supervisor has been notified.
        </div>
      )}

      {/* Food request modal */}
      {showFoodModal && (
        <div className="fixed inset-0 bg-black/50 flex items-end justify-center z-50">
          <div className="bg-white rounded-t-2xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold mb-4">{t("food.requestFood", "Request Food / Water")}</h2>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-gray-700">Type</label>
                <div className="flex gap-2 mt-1">
                  {FOOD_TYPES.map((f) => (
                    <button
                      key={f}
                      onClick={() => setFoodType(f)}
                      className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                        foodType === f
                          ? "bg-[#003087] text-white border-[#003087]"
                          : "bg-white text-gray-700 border-gray-300"
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-sm font-medium text-gray-700">
                  {t("food.numberOfPeople", "Number of People")}
                </label>
                <div className="flex items-center gap-3 mt-1">
                  <button
                    onClick={() => setFoodPeople((v) => Math.max(1, v - 1))}
                    className="w-8 h-8 rounded-full bg-gray-200 font-bold text-lg"
                  >
                    −
                  </button>
                  <span className="text-xl font-bold w-8 text-center">{foodPeople}</span>
                  <button
                    onClick={() => setFoodPeople((v) => Math.min(50, v + 1))}
                    className="w-8 h-8 rounded-full bg-gray-200 font-bold text-lg"
                  >
                    +
                  </button>
                </div>
              </div>
              {me?.duty && (
                <p className="text-xs text-gray-500">
                  Location: {me.duty.location_name}
                </p>
              )}
            </div>
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => setShowFoodModal(false)}
                className="flex-1 py-2.5 border rounded-xl text-sm font-medium"
              >
                {t("common.cancel", "Cancel")}
              </button>
              <button
                onClick={handleFoodRequest}
                disabled={foodLoading || !me?.duty}
                className="flex-1 py-2.5 bg-green-600 text-white rounded-xl text-sm font-medium disabled:opacity-50"
              >
                {foodLoading ? "Sending…" : "Send Request"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
