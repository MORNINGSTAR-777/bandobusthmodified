/**
 * DSPDashboard — full monitoring: SIs + constables + alerts + live map + performance.
 * 5 tabs: Overview | Officers | Alerts | Map | Performance
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import { LiveMap, type OfficerLocation } from "@/components/LiveMap";
import { AlertFeed } from "@/components/AlertFeed";
import { ConstableRow } from "@/components/ConstableRow";
import { RatingModal } from "@/components/RatingModal";
import { DeviceStatusBadge } from "@/components/DeviceStatusBadge";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useLocationTracker } from "@/hooks/useLocationTracker";

const BASE_URL = "";

type Tab = "overview" | "officers" | "alerts" | "map" | "performance";

interface Officer {
  personnel_id: string;
  name: string;
  badge_id: string;
  phone?: string;
  role: "SI" | "CONSTABLE";
  si_group_id: string | null;
  battery_level: number | null;
  gps_enabled: boolean | null;
  network_connected: boolean | null;
  last_status_at: string | null;
  last_seen_seconds: number | null;
  duty_status: string | null;
  location_name: string | null;
  is_inside: boolean | null;
}

interface AlertItem {
  alert_id: string;
  type: string;
  status: string;
  message: string;
  created_at: string;
  personnel_id: string;
  name?: string;
  badge_id?: string;
  phone?: string;
  role?: string;
  si_group_id?: string;
}

function lastSeenLabel(secs: number | null): string {
  if (secs === null) return "—";
  if (secs < 60) return `${secs}s ago`;
  if (secs < 3600) return `${Math.floor(secs / 60)}m ago`;
  return `${Math.floor(secs / 3600)}h ago`;
}

function batteryColor(lvl: number | null): string {
  if (lvl === null) return "text-gray-400";
  if (lvl <= 15) return "text-red-600 font-bold";
  if (lvl <= 30) return "text-orange-500";
  return "text-green-600";
}

// ── Detail slide-over ──────────────────────────────────────────────────────────

function OfficerDetailPanel({
  officer, onClose, token,
}: { officer: Officer; onClose: () => void; token: string | null }) {
  const [detail, setDetail] = useState<any>(null);

  useEffect(() => {
    if (!token) return;
    fetch(`${BASE_URL}/api/dsp/person-detail/${officer.personnel_id}`, {
      headers: { Authorization: `Bearer ${token}` },
    }).then(r => r.ok ? r.json() : null).then(d => { if (d) setDetail(d); }).catch(() => {});
  }, [officer.personnel_id, token]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />
      <div className="relative w-full max-w-sm bg-white h-full overflow-y-auto shadow-2xl">
        {/* Header */}
        <div className="bg-[#003087] text-white px-4 py-4 flex items-start justify-between">
          <div>
            <p className="font-bold text-lg">{officer.name}</p>
            <p className="text-xs text-blue-200 font-mono">#{officer.badge_id}</p>
            <span className={`mt-1 inline-block text-xs px-2 py-0.5 rounded font-medium ${
              officer.role === "SI" ? "bg-purple-200 text-purple-900" : "bg-blue-200 text-blue-900"
            }`}>{officer.role}</span>
          </div>
          <button onClick={onClose} className="text-white/80 hover:text-white text-2xl leading-none">×</button>
        </div>

        <div className="p-4 space-y-4">
          {/* Device status */}
          <div className={`rounded-lg p-3 ${officer.gps_enabled === true ? "bg-green-50 border border-green-200" : "bg-gray-50 border border-gray-200"}`}>
            <p className="text-xs font-semibold text-gray-600 mb-2">Device Status</p>
            <DeviceStatusBadge
              batteryLevel={officer.battery_level}
              gpsEnabled={officer.gps_enabled}
              networkConnected={officer.network_connected}
              isInside={officer.is_inside}
            />
          </div>

          {/* Duty info */}
          {officer.duty_status && (
            <div className="bg-blue-50 rounded-lg p-3 border border-blue-100">
              <p className="text-xs font-semibold text-gray-600 mb-1">Current Duty</p>
              <p className="text-sm font-medium">{officer.location_name || "—"}</p>
              <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                officer.duty_status === "ACTIVE" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"
              }`}>{officer.duty_status}</span>
            </div>
          )}

          {/* Phone */}
          {officer.phone && (
            <a href={`tel:${officer.phone}`}
              className="flex items-center gap-2 bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-700 font-medium">
              📞 {officer.phone}
            </a>
          )}

          {/* Violations */}
          {detail?.recent_violations?.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Recent Violations</p>
              <div className="space-y-1.5">
                {detail.recent_violations.map((v: any, i: number) => (
                  <div key={i} className="flex items-center justify-between bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                    <span className="text-xs font-medium text-red-800">{v.violation_type?.replace(/_/g, " ")}</span>
                    <span className="text-xs text-red-500">{new Date(v.created_at).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Alerts */}
          {detail?.recent_alerts?.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase mb-2">Recent Alerts</p>
              <div className="space-y-1.5">
                {detail.recent_alerts.map((a: any) => (
                  <div key={a.alert_id} className={`rounded-lg px-3 py-2 border text-xs ${
                    a.type === "sos" ? "bg-red-50 border-red-200" : "bg-blue-50 border-blue-100"
                  }`}>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold uppercase">{a.type?.replace(/_/g, " ")}</span>
                      <span className={`px-1.5 py-0.5 rounded font-medium ${
                        a.status === "ACTIVE" ? "bg-red-100 text-red-700" :
                        a.status === "ACKNOWLEDGED" ? "bg-green-100 text-green-700" :
                        "bg-gray-100 text-gray-600"
                      }`}>{a.status}</span>
                    </div>
                    {a.message && <p className="text-gray-600 mt-0.5">{a.message}</p>}
                    <p className="text-gray-400 mt-0.5">{new Date(a.created_at).toLocaleString()}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!detail && <p className="text-xs text-gray-400 text-center py-4">Loading details…</p>}
        </div>
      </div>
    </div>
  );
}

// ── Main dashboard ─────────────────────────────────────────────────────────────

export default function DSPDashboard() {
  const { t } = useTranslation();
  const { token, personnelId, role, logout } = useAuthStore();
  const [tab, setTab] = useState<Tab>("overview");

  const [dashboard, setDashboard] = useState<any>(null);
  const [officers, setOfficers] = useState<{ sis: Officer[]; constables: Officer[] }>({ sis: [], constables: [] });
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [mapData, setMapData] = useState<OfficerLocation[]>([]);
  const [mapRoles, setMapRoles] = useState<Set<string>>(() => new Set(["CONSTABLE", "SI"]));
  const toggleMapRole = (role: string) =>
    setMapRoles((prev) => { const next = new Set(prev); next.has(role) ? next.delete(role) : next.add(role); return next; });
  const [performance, setPerformance] = useState<any[]>([]);
  const [selectedOfficer, setSelectedOfficer] = useState<Officer | null>(null);
  const [ratingTarget, setRatingTarget] = useState<any>(null);
  const [groupFilter, setGroupFilter] = useState("ALL");
  const [roleFilter, setRoleFilter] = useState<"ALL" | "SI" | "CONSTABLE">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [alertCount, setAlertCount] = useState(0);
  const [sendingAlert, setSendingAlert] = useState(false);
  const [alertMsg, setAlertMsg] = useState("");
  const [showAlertForm, setShowAlertForm] = useState(false);

  usePushNotifications(); // register FCM token on every login
  const { isOnline } = useNetworkStatus();
  useLocationTracker({ isOnline });
  const headers = { Authorization: `Bearer ${token}` };

  // ── Fetch functions ──────────────────────────────────────────────────────────

  const fetchDashboard = useCallback(async () => {
    if (!token) return;
    const r = await fetch(`${BASE_URL}/api/dsp/dashboard`, { headers }).catch(() => null);
    if (r?.ok) setDashboard(await r.json());
  }, [token]);

  const fetchOfficers = useCallback(async () => {
    if (!token) return;
    const r = await fetch(`${BASE_URL}/api/dsp/officers`, { headers }).catch(() => null);
    if (r?.ok) setOfficers(await r.json());
  }, [token]);

  const fetchAlerts = useCallback(async () => {
    if (!token) return;
    const r = await fetch(`${BASE_URL}/api/dsp/alerts`, { headers }).catch(() => null);
    if (r?.ok) {
      const data = await r.json();
      setAlerts(data);
      setAlertCount(data.filter((a: AlertItem) => a.status === "ACTIVE").length);
    }
  }, [token]);

  const fetchMap = useCallback(async () => {
    if (!token) return;
    const rolesParam = [...mapRoles].join(",");
    const r = await fetch(`${BASE_URL}/api/dsp/live-map?roles=${rolesParam}`, { headers }).catch(() => null);
    if (r?.ok) setMapData(await r.json());
  }, [token, mapRoles]);

  const fetchPerformance = useCallback(async () => {
    if (!token) return;
    const r = await fetch(`${BASE_URL}/api/dsp/performance`, { headers }).catch(() => null);
    if (r?.ok) setPerformance(await r.json());
  }, [token]);

  const fetchAll = useCallback(() => {
    fetchDashboard();
    fetchOfficers();
    fetchAlerts();
    fetchMap();
    fetchPerformance();
  }, [fetchDashboard, fetchOfficers, fetchAlerts, fetchMap, fetchPerformance]);

  useEffect(() => {
    fetchAll();
    const iv = setInterval(fetchAll, 30_000);
    return () => clearInterval(iv);
  }, [fetchAll]);


  // ── Send high alert ──────────────────────────────────────────────────────────

  const sendHighAlert = async () => {
    if (!alertMsg.trim() || !token) return;
    setSendingAlert(true);
    try {
      await fetch(`${BASE_URL}/api/dsp/send-high-alert`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({ message: alertMsg.trim(), target_type: "ALL" }),
      });
      setAlertMsg("");
      setShowAlertForm(false);
    } finally { setSendingAlert(false); }
  };

  const acknowledgeAlert = async (alertId: string) => {
    if (!token) return;
    await fetch(`${BASE_URL}/api/dsp/acknowledge-alert/${alertId}`, { method: "POST", headers });
    fetchAlerts();
  };

  // ── Derived data ─────────────────────────────────────────────────────────────

  const groups = dashboard?.groups || [];
  const allGroupIds = ["ALL", ...groups.map((g: any) => g.si_group_id).filter(Boolean)];

  const allOfficers: Officer[] = [...officers.sis, ...officers.constables];
  const filteredOfficers = allOfficers.filter((o) => {
    if (groupFilter !== "ALL" && o.si_group_id !== groupFilter) return false;
    if (roleFilter !== "ALL" && o.role !== roleFilter) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return o.name?.toLowerCase().includes(q) || o.badge_id?.toLowerCase().includes(q);
    }
    return true;
  });

  // Summary stats
  const totalOfficers = allOfficers.length;
  const onlineOfficers = allOfficers.filter(o => o.last_seen_seconds !== null && o.last_seen_seconds < 120).length;
  const lowBattery = allOfficers.filter(o => o.battery_level !== null && o.battery_level <= 20).length;
  const gpsOff = allOfficers.filter(o => o.gps_enabled === false).length;
  const activeAlerts = alertCount;

  // Find SI name for a group
  const siNameForGroup = (gid: string) =>
    officers.sis.find(s => s.si_group_id === gid)?.name || gid;

  // ── Perf name lookup ──────────────────────────────────────────────────────────
  const perfWithNames = performance.map(p => ({
    ...p,
    displayName: allOfficers.find(o => o.personnel_id === p.personnel_id)?.name || p.personnel_id,
    badge_id: allOfficers.find(o => o.personnel_id === p.personnel_id)?.badge_id || "",
  })).sort((a, b) => (b.compliance_score || 0) - (a.compliance_score || 0));

  const tabBadge = (t: Tab) => t === "alerts" && activeAlerts > 0 ? activeAlerts : null;

  const TAB_LABELS: Record<Tab, string> = {
    overview: "Overview",
    officers: "Officers",
    alerts: "Alerts",
    map: "Map",
    performance: "Performance",
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-[#003087] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-20">
        <div>
          <p className="font-bold text-sm">Smart Bandobust — DSP</p>
          <p className="text-xs text-blue-200">{dashboard?.dsp_name || ""}</p>
        </div>
        <div className="flex items-center gap-2">
          {!isOnline && <span className="text-xs bg-red-500 px-2 py-0.5 rounded">Offline</span>}
          <LanguageSelector />
          <button onClick={logout} className="text-xs bg-white/20 px-2 py-1 rounded">Logout</button>
        </div>
      </header>

      {/* Tabs */}
      <div className="bg-white border-b flex overflow-x-auto sticky top-[53px] z-10">
        {(["overview", "officers", "alerts", "map", "performance"] as Tab[]).map((t_) => {
          const badge = tabBadge(t_);
          return (
            <button
              key={t_}
              onClick={() => setTab(t_)}
              className={`flex-shrink-0 flex-1 min-w-[64px] py-2.5 text-xs font-medium relative ${
                tab === t_ ? "border-b-2 border-[#003087] text-[#003087]" : "text-gray-500"
              }`}
            >
              {TAB_LABELS[t_]}
              {badge && (
                <span className="absolute top-1 right-1 bg-red-500 text-white text-[9px] font-bold rounded-full w-4 h-4 flex items-center justify-center">
                  {badge > 9 ? "9+" : badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Content */}
      <div className="p-3">

        {/* ── OVERVIEW ─────────────────────────────────────────────────────── */}
        {tab === "overview" && (
          <div className="space-y-3">
            {/* Stats row */}
            <div className="grid grid-cols-4 gap-2">
              {[
                { label: "Officers", value: totalOfficers, color: "bg-blue-50 text-blue-700" },
                { label: "Online", value: onlineOfficers, color: "bg-green-50 text-green-700" },
                { label: "Alerts", value: activeAlerts, color: activeAlerts > 0 ? "bg-red-50 text-red-700" : "bg-gray-50 text-gray-500" },
                { label: "Low Bat", value: lowBattery, color: lowBattery > 0 ? "bg-orange-50 text-orange-700" : "bg-gray-50 text-gray-500" },
              ].map(s => (
                <div key={s.label} className={`rounded-xl p-2.5 text-center ${s.color}`}>
                  <p className="text-xl font-bold">{s.value}</p>
                  <p className="text-[10px] font-medium mt-0.5">{s.label}</p>
                </div>
              ))}
            </div>

            {/* GPS off warning */}
            {gpsOff > 0 && (
              <div className="bg-yellow-50 border border-yellow-200 rounded-xl px-3 py-2 flex items-center gap-2 text-sm text-yellow-800">
                <span className="text-base">⚠️</span>
                <span><strong>{gpsOff}</strong> officer{gpsOff > 1 ? "s" : ""} have GPS off</span>
              </div>
            )}

            {/* Send high alert */}
            <div>
              {showAlertForm ? (
                <div className="bg-white rounded-xl shadow p-3 space-y-2">
                  <p className="text-sm font-semibold text-red-700">📢 Send High Alert to All</p>
                  <textarea
                    className="w-full border rounded-lg px-3 py-2 text-sm resize-none"
                    rows={3}
                    placeholder="Alert message…"
                    value={alertMsg}
                    onChange={e => setAlertMsg(e.target.value)}
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={sendHighAlert}
                      disabled={!alertMsg.trim() || sendingAlert}
                      className="flex-1 bg-red-600 text-white py-2 rounded-lg text-sm font-medium disabled:opacity-50"
                    >
                      {sendingAlert ? "Sending…" : "Send Alert"}
                    </button>
                    <button
                      onClick={() => { setShowAlertForm(false); setAlertMsg(""); }}
                      className="px-4 py-2 border rounded-lg text-sm text-gray-600"
                    >Cancel</button>
                  </div>
                </div>
              ) : (
                <button
                  onClick={() => setShowAlertForm(true)}
                  className="w-full bg-red-600 text-white py-2.5 rounded-xl text-sm font-semibold"
                >
                  📢 Send High Alert
                </button>
              )}
            </div>

            {/* Group filter */}
            <select
              value={groupFilter}
              onChange={e => setGroupFilter(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
            >
              {allGroupIds.map(id => (
                <option key={id} value={id}>{id === "ALL" ? "All Groups" : `${id} — ${siNameForGroup(id)}`}</option>
              ))}
            </select>

            {/* SI group cards */}
            {(groupFilter === "ALL" ? groups : groups.filter((g: any) => g.si_group_id === groupFilter)).map((g: any) => {
              const siOfficer = officers.sis.find(s => s.si_group_id === g.si_group_id);
              const groupConstables = officers.constables.filter(c => c.si_group_id === g.si_group_id);
              const online = groupConstables.filter(c => c.last_seen_seconds !== null && c.last_seen_seconds < 120).length;
              const lowBat = groupConstables.filter(c => c.battery_level !== null && c.battery_level <= 20).length;
              const gpsOffCount = groupConstables.filter(c => c.gps_enabled === false).length;
              return (
                <div key={g.si_group_id} className="bg-white rounded-xl shadow p-4 space-y-3">
                  {/* SI row */}
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold bg-purple-100 text-purple-800 px-2 py-0.5 rounded">
                          [{g.si_group_id}]
                        </span>
                        <span className="text-xs bg-purple-50 text-purple-700 px-1.5 py-0.5 rounded font-medium">SI</span>
                      </div>
                      <p className="font-semibold text-sm mt-1">{g.si_name}</p>
                      {g.si_badge && <p className="text-xs text-gray-400 font-mono">#{g.si_badge}</p>}
                    </div>
                    {siOfficer && (
                      <button
                        onClick={() => setSelectedOfficer(siOfficer)}
                        className="text-xs text-blue-600 underline"
                      >Details</button>
                    )}
                  </div>

                  {/* SI device status */}
                  {siOfficer && (
                    <div className="flex gap-3 text-xs">
                      <span className={batteryColor(siOfficer.battery_level)}>
                        🔋 {siOfficer.battery_level !== null ? `${siOfficer.battery_level}%` : "—"}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className={`inline-block w-2 h-2 rounded-full border ${siOfficer.gps_enabled === true ? "bg-green-500 border-green-500" : "bg-white border-gray-400"}`} />
                        GPS {siOfficer.gps_enabled === true ? "ON" : "OFF"}
                      </span>
                      <span className="text-gray-400">{lastSeenLabel(siOfficer.last_seen_seconds)}</span>
                    </div>
                  )}

                  {/* Constable summary */}
                  <div className="flex gap-3 text-xs pt-2 border-t border-gray-100">
                    <span className="text-gray-600"><strong>{g.constable_count}</strong> constables</span>
                    <span className="text-green-600"><strong>{online}</strong> online</span>
                    {lowBat > 0 && <span className="text-orange-500"><strong>{lowBat}</strong> low bat</span>}
                    {gpsOffCount > 0 && <span className="text-red-500"><strong>{gpsOffCount}</strong> GPS off</span>}
                  </div>

                  {/* Constable rows (compact) */}
                  {groupConstables.length > 0 && (
                    <div className="space-y-1 pt-1">
                      {groupConstables.slice(0, 5).map(c => (
                        <ConstableRow
                          key={c.personnel_id}
                          personnelId={c.personnel_id}
                          name={c.name}
                          badgeId={c.badge_id}
                          phone={c.phone}
                          siGroupId={c.si_group_id}
                          gpsEnabled={c.gps_enabled}
                          networkConnected={c.network_connected}
                          batteryLevel={c.battery_level}
                          isInside={c.is_inside}
                          lastStatusAt={c.last_status_at}
                          onClick={() => setSelectedOfficer(c)}
                        />
                      ))}
                      {groupConstables.length > 5 && (
                        <button
                          onClick={() => { setGroupFilter(g.si_group_id); setTab("officers"); }}
                          className="text-xs text-blue-600 underline pl-1"
                        >
                          +{groupConstables.length - 5} more → view all
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {groups.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-8">No groups assigned</p>
            )}
          </div>
        )}

        {/* ── OFFICERS ──────────────────────────────────────────────────────── */}
        {tab === "officers" && (
          <div className="space-y-3">
            {/* Filters */}
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="Search name / badge…"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="flex-1 border rounded-lg px-3 py-2 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <select
                value={groupFilter}
                onChange={e => setGroupFilter(e.target.value)}
                className="flex-1 border rounded-lg px-3 py-2 text-sm"
              >
                {allGroupIds.map(id => (
                  <option key={id} value={id}>{id === "ALL" ? "All Groups" : id}</option>
                ))}
              </select>
              <select
                value={roleFilter}
                onChange={e => setRoleFilter(e.target.value as any)}
                className="border rounded-lg px-3 py-2 text-sm"
              >
                <option value="ALL">All Roles</option>
                <option value="SI">SI</option>
                <option value="CONSTABLE">Constable</option>
              </select>
            </div>

            <p className="text-xs text-gray-400">{filteredOfficers.length} officers</p>

            {/* SI section */}
            {(roleFilter === "ALL" || roleFilter === "SI") && (
              <div className="space-y-2">
                {filteredOfficers.filter(o => o.role === "SI").map(o => (
                  <div
                    key={o.personnel_id}
                    onClick={() => setSelectedOfficer(o)}
                    className="bg-white rounded-xl shadow px-4 py-3 cursor-pointer active:bg-gray-50"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm">{o.name}</span>
                          <span className="text-xs bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded font-medium">SI</span>
                        </div>
                        <p className="text-xs text-gray-400 font-mono">#{o.badge_id} · {o.si_group_id}</p>
                        {o.location_name && <p className="text-xs text-gray-500 mt-0.5">📍 {o.location_name}</p>}
                      </div>
                      <div className="text-right space-y-1">
                        <span className={`text-xs font-semibold ${batteryColor(o.battery_level)}`}>
                          {o.battery_level !== null ? `🔋 ${o.battery_level}%` : "—"}
                        </span>
                        <p className="text-xs text-gray-400">{lastSeenLabel(o.last_seen_seconds)}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 mt-2 text-xs">
                      <span className="flex items-center gap-1">
                        <span className={`inline-block w-2 h-2 rounded-full border ${o.gps_enabled === true ? "bg-green-500 border-green-500" : "bg-white border-gray-400"}`} />
                        GPS {o.gps_enabled === true ? "ON" : "OFF"}
                      </span>
                      {o.duty_status && (
                        <span className={`px-1.5 py-0.5 rounded font-medium ${o.duty_status === "ACTIVE" ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"}`}>
                          {o.duty_status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Constable section */}
            {(roleFilter === "ALL" || roleFilter === "CONSTABLE") && (
              <div className="space-y-1">
                {filteredOfficers.filter(o => o.role === "CONSTABLE").map(o => (
                  <ConstableRow
                    key={o.personnel_id}
                    personnelId={o.personnel_id}
                    name={o.name}
                    badgeId={o.badge_id}
                    phone={o.phone}
                    siGroupId={o.si_group_id}
                    gpsEnabled={o.gps_enabled}
                    networkConnected={o.network_connected}
                    batteryLevel={o.battery_level}
                    isInside={o.is_inside}
                    lastStatusAt={o.last_status_at}
                    onClick={() => setSelectedOfficer(o)}
                  />
                ))}
              </div>
            )}

            {filteredOfficers.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-8">No officers found</p>
            )}
          </div>
        )}

        {/* ── ALERTS ────────────────────────────────────────────────────────── */}
        {tab === "alerts" && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold">
                {alerts.length} alerts
                {activeAlerts > 0 && (
                  <span className="ml-2 bg-red-100 text-red-700 text-xs px-2 py-0.5 rounded-full font-bold">
                    {activeAlerts} active
                  </span>
                )}
              </p>
              <button onClick={fetchAlerts} className="text-xs text-blue-600 underline">Refresh</button>
            </div>

            {/* Alert cards */}
            {alerts.map(a => (
              <div key={a.alert_id} className={`bg-white rounded-xl shadow px-4 py-3 border-l-4 ${
                a.type === "sos" ? "border-red-500" :
                a.type === "geofence_breach" ? "border-orange-400" :
                a.type === "no_movement" ? "border-yellow-400" :
                "border-blue-400"
              }`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${
                        a.type === "sos" ? "bg-red-100 text-red-700" :
                        a.type === "geofence_breach" ? "bg-orange-100 text-orange-700" :
                        "bg-blue-100 text-blue-700"
                      }`}>{a.type?.replace(/_/g, " ")}</span>
                      <span className={`text-xs px-1.5 py-0.5 rounded font-medium ${
                        a.status === "ACTIVE" ? "bg-red-50 text-red-600" :
                        a.status === "ACKNOWLEDGED" ? "bg-green-50 text-green-600" :
                        "bg-gray-100 text-gray-500"
                      }`}>{a.status}</span>
                    </div>

                    {/* Officer identity */}
                    {(a.name || a.badge_id) && (
                      <div className="flex items-center gap-1.5 mt-1.5 flex-wrap">
                        {a.name && <span className="text-xs font-semibold text-gray-800">{a.name}</span>}
                        {a.badge_id && <span className="text-xs font-mono bg-gray-100 text-gray-600 px-1.5 rounded">#{a.badge_id}</span>}
                        {a.role && (
                          <span className={`text-xs px-1.5 rounded font-medium ${
                            a.role === "SI" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"
                          }`}>{a.role}</span>
                        )}
                        {a.si_group_id && <span className="text-xs text-gray-400">[{a.si_group_id}]</span>}
                        {a.phone && (
                          <a href={`tel:${a.phone}`} className="text-xs text-blue-600 underline">📞 {a.phone}</a>
                        )}
                      </div>
                    )}

                    {a.message && <p className="text-xs text-gray-600 mt-1">{a.message}</p>}
                    <p className="text-xs text-gray-400 mt-1">{new Date(a.created_at).toLocaleString()}</p>
                  </div>

                  {a.status === "ACTIVE" && (
                    <button
                      onClick={() => acknowledgeAlert(a.alert_id)}
                      className="text-xs bg-green-600 text-white px-2 py-1 rounded-lg font-medium flex-shrink-0"
                    >
                      ACK
                    </button>
                  )}
                </div>
              </div>
            ))}

            {alerts.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-8">No alerts</p>
            )}
          </div>
        )}

        {/* ── MAP ───────────────────────────────────────────────────────────── */}
        {tab === "map" && (
          <LiveMap
              officers={mapData}
              isOffline={!isOnline}
              height="calc(100vh - 140px)"
              activeRoles={mapRoles}
              onRoleToggle={toggleMapRole}
              availableRoles={["CONSTABLE", "SI", "CI"]}
            />
        )}

        {/* ── PERFORMANCE ───────────────────────────────────────────────────── */}
        {tab === "performance" && (
          <div className="space-y-2">
            <p className="text-xs text-gray-400">{perfWithNames.length} records</p>
            {perfWithNames.map((p: any) => (
              <div
                key={p.personnel_id + (p.duty_id || "")}
                onClick={() => {
                  const o = allOfficers.find(o => o.personnel_id === p.personnel_id);
                  if (o) setSelectedOfficer(o);
                }}
                className="bg-white rounded-xl shadow px-4 py-3 cursor-pointer active:bg-gray-50"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-sm">{p.displayName}</p>
                    {p.badge_id && <p className="text-xs text-gray-400 font-mono">#{p.badge_id}</p>}
                  </div>
                  <div className="text-right">
                    <p className={`text-lg font-bold ${
                      (p.compliance_score || 0) >= 80 ? "text-green-600" :
                      (p.compliance_score || 0) >= 60 ? "text-yellow-600" : "text-red-600"
                    }`}>{(p.compliance_score || 0).toFixed(0)}%</p>
                    <p className="text-xs text-gray-400">compliance</p>
                  </div>
                </div>
                <div className="flex gap-4 text-xs text-gray-500 mt-2">
                  <span>Violations: <strong className={p.violation_count > 0 ? "text-red-600" : ""}>{p.violation_count || 0}</strong></span>
                  {p.rating && <span>Rating: <strong>★ {p.rating}/5</strong></span>}
                  {p.notes && <span className="truncate text-gray-400">{p.notes}</span>}
                </div>
                {/* Compliance bar */}
                <div className="mt-2 bg-gray-100 rounded-full h-1.5">
                  <div
                    className={`h-1.5 rounded-full ${
                      (p.compliance_score || 0) >= 80 ? "bg-green-500" :
                      (p.compliance_score || 0) >= 60 ? "bg-yellow-500" : "bg-red-500"
                    }`}
                    style={{ width: `${Math.min(p.compliance_score || 0, 100)}%` }}
                  />
                </div>
              </div>
            ))}
            {perfWithNames.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-8">No performance data</p>
            )}
          </div>
        )}
      </div>

      {/* Officer detail slide-over */}
      {selectedOfficer && (
        <OfficerDetailPanel
          officer={selectedOfficer}
          onClose={() => setSelectedOfficer(null)}
          token={token}
        />
      )}

      {/* Rating modal */}
      {ratingTarget && (
        <RatingModal
          personnelId={ratingTarget.personnelId}
          personnelName={ratingTarget.personnelName}
          dutyId={ratingTarget.dutyId}
          rateEndpoint="/api/dsp/rate-si"
          onClose={() => setRatingTarget(null)}
          onSuccess={() => setRatingTarget(null)}
        />
      )}
    </div>
  );
}
