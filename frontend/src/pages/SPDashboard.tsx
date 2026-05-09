/**
 * SPDashboard — global system-wide monitoring.
 * SP sees entire hierarchy: DSP → CI → SI → CONSTABLE.
 * Oversight role only — no geofence/alerts on SP itself.
 * 5 tabs: Overview | Officers | Alerts | Map | Performance
 */
import { useState, useEffect, useCallback } from "react";
import { useAuthStore } from "@/store/auth";
import { LiveMap, type OfficerLocation } from "@/components/LiveMap";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";

const BASE_URL = "";

type Tab = "overview" | "officers" | "alerts" | "map" | "performance";

interface AlertItem {
  alert_id: string;
  type: string;
  status: string;
  message: string;
  created_at: string;
  personnel_id: string;
  name?: string;
  badge_id?: string;
  role?: string;
  si_group_id?: string;
  escalation_level?: number;
}

function lastSeenLabel(secs: number | null): string {
  if (secs === null) return "—";
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  return `${Math.floor(secs / 3600)}h ago`;
}

const ROLE_COLORS: Record<string, string> = {
  DSP:       "bg-blue-100 text-blue-800",
  CI:        "bg-teal-100 text-teal-800",
  SI:        "bg-purple-100 text-purple-800",
  CONSTABLE: "bg-gray-100 text-gray-700",
};

const ALERT_COLORS: Record<string, string> = {
  ZONE_BREACH:    "bg-red-100 text-red-800 border-red-200",
  NO_MOVEMENT:    "bg-orange-100 text-orange-800 border-orange-200",
  BATTERY_LOW:    "bg-yellow-100 text-yellow-800 border-yellow-200",
  GPS_OFF:        "bg-gray-100 text-gray-700 border-gray-200",
  DEVICE_OFFLINE: "bg-slate-100 text-slate-700 border-slate-200",
};

const AVAILABLE_ROLES = ["CONSTABLE", "SI", "CI", "DSP"];

export default function SPDashboard() {
  const { token, name: spName, personnelId } = useAuthStore();
  const { isOnline } = useNetworkStatus();
  const [tab, setTab] = useState<Tab>("overview");

  const [overview, setOverview] = useState<any>(null);
  const [officers, setOfficers] = useState<{ DSP: any[]; CI: any[]; SI: any[]; CONSTABLE: any[] }>({
    DSP: [], CI: [], SI: [], CONSTABLE: [],
  });
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [mapData, setMapData] = useState<OfficerLocation[]>([]);
  const [performance, setPerformance] = useState<any[]>([]);
  const [mapRoles, setMapRoles] = useState<Set<string>>(() => new Set(["CONSTABLE", "SI"]));
  const [roleTab, setRoleTab] = useState<"DSP" | "CI" | "SI" | "CONSTABLE">("CONSTABLE");

  const toggleMapRole = (role: string) =>
    setMapRoles((prev) => { const next = new Set(prev); next.has(role) ? next.delete(role) : next.add(role); return next; });

  const headers = { Authorization: `Bearer ${token}` };

  const fetchOverview = useCallback(async () => {
    if (!token) return;
    const r = await fetch(`${BASE_URL}/api/sp/dashboard`, { headers }).catch(() => null);
    if (r?.ok) setOverview(await r.json());
  }, [token]);

  const fetchOfficers = useCallback(async () => {
    if (!token) return;
    const r = await fetch(`${BASE_URL}/api/sp/officers`, { headers }).catch(() => null);
    if (r?.ok) setOfficers(await r.json());
  }, [token]);

  const fetchAlerts = useCallback(async () => {
    if (!token) return;
    const r = await fetch(`${BASE_URL}/api/sp/alerts`, { headers }).catch(() => null);
    if (r?.ok) setAlerts(await r.json());
  }, [token]);

  const fetchMap = useCallback(async () => {
    if (!token) return;
    const rolesParam = [...mapRoles].join(",");
    const r = await fetch(`${BASE_URL}/api/sp/live-map?roles=${rolesParam}`, { headers }).catch(() => null);
    if (r?.ok) setMapData(await r.json());
  }, [token, mapRoles]);

  const fetchPerformance = useCallback(async () => {
    if (!token) return;
    const r = await fetch(`${BASE_URL}/api/sp/performance`, { headers }).catch(() => null);
    if (r?.ok) setPerformance(await r.json());
  }, [token]);

  const fetchAll = useCallback(async () => {
    await Promise.all([fetchOverview(), fetchOfficers(), fetchAlerts(), fetchMap()]);
  }, [fetchOverview, fetchOfficers, fetchAlerts, fetchMap]);

  // Initial load
  useEffect(() => { fetchAll(); }, [fetchAll]);

  // Tab-specific loads
  useEffect(() => {
    if (tab === "performance") fetchPerformance();
    if (tab === "map") fetchMap();
  }, [tab, fetchPerformance, fetchMap]);

  // Fast map refresh every 30s
  useEffect(() => {
    const iv = setInterval(fetchMap, 30_000);
    return () => clearInterval(iv);
  }, [fetchMap]);

  // Full refresh every 60s
  useEffect(() => {
    const iv = setInterval(fetchAll, 60_000);
    return () => clearInterval(iv);
  }, [fetchAll]);

  const activeAlerts = alerts.filter((a) => a.status === "ACTIVE");

  // ── Render ────────────────────────────────────────────────────────────────

  const TAB_LIST: { key: Tab; label: string }[] = [
    { key: "overview",    label: "Overview" },
    { key: "officers",    label: "Officers" },
    { key: "alerts",      label: `Alerts${activeAlerts.length ? ` (${activeAlerts.length})` : ""}` },
    { key: "map",         label: "Live Map" },
    { key: "performance", label: "Performance" },
  ];

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-[#003087] text-white px-4 py-3 flex items-center justify-between shadow-lg">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-lg font-bold">Smart Bandobust</span>
            <span className="text-xs bg-white/20 px-2 py-0.5 rounded-full font-medium">SP</span>
          </div>
          <p className="text-xs text-white/70 mt-0.5">{spName} · Superintendent of Police</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className={`h-2 w-2 rounded-full ${isOnline ? "bg-green-400" : "bg-red-400"}`} />
          <span>{isOnline ? "Online" : "Offline"}</span>
        </div>
      </header>

      {/* Tabs */}
      <div className="bg-white border-b px-4 flex gap-1 overflow-x-auto">
        {TAB_LIST.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`py-3 px-4 text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
              tab === t.key
                ? "border-[#003087] text-[#003087]"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <main className="p-4 max-w-7xl mx-auto">

        {/* ── OVERVIEW ─────────────────────────────────────────────────────── */}
        {tab === "overview" && (
          <div className="space-y-5">
            {/* System stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Total Personnel", value: overview?.total_personnel ?? "—", color: "text-[#003087]" },
                { label: "Online Now",       value: overview?.online_count ?? "—",    color: "text-green-600" },
                { label: "Active Duties",    value: overview?.active_duties ?? "—",   color: "text-teal-600" },
                { label: "Active Alerts",    value: overview?.active_alerts ?? "—",   color: "text-red-600" },
              ].map((s) => (
                <div key={s.label} className="bg-white rounded-xl shadow p-4 text-center">
                  <p className={`text-3xl font-bold ${s.color}`}>{s.value}</p>
                  <p className="text-xs text-gray-500 mt-1">{s.label}</p>
                </div>
              ))}
            </div>

            {/* DSP summaries */}
            <div>
              <h2 className="text-sm font-semibold text-gray-700 mb-2">DSP Zone Summary</h2>
              <div className="space-y-3">
                {(overview?.dsps ?? []).map((dsp: any) => (
                  <div key={dsp.dsp_id} className="bg-white rounded-xl shadow p-4">
                    <div className="flex items-start justify-between flex-wrap gap-2">
                      <div>
                        <p className="font-semibold text-[#003087]">{dsp.dsp_name}</p>
                        <p className="text-xs text-gray-500">Badge: {dsp.dsp_badge}</p>
                      </div>
                      <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                        dsp.active_alerts > 0 ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"
                      }`}>
                        {dsp.active_alerts > 0 ? `⚠ ${dsp.active_alerts} alerts` : "✓ Clear"}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 mt-3 text-center text-xs">
                      <div className="bg-gray-50 rounded p-2">
                        <p className="font-bold text-base text-gray-700">{dsp.total_subordinates}</p>
                        <p className="text-gray-400">Total</p>
                      </div>
                      <div className="bg-gray-50 rounded p-2">
                        <p className="font-bold text-base text-gray-700">{dsp.constable_count}</p>
                        <p className="text-gray-400">Constables</p>
                      </div>
                      <div className="bg-gray-50 rounded p-2">
                        <p className={`font-bold text-base ${dsp.online_count > 0 ? "text-green-600" : "text-gray-400"}`}>
                          {dsp.online_count}
                        </p>
                        <p className="text-gray-400">Online</p>
                      </div>
                    </div>
                  </div>
                ))}
                {!overview?.dsps?.length && (
                  <p className="text-sm text-gray-400 text-center py-6">No DSPs in system</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── OFFICERS ─────────────────────────────────────────────────────── */}
        {tab === "officers" && (
          <div className="space-y-4">
            {/* Role selector */}
            <div className="flex gap-2 overflow-x-auto pb-1">
              {(["DSP", "CI", "SI", "CONSTABLE"] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setRoleTab(r)}
                  className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap border transition-colors ${
                    roleTab === r
                      ? "bg-[#003087] text-white border-[#003087]"
                      : "bg-white text-gray-600 border-gray-200 hover:border-[#003087]"
                  }`}
                >
                  {r} ({officers[r]?.length ?? 0})
                </button>
              ))}
            </div>

            {/* Officer list */}
            <div className="space-y-2">
              {(officers[roleTab] ?? []).map((o: any) => {
                const lastSeenS = o.last_seen_seconds ?? o.last_status_at
                  ? Math.floor((Date.now() - new Date(o.last_status_at).getTime()) / 1000)
                  : null;
                const isOnlineOfficer = lastSeenS !== null && lastSeenS < 120;
                return (
                  <div key={o.personnel_id} className="bg-white rounded-xl shadow px-4 py-3 flex items-center gap-3">
                    <span className={`h-2.5 w-2.5 rounded-full flex-shrink-0 ${isOnlineOfficer ? "bg-green-500" : "bg-gray-300"}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-semibold text-sm truncate">{o.name}</p>
                        <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${ROLE_COLORS[o.role] || "bg-gray-100 text-gray-600"}`}>
                          {o.role}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {o.badge_id}
                        {o.si_group_id ? ` · [${o.si_group_id}]` : ""}
                        {o.phone ? ` · ${o.phone}` : ""}
                      </p>
                    </div>
                    <div className="text-right text-xs text-gray-400 flex-shrink-0">
                      <p>{lastSeenLabel(lastSeenS)}</p>
                      {o.battery_level != null && (
                        <p className={o.battery_level < 20 ? "text-red-500 font-medium" : ""}>
                          🔋 {o.battery_level}%
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
              {!(officers[roleTab]?.length) && (
                <p className="text-sm text-gray-400 text-center py-8">No {roleTab} officers found</p>
              )}
            </div>
          </div>
        )}

        {/* ── ALERTS ───────────────────────────────────────────────────────── */}
        {tab === "alerts" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm text-gray-500">{alerts.length} total · {activeAlerts.length} active</p>
              <button onClick={fetchAlerts} className="text-xs text-[#003087] font-medium hover:underline">Refresh</button>
            </div>
            {alerts.map((a) => (
              <div
                key={a.alert_id}
                className={`rounded-xl border p-3 ${ALERT_COLORS[a.type] || "bg-white border-gray-200"}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-bold">{a.type.replace(/_/g, " ")}</span>
                      {a.role && (
                        <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${ROLE_COLORS[a.role] || "bg-gray-100 text-gray-600"}`}>
                          {a.role}
                        </span>
                      )}
                      {a.escalation_level && (
                        <span className="text-xs bg-white/60 px-1.5 py-0.5 rounded">L{a.escalation_level}</span>
                      )}
                    </div>
                    <p className="text-xs mt-1 opacity-80">{a.message}</p>
                    {a.name && (
                      <p className="text-xs font-medium mt-1">{a.name} {a.badge_id ? `· ${a.badge_id}` : ""}</p>
                    )}
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${
                      a.status === "ACTIVE" ? "bg-red-100 text-red-700" : "bg-gray-100 text-gray-500"
                    }`}>
                      {a.status}
                    </span>
                    <p className="text-xs text-gray-400 mt-1">
                      {new Date(a.created_at).toLocaleTimeString()}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            {!alerts.length && (
              <p className="text-sm text-gray-400 text-center py-12">No alerts in system</p>
            )}
          </div>
        )}

        {/* ── MAP ──────────────────────────────────────────────────────────── */}
        {tab === "map" && (
          <LiveMap
            officers={mapData}
            isOffline={!isOnline}
            height="calc(100vh - 140px)"
            activeRoles={mapRoles}
            onRoleToggle={toggleMapRole}
            availableRoles={AVAILABLE_ROLES}
          />
        )}

        {/* ── PERFORMANCE ──────────────────────────────────────────────────── */}
        {tab === "performance" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between mb-1">
              <p className="text-sm text-gray-500">System-wide performance</p>
              <button onClick={fetchPerformance} className="text-xs text-[#003087] font-medium hover:underline">Refresh</button>
            </div>
            {performance.map((p: any, i: number) => (
              <div key={p.personnel_id + i} className="bg-white rounded-xl shadow px-4 py-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-sm truncate">{p.name ?? "Unknown"}</p>
                    {p.role && (
                      <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${ROLE_COLORS[p.role] || "bg-gray-100"}`}>
                        {p.role}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-gray-500">{p.badge_id}</p>
                </div>
                <div className="text-right text-xs flex-shrink-0 space-y-0.5">
                  <p>
                    <span className="text-gray-400">Score: </span>
                    <span className={`font-bold ${(p.compliance_score ?? 100) >= 80 ? "text-green-600" : (p.compliance_score ?? 100) >= 50 ? "text-yellow-600" : "text-red-600"}`}>
                      {p.compliance_score ?? 100}%
                    </span>
                  </p>
                  {p.violation_count > 0 && (
                    <p className="text-orange-600 font-medium">{p.violation_count} violations</p>
                  )}
                  {p.rating > 0 && <p className="text-gray-500">⭐ {p.rating.toFixed(1)}</p>}
                </div>
              </div>
            ))}
            {!performance.length && (
              <p className="text-sm text-gray-400 text-center py-12">No performance data yet</p>
            )}
          </div>
        )}

      </main>
    </div>
  );
}
