import { useState, useEffect, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore, useDutyStore, useLangStore, getGeofenceStatus, formatDuration, haversineMeters } from "@/store";
import { getPosition, startBackgroundTracking } from "@/lib/gps";

const BASE_URL = "";
import DutyMap from "@/components/DutyMap";
import FoodRequestPanel from "@/components/FoodRequestPanel";
import {
  Shield, LogOut, Bell, Map, ClipboardCheck, User, Globe, X,
  Navigation, Activity, Clock, AlertTriangle,
  UtensilsCrossed, Siren, VolumeX, Volume2,
} from "lucide-react";

type Tab = "duty" | "map" | "food" | "alerts" | "profile";

// ── Audio helpers ─────────────────────────────────────────────────────────────

function playBeep(type: "warning" | "alert" | "sos" = "warning") {
  try {
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const makeBeep = (freq: number, startAt: number, duration: number, volume: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = freq;
      osc.type = "square";
      gain.gain.setValueAtTime(volume, startAt);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + duration);
      osc.start(startAt);
      osc.stop(startAt + duration);
    };
    if (type === "sos") {
      for (let i = 0; i < 3; i++) makeBeep(1400, ctx.currentTime + i * 0.35, 0.25, 0.9);
      for (let i = 0; i < 3; i++) makeBeep(900, ctx.currentTime + 1.1 + i * 0.6, 0.5, 0.9);
      for (let i = 0; i < 3; i++) makeBeep(1400, ctx.currentTime + 3.0 + i * 0.35, 0.25, 0.9);
    } else if (type === "alert") {
      makeBeep(1200, ctx.currentTime, 0.45, 0.8);
      makeBeep(1000, ctx.currentTime + 0.55, 0.45, 0.8);
      makeBeep(800, ctx.currentTime + 1.1, 0.45, 0.8);
    } else {
      makeBeep(880, ctx.currentTime, 0.4, 0.7);
      makeBeep(1100, ctx.currentTime + 0.5, 0.3, 0.6);
    }
  } catch { /* Silently fail */ }
}

let _alarmInterval: ReturnType<typeof setInterval> | null = null;

function startContinuousAlarm() {
  if (_alarmInterval !== null) return;
  const fire = () => {
    try {
      const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const makeBeep = (freq: number, start: number, dur: number, vol: number) => {
        const o = ctx.createOscillator(); const g = ctx.createGain();
        o.connect(g); g.connect(ctx.destination);
        o.frequency.value = freq; o.type = "square";
        g.gain.setValueAtTime(vol, start);
        g.gain.exponentialRampToValueAtTime(0.001, start + dur);
        o.start(start); o.stop(start + dur);
      };
      makeBeep(1100, ctx.currentTime,        0.3, 0.85);
      makeBeep(800,  ctx.currentTime + 0.35, 0.3, 0.85);
      makeBeep(1100, ctx.currentTime + 0.7,  0.3, 0.85);
    } catch {}
  };
  fire();
  _alarmInterval = setInterval(fire, 4000);
}

function stopContinuousAlarm() {
  if (_alarmInterval !== null) {
    clearInterval(_alarmInterval);
    _alarmInterval = null;
  }
}

// ── Notification helpers ──────────────────────────────────────────────────────

function requestNotificationPermission() {
  if ("Notification" in window && Notification.permission === "default") {
    Notification.requestPermission();
  }
}

function showNotification(title: string, body: string, urgency: "sos" | "high" | "normal" = "normal") {
  if (!("Notification" in window) || Notification.permission !== "granted") return;
  const icon = "/logo.png";
  const n = new Notification(title, { body, icon, requireInteraction: urgency !== "normal", silent: false });
  setTimeout(() => n.close(), urgency === "sos" ? 30000 : urgency === "high" ? 15000 : 8000);
}

// ── GPS polling interval (ms) ─────────────────────────────────────────────────
// 10 seconds matches a typical native app location update cadence.
// Lower = more battery drain. Raise to 15000 if battery is a concern.
const GPS_POLL_INTERVAL_MS = 10_000;

// ─────────────────────────────────────────────────────────────────────────────

export default function OfficerDashboard() {
  const { t, i18n } = useTranslation();
  const { personnelId, name, logout, token, role } = useAuthStore();
  const {
    myDuty, fetchMyDuty, myAlerts, fetchMyAlerts,
    inAppAlerts, dismissInAppAlert,
    submitLocationUpdate, updateLocation, checkIn, checkOut, sendSos,
    addFrontendAlert, liveLocations,
  } = useDutyStore();
  const { language, setLanguage } = useLangStore();

  const [activeTab, setActiveTab] = useState<Tab>("duty");

  const [myLat, setMyLat]         = useState<number | null>(null);
  const [myLng, setMyLng]         = useState<number | null>(null);
  const [myAccuracy, setMyAccuracy] = useState<number | null>(null);
  const [mySpeed, setMySpeed]     = useState<number | null>(null);
  const [locationOk, setLocationOk] = useState(false);
  const [gpsDenied, setGpsDenied] = useState(false);
  const [gpsRetrying, setGpsRetrying] = useState(false); // new: shows "Retrying…" badge

  const [checkingIn, setCheckingIn]   = useState(false);
  const [checkingOut, setCheckingOut] = useState(false);
  const [sosLoading, setSosLoading]   = useState(false);
  const [sosSent, setSosSent]         = useState(false);
  const [beepMuted, setBeepMuted]     = useState(false);
  const [, forceUpdate]               = useState(0);
  const [freeTimeLoading, setFreeTimeLoading] = useState(false);
  const [freeTimeStatus, setFreeTimeStatus] = useState<"idle"|"pending"|"approved"|"denied">("idle");

  // refs that survive re-renders without triggering them
  const pollTimerRef    = useRef<ReturnType<typeof setInterval> | null>(null);
  const noMovRef        = useRef<ReturnType<typeof setInterval> | null>(null);
  const tickRef         = useRef<ReturnType<typeof setInterval> | null>(null);
  const beepRef         = useRef(false);
  const beepMutedRef    = useRef(false);
  const myLocRef        = useRef(liveLocations.find((l) => l.personnelId === personnelId));
  const lastMovTs       = useRef(Date.now());
  const latRef          = useRef<number | null>(null);
  const lngRef          = useRef<number | null>(null);
  // track whether a GPS poll is already in-flight so we don't stack calls
  const gpsInflight     = useRef(false);
  // cleanup function returned by startBackgroundTracking
  const bgGpsStopRef    = useRef<(() => void) | null>(null);
  const wakeLockRef     = useRef<any>(null);
  const [bgWarning, setBgWarning] = useState(false);

  // ── Battery + Network monitoring ─────────────────────────────────────────────
  const batteryLevelRef  = useRef<number | null>(null);
  const networkTypeRef   = useRef<string>("wifi");

  useEffect(() => {
    // Battery API (Chrome/Android; silently skipped on iOS/Firefox)
    if ("getBattery" in navigator) {
      (navigator as any).getBattery().then((bat: any) => {
        batteryLevelRef.current = Math.round(bat.level * 100);
        bat.addEventListener("levelchange", () => {
          batteryLevelRef.current = Math.round(bat.level * 100);
        });
      }).catch(() => {});
    }
    // Network type
    const conn = (navigator as any).connection || (navigator as any).mozConnection || (navigator as any).webkitConnection;
    if (conn) {
      networkTypeRef.current = conn.effectiveType || conn.type || "wifi";
      conn.addEventListener("change", () => {
        networkTypeRef.current = conn.effectiveType || conn.type || "wifi";
      });
    }
  }, []);

  useEffect(() => { beepMutedRef.current = beepMuted; }, [beepMuted]);

  const myLoc         = liveLocations.find((l) => l.personnelId === personnelId);
  const unreadAlerts  = inAppAlerts.length + myAlerts.filter((a) => a.status === "PENDING").length;
  const geofenceStatus = getGeofenceStatus(myLoc);

  useEffect(() => {
    if (geofenceStatus === "inside") {
      stopContinuousAlarm();
      setBeepMuted(false);
      beepRef.current = false;
    }
  }, [geofenceStatus]);

  useEffect(() => { myLocRef.current = myLoc; }, [myLoc]);

  // ── Data fetching ───────────────────────────────────────────────────────────
  useEffect(() => {
    requestNotificationPermission();
    fetchMyDuty();
    fetchMyAlerts();
    const dutyInterval  = setInterval(fetchMyDuty,   30_000);
    const alertInterval = setInterval(fetchMyAlerts, 20_000);
    return () => { clearInterval(dutyInterval); clearInterval(alertInterval); };
  }, []);

  // ── Wake Lock — keep screen on while checked in ──────────────────────────────
  const isActivelyOnDuty = !!(myDuty?.check_in_time && !myDuty?.check_out_time);

  useEffect(() => {
    if (!("wakeLock" in navigator)) return;
    if (isActivelyOnDuty) {
      (navigator as any).wakeLock.request("screen").then((lock: any) => {
        wakeLockRef.current = lock;
        lock.addEventListener("release", () => { wakeLockRef.current = null; });
      }).catch(() => {});
    } else {
      wakeLockRef.current?.release().catch(() => {});
      wakeLockRef.current = null;
    }
  }, [isActivelyOnDuty]);

  // Re-acquire wake lock when screen wakes up; warn that GPS was paused
  useEffect(() => {
    const onVisibility = async () => {
      if (document.visibilityState !== "visible") return;
      const { myDuty: duty } = useDutyStore.getState();
      const onDuty = !!(duty?.check_in_time && !duty?.check_out_time);
      if (onDuty) {
        // Screen was locked / app was backgrounded — re-acquire wake lock
        if (!wakeLockRef.current && "wakeLock" in navigator) {
          try {
            wakeLockRef.current = await (navigator as any).wakeLock.request("screen");
          } catch { /* denied */ }
        }
        setBgWarning(true);
        setTimeout(() => setBgWarning(false), 10_000);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Core GPS handler (shared by both coarse fix and poll loop) ─────────────
  const handlePos = useCallback(async (pos: GeolocationPosition) => {
    gpsInflight.current = false;
    const { latitude: lat, longitude: lng, accuracy, speed } = pos.coords;
    setMyLat(lat);
    setMyLng(lng);
    setLocationOk(true);
    setGpsDenied(false);
    setGpsRetrying(false);
    setMyAccuracy(Math.round(accuracy));
    setMySpeed(speed && speed > 0 ? speed : null);
    latRef.current = lat;
    lngRef.current = lng;
    if (!personnelId) return;
    updateLocation({
      personnelId: personnelId, lat, lng, accuracy,
      insideGeofence: false, lastUpdate: new Date().toISOString(), speed: speed || 0,
    });
    await submitLocationUpdate(lat, lng, accuracy, speed || 0);
    lastMovTs.current = Date.now();
  }, [personnelId, updateLocation, submitLocationUpdate]);

  // ── Single GPS poll — one getCurrentPosition call ──────────────────────────
  // We call this on an interval instead of using watchPosition.
  // Reasons:
  //   1. watchPosition's internal timeout fires repeatedly on slow GPS → stuck UI
  //   2. iOS Safari kills watchPosition sessions in background/low-power mode
  //   3. getCurrentPosition lets US control retry timing, not the browser
  //   4. maximumAge:10000 lets the OS return a recent cached fix instantly while
  //      the satellite lock catches up — same behaviour native apps use
  const doPoll = useCallback(() => {
    if (!personnelId) return;
    if (gpsInflight.current) return; // previous call still pending — skip
    gpsInflight.current = true;

    // Use Capacitor Geolocation on Android APK, web API on browser
    getPosition({ highAccuracy: true, maxAge: 10_000, timeout: 8_000 })
      .then(handlePos)
      .catch((err) => {
        gpsInflight.current = false;
        if (err?.code === 1) {
          // PERMISSION_DENIED — user explicitly blocked GPS, stop trying
          setLocationOk(false);
          setGpsDenied(true);
          setGpsRetrying(false);
          if (pollTimerRef.current) {
            clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
          }
          return;
        }
        // POSITION_UNAVAILABLE (2) or TIMEOUT (3) — keep last known position
        setMyLat((prev) => {
          if (prev === null) setLocationOk(false);
          return prev;
        });
        setGpsRetrying(true);
        console.warn(`GPS poll error: ${err?.message ?? err}`);
      });
  }, [personnelId, handlePos]);

  // ── Start GPS on mount ─────────────────────────────────────────────────────
  const startGPS = useCallback(() => {
    if (!personnelId) return;

    // Phase 1 — instant coarse fix (WiFi/cell tower, <1 s on mobile)
    getPosition({ highAccuracy: false, maxAge: 60_000, timeout: 5_000 })
      .then(handlePos)
      .catch(() => { /* no coarse fix — poll loop handles it */ });

    // Phase 2 — GPS poll loop (high accuracy, officer-controlled cadence)
    doPoll();
    pollTimerRef.current = setInterval(doPoll, GPS_POLL_INTERVAL_MS);
  }, [personnelId, handlePos, doPoll]);

  // ── Send device status (battery + GPS on/off) to backend every 30 s ─────────
  const sendDeviceStatus = useCallback(async () => {
    if (!token || !personnelId) return;
    try {
      await fetch(`${BASE_URL}/api/officer/device-status`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          gps_enabled: locationOk && !gpsDenied,
          ...(batteryLevelRef.current !== null && { battery_level: batteryLevelRef.current }),
          network_type: navigator.onLine ? (networkTypeRef.current || "wifi") : "none",
        }),
      });
    } catch { /* offline — will sync later */ }
  }, [token, personnelId, locationOk, gpsDenied]);

  // ── Mount / unmount effects ────────────────────────────────────────────────
  useEffect(() => {
    startGPS();

    // Start background GPS (Android foreground service when phone is locked)
    startBackgroundTracking(
      (pos) => { handlePos(pos); },
      undefined,
      { distanceFilter: 25 },
    ).then((stop) => { bgGpsStopRef.current = stop; });

    // No-movement alert
    noMovRef.current = setInterval(() => {
      if (Date.now() - lastMovTs.current > 300_000 && myDuty && personnelId) {
        addFrontendAlert({
          alertId: `NM-${Date.now()}`,
          type: "no_movement",
          personnelId: personnelId,
          message: "No movement detected for 5+ minutes",
          messageTE: "5 నిమిషాలుగా కదలిక గుర్తించబడలేదు",
          timestamp: new Date().toISOString(),
          status: "pending",
          priority: "medium",
        });
        lastMovTs.current = Date.now();
      }
    }, 60_000);

    // Geofence alarm loop
    const beepInterval = setInterval(() => {
      const loc = myLocRef.current;
      const { myDuty: duty } = useDutyStore.getState();
      if (!duty?.check_in_time || !loc?.outsideGeofenceSince) {
        stopContinuousAlarm();
        beepRef.current = false;
        return;
      }
      const elapsedMin = (Date.now() - new Date(loc.outsideGeofenceSince).getTime()) / 60_000;
      if (elapsedMin >= 2 && !beepMutedRef.current) {
        startContinuousAlarm();
        if (!beepRef.current) {
          showNotification(
            "⚠️ Outside Duty Zone",
            `Outside zone ${Math.floor(elapsedMin)} min — return to ${duty.location_name}!`,
            elapsedMin >= 10 ? "high" : "normal",
          );
          beepRef.current = true;
        }
      } else {
        stopContinuousAlarm();
        beepRef.current = false;
      }
    }, 5_000);

    // UI tick (forces re-render so timers stay fresh)
    tickRef.current = setInterval(() => forceUpdate((n) => n + 1), 5_000);

    // Device status — send immediately then every 30 s
    sendDeviceStatus();
    const deviceStatusInterval = setInterval(sendDeviceStatus, 30_000);

    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      if (noMovRef.current)    clearInterval(noMovRef.current);
      if (tickRef.current)     clearInterval(tickRef.current);
      clearInterval(beepInterval);
      clearInterval(deviceStatusInterval);
      stopContinuousAlarm();
      bgGpsStopRef.current?.();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Derived values ─────────────────────────────────────────────────────────
  const toggleLang = () => {
    const n = language === "en" ? "te" : "en";
    setLanguage(n); i18n.changeLanguage(n);
  };

  const handleCheckIn = async () => {
    if (!myDuty) return;
    const lat = latRef.current || 15.9129;
    const lng = lngRef.current || 79.7400;
    setCheckingIn(true);
    const ok = await checkIn(myDuty.id, lat, lng);
    if (ok) playBeep("warning");
    setCheckingIn(false);
  };

  const submitCheckOut = async () => {
    if (!myDuty) return;
    const lat = latRef.current || 15.9129;
    const lng = lngRef.current || 79.7400;
    setCheckingOut(true);
    const ok = await checkOut(myDuty.id, lat, lng);
    if (ok) playBeep("warning");
    setCheckingOut(false);
  };

  const handleSos = async () => {
    const lat = latRef.current || 15.9129;
    const lng = lngRef.current || 79.7400;
    setSosLoading(true);
    playBeep("sos");
    const ok = await sendSos(lat, lng);
    if (ok) {
      setSosSent(true);
      setTimeout(() => setSosSent(false), 10_000);
      showNotification("🚨 SOS SENT", "Emergency SOS alert sent to supervisor!", "sos");
    }
    setSosLoading(false);
  };

  const handleFreeTimeRequest = async () => {
    if (!token || !myDuty) return;
    setFreeTimeLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/officer/free-time-request`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ duration_minutes: 15, reason: "Temporary zone exit" }),
      });
      if (res.ok) setFreeTimeStatus("pending");
    } finally { setFreeTimeLoading(false); }
  };

  const timeOnDuty  = myDuty?.check_in_time
    ? formatDuration(Date.now() - new Date(myDuty.check_in_time).getTime())
    : null;
  const timeOutside = myLoc?.outsideGeofenceSince
    ? formatDuration(Date.now() - new Date(myLoc.outsideGeofenceSince).getTime())
    : null;

  const geofenceStatusLabel = geofenceStatus === "inside"
    ? { label: t("officer.insideZone"), cls: "bg-green-500 text-white" }
    : geofenceStatus === "red"
    ? { label: "🔴 Outside >10 min",    cls: "bg-red-500 text-white" }
    : { label: t("officer.outsideZone"), cls: "bg-gray-500 text-white" };

  const distToZoneM = myLat && myLng && myDuty
    ? Math.max(0, haversineMeters(myLat, myLng, myDuty.latitude, myDuty.longitude) - myDuty.geofence_radius)
    : null;

  // ── GPS badge ──────────────────────────────────────────────────────────────
  const gpsBadge = (() => {
    if (gpsDenied)  return { label: "GPS BLOCKED", cls: "bg-red-50 border-red-200 text-red-600",    pulse: false };
    if (locationOk) return { label: "GPS ✓",       cls: "bg-green-50 border-green-200 text-green-700", pulse: false };
    if (gpsRetrying && myLat !== null)
                    return { label: "GPS ↻",        cls: "bg-orange-50 border-orange-200 text-orange-600", pulse: true };
    return          { label: "Locating…",           cls: "bg-orange-50 border-orange-200 text-orange-600", pulse: true };
  })();

  // ── Tabs ───────────────────────────────────────────────────────────────────
  const tabs: { id: Tab; Icon: typeof ClipboardCheck; key: string; badge?: number }[] = [
    { id: "duty",    Icon: ClipboardCheck, key: "nav.myduty" },
    { id: "map",     Icon: Map,            key: "nav.map" },
    { id: "food",    Icon: UtensilsCrossed, key: "nav.food" },
    { id: "alerts",  Icon: Bell,           key: "alerts.inApp", badge: unreadAlerts },
    { id: "profile", Icon: User,           key: "nav.profile" },
  ];

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="flex flex-col h-screen bg-slate-50 overflow-hidden">
      {/* Tricolour stripe */}
      <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-orange-500 via-white to-green-600 z-50" />

      {/* ── Header ── */}
      <header className="bg-white border-b border-slate-200 px-4 py-2.5 flex items-center justify-between flex-shrink-0 shadow-sm mt-0.5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl overflow-hidden flex-shrink-0 shadow-sm border border-slate-200 bg-white">
            <img src="/logo.png" alt="AP Police" className="w-full h-full object-contain p-0.5" />
          </div>
          <div>
            <p className="text-[10px] text-blue-600 leading-none font-semibold tracking-wide">{t("ananthapur")}</p>
            <p className="font-black text-sm leading-tight text-slate-900">{t("appName")}</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {/* Language toggle */}
          <button
            onClick={toggleLang}
            className="flex items-center gap-1 bg-slate-100 border border-slate-200 text-slate-600 px-2 py-1 rounded-lg text-[10px] font-bold hover:border-blue-300 transition-colors"
          >
            <Globe className="w-3 h-3" />{language === "en" ? "TE" : "EN"}
          </button>

          {/* GPS status badge */}
          <div className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border ${gpsBadge.cls}`}>
            <Navigation className={`w-3 h-3 ${gpsBadge.pulse ? "animate-pulse" : ""}`} />
            {gpsBadge.label}
          </div>

          {/* Logout */}
          <button onClick={logout} className="bg-red-50 border border-red-200 p-1.5 rounded-lg hover:bg-red-100 transition-colors">
            <LogOut className="w-4 h-4 text-red-500" />
          </button>
        </div>
      </header>

      {/* ── Outside-zone banner ── */}
      {myDuty?.check_in_time && geofenceStatus !== "inside" && (
        <div className="px-3 py-1.5 flex items-center gap-2 text-xs font-bold flex-shrink-0 bg-slate-800 text-white">
          <AlertTriangle className={`w-4 h-4 flex-shrink-0 ${geofenceStatus === "red" ? "text-red-400 animate-pulse" : "text-orange-400"}`} />
          <span className="flex-1">
            {geofenceStatus === "red"
              ? <><span className="text-red-400">🔴 CRITICAL:</span> Outside zone for {timeOutside}! Return now.</>
              : <><span className="text-orange-400">⚠️</span> Outside duty zone · {timeOutside}</>}
          </span>
          <button
            onClick={() => {
              const next = !beepMuted;
              setBeepMuted(next);
              if (next) stopContinuousAlarm(); else startContinuousAlarm();
            }}
            className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black border transition-colors flex-shrink-0 ${
              beepMuted
                ? "bg-slate-600 border-slate-500 text-slate-300 hover:bg-slate-500"
                : "bg-red-700 border-red-500 text-white hover:bg-red-600"
            }`}
            title={beepMuted ? "Unmute alarm" : "Mute alarm"}
          >
            {beepMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            {beepMuted ? "UNMUTE" : "MUTE"}
          </button>
        </div>
      )}

      {/* ── Main content ── */}
      <main className="flex-1 overflow-y-auto min-h-0">

        {/* ────────── MY DUTY ────────── */}
        {activeTab === "duty" && (
          <div className="w-full flex justify-center bg-slate-50 min-h-full">
            <div className="w-full max-w-2xl px-4 py-4 space-y-2.5 pb-6">
              <h2 className="text-base font-black text-slate-900">{t("officer.myDuty")}</h2>

              {/* Live Tracking Panel */}
              <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                <div className={`px-3 py-2 flex items-center gap-2 ${locationOk ? "bg-green-600" : gpsDenied ? "bg-red-600" : "bg-orange-500"} text-white`}>
                  <Navigation className={`w-3.5 h-3.5 flex-shrink-0 ${!locationOk ? "animate-pulse" : ""}`} />
                  <span className="text-xs font-black tracking-wide">
                    {locationOk
                      ? "GPS LIVE — TRACKING ACTIVE"
                      : gpsDenied
                      ? "GPS BLOCKED — ALLOW IN BROWSER SETTINGS"
                      : gpsRetrying && myLat !== null
                      ? "GPS RETRYING — LAST KNOWN POSITION"
                      : "LOCATING… PLEASE WAIT"}
                  </span>
                  {myAccuracy && (
                    <span className="ml-auto text-[10px] font-mono bg-white/20 px-1.5 py-0.5 rounded-md">
                      ±{myAccuracy}m
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 divide-x divide-slate-100">
                  <div className="p-2.5 text-center">
                    <p className="text-[9px] text-slate-400 uppercase tracking-wide">Speed</p>
                    <p className="text-sm font-black text-slate-800">
                      {mySpeed != null ? `${(mySpeed * 3.6).toFixed(1)}` : "0.0"}
                    </p>
                    <p className="text-[9px] text-slate-400">km/h</p>
                  </div>
                  <div className="p-2.5 text-center">
                    <p className="text-[9px] text-slate-400 uppercase tracking-wide">Zone Dist</p>
                    <p className={`text-sm font-black ${distToZoneM != null && distToZoneM > 0 ? (distToZoneM > 200 ? "text-red-600" : "text-orange-500") : "text-green-600"}`}>
                      {distToZoneM != null
                        ? (distToZoneM === 0 ? "✅ IN" : distToZoneM >= 1000 ? `${(distToZoneM / 1000).toFixed(1)}km` : `${Math.round(distToZoneM)}m`)
                        : "—"}
                    </p>
                    <p className="text-[9px] text-slate-400">to zone</p>
                  </div>
                  <div className="p-2.5 text-center">
                    <p className="text-[9px] text-slate-400 uppercase tracking-wide">Status</p>
                    <p className={`text-sm font-black ${geofenceStatus === "inside" ? "text-green-600" : geofenceStatus === "red" ? "text-red-600" : "text-gray-600"}`}>
                      {geofenceStatus === "inside" ? "INSIDE" : geofenceStatus === "red" ? "BREACH" : "OUTSIDE"}
                    </p>
                    <p className="text-[9px] text-slate-400">zone</p>
                  </div>
                </div>

                {myLat && (
                  <div className="px-3 py-1.5 bg-slate-50 border-t border-slate-100">
                    <p className="text-[9px] font-mono text-slate-400 text-center">
                      {myLat.toFixed(6)}, {myLng?.toFixed(6)}
                    </p>
                  </div>
                )}
              </div>

              {!myDuty ? (
                <div className="bg-white rounded-xl border border-slate-200 p-6 text-center shadow-sm">
                  <Shield className="w-10 h-10 text-blue-100 mx-auto mb-2" />
                  <p className="text-slate-700 font-bold text-sm">{t("officer.noDuty")}</p>
                  <p className="text-slate-400 text-xs mt-1">Await supervisor assignment</p>
                </div>
              ) : (
                <>
                  {/* Duty card */}
                  <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
                    <div className={`p-3 ${
                      geofenceStatus === "inside" ? "bg-blue-600" : geofenceStatus === "red" ? "bg-red-600" : "bg-gray-600"
                    } text-white`}>
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-black opacity-80 tracking-widest uppercase">
                          {myDuty.check_in_time ? "Duty Active" : "Duty Assigned"}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/20">
                          {geofenceStatusLabel.label}
                        </span>
                      </div>
                      {myDuty.event_name && (
                        <p className="text-amber-300 text-[10px] font-black mb-0.5 uppercase tracking-wide">{myDuty.event_name}</p>
                      )}
                      <h3 className="text-sm font-black leading-tight">{myDuty.location_name}</h3>
                      {myDuty.location_name_telugu && (
                        <p className="text-white/60 text-[10px]">{myDuty.location_name_telugu}</p>
                      )}
                      <div className="grid grid-cols-3 gap-1.5 mt-2">
                        {[
                          { label: "Start",  value: new Date(myDuty.start_time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) },
                          { label: "Radius", value: myDuty.geofence_radius >= 1000 ? `${(myDuty.geofence_radius / 1000).toFixed(1)}km` : `${myDuty.geofence_radius}m` },
                          { label: "Status", value: myDuty.check_in_time ? "Checked In" : "Pending" },
                        ].map((i) => (
                          <div key={i.label} className="bg-white/10 rounded-lg p-1.5">
                            <p className="text-[9px] opacity-70">{i.label}</p>
                            <p className="text-[11px] font-bold">{i.value}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {myDuty.check_in_time && (
                      <div className="grid grid-cols-2 divide-x divide-slate-100 border-t border-slate-100">
                        <div className="p-2.5 flex items-center gap-1.5">
                          <Clock className="w-3 h-3 text-green-600 flex-shrink-0" />
                          <div>
                            <p className="text-[9px] text-slate-500">Time on Duty</p>
                            <p className="text-xs font-black text-green-700">{timeOnDuty}</p>
                          </div>
                        </div>
                        <div className={`p-2.5 flex items-center gap-1.5 ${timeOutside ? (geofenceStatus === "red" ? "bg-red-50" : "bg-gray-50") : ""}`}>
                          <Clock className={`w-3 h-3 flex-shrink-0 ${timeOutside ? (geofenceStatus === "red" ? "text-red-600" : "text-gray-500") : "text-slate-300"}`} />
                          <div>
                            <p className={`text-[9px] ${timeOutside ? (geofenceStatus === "red" ? "text-red-500" : "text-gray-500") : "text-slate-400"}`}>Time Outside</p>
                            <p className={`text-xs font-black ${timeOutside ? (geofenceStatus === "red" ? "text-red-700" : "text-gray-700") : "text-slate-300"}`}>
                              {timeOutside || "0m"}
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Check-In button */}
                  {!myDuty.check_in_time && (
                    <button
                      onClick={handleCheckIn}
                      disabled={!locationOk || checkingIn}
                      className="w-full bg-green-600 disabled:bg-slate-200 disabled:text-slate-400 text-white py-4 rounded-xl font-black text-base tracking-widest active:scale-95 transition-all shadow-md shadow-green-600/20"
                    >
                      {checkingIn
                        ? <span className="flex items-center justify-center gap-2"><div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />{t("loading")}</span>
                        : `✅ ${t("officer.checkIn")}`}
                    </button>
                  )}

                  {/* Checked-in state */}
                  {myDuty.check_in_time && !myDuty.check_out_time && (
                    <>
                      <div className="bg-green-50 border border-green-200 rounded-xl p-2.5 text-center">
                        <p className="text-green-700 font-bold text-sm">✅ {t("officer.checkedIn")}</p>
                        <p className="text-green-600 text-xs">{new Date(myDuty.check_in_time).toLocaleTimeString()} · {timeOnDuty} ago</p>
                      </div>
                      <button
                        onClick={submitCheckOut}
                        disabled={checkingOut}
                        className="w-full bg-red-500 disabled:opacity-60 text-white py-4 rounded-xl font-black text-base tracking-widest active:scale-95 transition-all shadow-md shadow-red-500/20 flex items-center justify-center gap-2"
                      >
                        {checkingOut
                          ? <><div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />{t("loading")}</>
                          : `🔴 ${t("officer.checkOut")}`}
                      </button>
                    </>
                  )}

                  {/* SOS button */}
                  {myDuty.check_in_time && !myDuty.check_out_time && (
                    <button
                      onClick={handleSos}
                      disabled={sosLoading}
                      className="w-full bg-red-700 hover:bg-red-800 disabled:opacity-60 text-white py-3.5 rounded-xl font-black text-sm tracking-widest active:scale-95 transition-all shadow-md shadow-red-700/30 flex items-center justify-center gap-2 animate-pulse border-2 border-red-400"
                    >
                      <Siren className="w-5 h-5" />
                      {sosLoading ? "SENDING SOS..." : "🚨 SOS — EMERGENCY"}
                      <Siren className="w-5 h-5" />
                    </button>
                  )}

                  {/* Free time / outside permission */}
                  {myDuty.check_in_time && !myDuty.check_out_time && geofenceStatus !== "inside" && freeTimeStatus !== "approved" && (
                    <button
                      onClick={handleFreeTimeRequest}
                      disabled={freeTimeLoading || freeTimeStatus === "pending"}
                      className="w-full border-2 border-orange-400 bg-orange-50 text-orange-700 py-3 rounded-xl font-bold text-sm tracking-wide active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                    >
                      {freeTimeStatus === "pending"
                        ? "⏳ Permission Requested — Awaiting SI Approval"
                        : freeTimeLoading
                        ? "Requesting…"
                        : "🟡 Request Permission to be Outside Zone"}
                    </button>
                  )}

                  {/* Completed */}
                  {myDuty.check_out_time && (
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-3 text-center">
                      <p className="text-blue-700 font-black text-sm">✅ {t("officer.checkedOut")}</p>
                      <p className="text-blue-500 text-xs">{new Date(myDuty.check_out_time).toLocaleTimeString()}</p>
                      {myDuty.rating && <p className="text-blue-400 text-xs">{"⭐".repeat(myDuty.rating)} {myDuty.rating}/5</p>}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        {/* ────────── MAP ────────── */}
        {activeTab === "map" && (
          <div style={{ height: "calc(100dvh - 108px)" }}>
            <DutyMap
              showGeofence showOfficers showTrails
              selectedOfficerId={personnelId}
              height="100%"
              myLocation={myLat && myLng ? [myLat, myLng] : null}
              myAccuracy={myAccuracy}
            />
          </div>
        )}

        {/* ────────── FOOD ────────── */}
        {activeTab === "food" && <FoodRequestPanel />}

        {/* ────────── ALERTS ────────── */}
        {activeTab === "alerts" && (
          <div className="w-full flex justify-center bg-slate-50 min-h-full">
            <div className="w-full max-w-2xl px-4 py-4 space-y-2.5 pb-6">
              <h2 className="text-base font-black text-slate-900">{t("alerts.inApp")}</h2>

              {myAlerts.slice(0, 5).map((a) => (
                <div key={a.id} className={`rounded-xl p-3 border-l-4 ${
                  a.alert_type === "CHECKIN"                              ? "bg-green-50 border-green-500"  :
                  a.alert_type === "CHECKOUT"                             ? "bg-blue-50 border-blue-500"   :
                  a.alert_type === "HIGH_ALERT" || a.priority === "CRITICAL" ? "bg-red-50 border-red-500"  :
                  a.priority === "HIGH"                                   ? "bg-orange-50 border-orange-500" :
                  "bg-blue-50 border-blue-400"
                }`}>
                  <p className="font-black text-slate-900 text-xs uppercase tracking-wide">
                    {a.alert_type === "HIGH_ALERT"      ? "⚠️ HIGH ALERT"       :
                     a.alert_type === "CHECKIN"         ? "✅ CHECK-IN"          :
                     a.alert_type === "CHECKOUT"        ? "🔴 CHECK-OUT"         :
                     a.alert_type === "ASSIGNMENT"      ? "📋 ASSIGNMENT"        :
                     a.alert_type === "GEOFENCE_BREACH" ? "🚨 GEOFENCE BREACH"  :
                     a.alert_type === "NO_MOVEMENT"     ? "🔕 NO MOVEMENT"       :
                     a.alert_type.replace(/_/g, " ")}
                  </p>
                  <p className="text-slate-700 text-sm mt-0.5">
                    {language === "te" ? (a.message_telugu || a.message) : a.message}
                  </p>
                  <p className="text-slate-400 text-xs mt-1">{new Date(a.timestamp).toLocaleString()}</p>
                </div>
              ))}

              {inAppAlerts.length === 0 && myAlerts.length === 0 ? (
                <div className="text-center py-14">
                  <Bell className="w-14 h-14 text-slate-200 mx-auto mb-3" />
                  <p className="text-slate-400 text-sm">{t("alerts.noAlerts")}</p>
                </div>
              ) : inAppAlerts.map((a) => (
                <div key={a.alertId} className={`rounded-xl p-3.5 border-l-4 flex gap-2 ${
                  a.type === "checkin"       ? "bg-green-50 border-green-500"   :
                  a.type === "checkout"      ? "bg-blue-50 border-blue-500"     :
                  a.priority === "critical"  ? "bg-red-50 border-red-500"       :
                  a.priority === "high"      ? "bg-orange-50 border-orange-500" :
                  "bg-blue-50 border-blue-400"
                }`}>
                  <div className="flex-1">
                    <p className="font-black text-slate-900 text-xs uppercase tracking-wide">
                      {a.type === "high_alert"   ? "⚠️ HIGH ALERT"  :
                       a.type === "no_movement"  ? "🔕 NO MOVEMENT" :
                       a.type.replace(/_/g, " ")}
                    </p>
                    <p className="text-slate-700 text-sm mt-0.5">{language === "te" ? a.messageTE : a.message}</p>
                    <p className="text-slate-400 text-xs mt-1">{new Date(a.timestamp).toLocaleString()}</p>
                  </div>
                  <button onClick={() => dismissInAppAlert(a.alertId)} className="text-slate-400 flex-shrink-0 mt-0.5">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ────────── PROFILE ────────── */}
        {activeTab === "profile" && (
          <div className="w-full flex justify-center bg-slate-50 min-h-full">
            <div className="w-full max-w-2xl px-4 py-4 space-y-2.5 pb-6">
              <h2 className="text-base font-black text-slate-900">{t("nav.profile")}</h2>

              <div className="bg-blue-600 rounded-xl p-3 text-white shadow-sm">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-14 h-14 rounded-full bg-white/20 border-2 border-white/30 flex items-center justify-center flex-shrink-0">
                      <span className="text-xl font-black">{name?.[0]}</span>
                    </div>
                  <div className="min-w-0">
                    <h3 className="font-black text-base leading-tight truncate">{name}</h3>
                    <p className="text-blue-300 text-xs mt-0.5">{personnelId}</p>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { v: "—", l: "Rating" },
                    { v: "—", l: "Duties" },
                    { v: "—", l: "Comply" },
                  ].map((i) => (
                    <div key={i.l} className="bg-white/10 rounded-lg p-2 text-center">
                      <p className="text-lg font-black">{i.v}</p>
                      <p className="text-blue-200 text-[10px]">{i.l}</p>
                    </div>
                  ))}
                </div>
              </div>

              {myLat && (
                <div className="bg-white border border-slate-200 rounded-xl p-2.5 flex items-center gap-2 shadow-sm">
                  <div className="w-8 h-8 bg-green-600 rounded-lg flex items-center justify-center flex-shrink-0">
                    <Activity className="w-4 h-4 text-white" />
                  </div>
                  <div>
                    <p className="text-slate-700 font-black text-xs">Live GPS</p>
                    <p className="text-slate-500 text-[10px] font-mono">{myLat.toFixed(5)}, {myLng?.toFixed(5)}</p>
                  </div>
                </div>
              )}

              {myDuty?.check_in_time && (
                <div className="bg-white border border-slate-200 rounded-xl p-3 shadow-sm">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-wide mb-2">Current Duty Stats</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="bg-green-50 border border-green-100 rounded-lg p-2 flex items-center gap-2">
                      <div className="w-7 h-7 bg-green-600 rounded-md flex items-center justify-center flex-shrink-0">
                        <Clock className="w-3.5 h-3.5 text-white" />
                      </div>
                      <div>
                        <p className="text-sm font-black text-green-700">{timeOnDuty}</p>
                        <p className="text-[10px] text-green-600">On Duty</p>
                      </div>
                    </div>
                    <div className={`border rounded-lg p-2 flex items-center gap-2 ${timeOutside ? "bg-red-50 border-red-100" : "bg-slate-50 border-slate-100"}`}>
                      <div className={`w-7 h-7 rounded-md flex items-center justify-center flex-shrink-0 ${timeOutside ? "bg-red-500" : "bg-slate-300"}`}>
                        <Clock className="w-3.5 h-3.5 text-white" />
                      </div>
                      <div>
                        <p className={`text-sm font-black ${timeOutside ? "text-red-700" : "text-slate-400"}`}>{timeOutside || "0m"}</p>
                        <p className={`text-[10px] ${timeOutside ? "text-red-600" : "text-slate-400"}`}>Outside</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <button
                onClick={logout}
                className="w-full bg-red-50 border border-red-200 text-red-600 hover:bg-red-100 py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 active:scale-95 transition-all"
              >
                <LogOut className="w-4 h-4" />{t("auth.logout")}
              </button>
            </div>
          </div>
        )}
      </main>

      {/* ── Bottom Nav ── */}
      <nav className="bg-white border-t border-slate-200 flex-shrink-0 shadow-[0_-1px_3px_rgba(0,0,0,0.05)]">
        <div className="flex">
          {tabs.map(({ id, Icon, key, badge }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex-1 flex flex-col items-center gap-0.5 py-2 relative transition-all ${
                activeTab === id ? "text-blue-600" : "text-slate-400 hover:text-slate-600"
              }`}
            >
              {activeTab === id && (
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-0.5 bg-blue-600 rounded-full" />
              )}
              <Icon className="w-5 h-5" />
              <span className="text-[9px] font-bold">{t(key)}</span>
              {badge !== undefined && badge > 0 && (
                <span className="absolute top-1 right-1/4 bg-red-500 text-white text-[9px] w-4 h-4 rounded-full flex items-center justify-center font-bold">
                  {badge > 9 ? "9+" : badge}
                </span>
              )}
            </button>
          ))}
        </div>
      </nav>

      {/* ── SOS confirmation overlay ── */}
      {sosSent && (
        <div
          className="fixed inset-0 bg-red-900/80 flex items-center justify-center z-50 p-4"
          onClick={() => setSosSent(false)}
        >
          <div className="bg-white rounded-2xl p-8 w-full max-w-sm shadow-2xl text-center animate-bounce">
            <div className="text-6xl mb-3">🚨</div>
            <h3 className="text-red-700 font-black text-2xl mb-2">SOS SENT!</h3>
            <p className="text-slate-600 text-sm">Supervisors have been alerted. Help is on the way.</p>
            <p className="text-slate-400 text-xs mt-2">Tap anywhere to dismiss</p>
          </div>
        </div>
      )}
    </div>
  );
}