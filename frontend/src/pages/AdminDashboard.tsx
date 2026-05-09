/**
 * AdminDashboard — desktop-only (enforced by useDeviceGuard).
 * All hooks must be called before any conditional return (React rules).
 */
import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";
import { useDeviceGuard } from "@/hooks/useDeviceGuard";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { usePushNotifications } from "@/hooks/usePushNotifications";
import { OfficerSearch } from "@/components/OfficerSearch";
import { SectorCard } from "@/components/SectorCard";
import { LiveMap, type OfficerLocation, type TrailPoint, type FoodPin } from "@/components/LiveMap";
import { AlertFeed } from "@/components/AlertFeed";
import ImportDuties from "./ImportDuties";
import { LanguageSelector } from "@/components/LanguageSelector";

const BASE_URL = "";

type Tab = "overview" | "map" | "import" | "performance" | "alerts" | "food" | "broadcast";

export default function AdminDashboard() {
  const { t } = useTranslation();
  const { token, personnelId, role, logout } = useAuthStore();
  const isDesktop = useDeviceGuard(role);
  usePushNotifications(); // register FCM token on every login
  const { isOnline } = useNetworkStatus();

  const [tab, setTab] = useState<Tab>(
    () => (localStorage.getItem("admin_tab") as Tab) || "overview"
  );
  const handleTabChange = (t: Tab) => { localStorage.setItem("admin_tab", t); setTab(t); };
  const [overview, setOverview] = useState<any>(null);
  const [groups, setGroups] = useState<any[]>([]);
  const [groupDetails, setGroupDetails] = useState<Record<string, any>>({});
  const [mapData, setMapData] = useState<OfficerLocation[]>([]);
  const [mapRoles, setMapRoles] = useState<Set<string>>(() => new Set(["CONSTABLE", "SI", "CI", "DSP"]));
  const toggleMapRole = (role: string) =>
    setMapRoles((prev) => { const next = new Set(prev); next.has(role) ? next.delete(role) : next.add(role); return next; });
  const [performance, setPerformance] = useState<any[]>([]);
  const [perfSort, setPerfSort] = useState("auto_rating");
  const [groupFilter, setGroupFilter] = useState("ALL");
  const [exportLoading, setExportLoading] = useState(false);
  const [foodRequests, setFoodRequests] = useState<any[]>([]);
  const [officers, setOfficers] = useState<any[]>([]);
  const [selectedConstable, setSelectedConstable] = useState<any | null>(null);
  const [highlightedOfficer, setHighlightedOfficer] = useState<string | null>(null);
  const [sosAlerts, setSosAlerts] = useState<any[]>([]);
  const [officerTrails, setOfficerTrails] = useState<Record<string, TrailPoint[]>>({});
  const [foodPins, setFoodPins] = useState<FoodPin[]>([]);
  const [broadcastHistory, setBroadcastHistory] = useState<any[]>([]);
  const [bcastType, setBcastType] = useState("VIP_HIGH_ALERT");
  const [bcastTarget, setBcastTarget] = useState("ALL");
  const [bcastTargetId, setBcastTargetId] = useState("");
  const [bcastMessage, setBcastMessage] = useState("");
  const [bcastLoading, setBcastLoading] = useState(false);
  const [bcastSent, setBcastSent] = useState(false);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [personDetail, setPersonDetail] = useState<any | null>(null);
  const [personDetailLoading, setPersonDetailLoading] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);
  const [resetDone, setResetDone] = useState(false);
  const [expandedCI, setExpandedCI] = useState<string | null>(null);
  const [expandedSI, setExpandedSI] = useState<string | null>(null);

  const headers = { Authorization: `Bearer ${token}` };
  // Track which group IDs have already been loaded to prevent re-fetching
  const loadedGroupIdsRef = useRef<Set<string>>(new Set());

  // ── Data fetchers (all useCallback before conditional return) ─────────────

  const fetchAll = useCallback(async () => {
    if (!token) return;
    try {
      const [ovRes, grpRes, mapRes] = await Promise.all([
        fetch(`${BASE_URL}/api/admin/dashboard-overview`, { headers }),
        fetch(`${BASE_URL}/api/admin/groups`, { headers }),
        fetch(`${BASE_URL}/api/admin/live-map?roles=${[...mapRoles].join(",")}`, { headers }),
      ]);
      if (ovRes.ok) setOverview(await ovRes.json());
      if (grpRes.ok) setGroups(await grpRes.json());
      if (mapRes.ok) setMapData(await mapRes.json());
    } catch { /* offline */ }
  }, [token]);

  const fetchPerformance = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`${BASE_URL}/api/admin/performance-panel?sort_by=${perfSort}`, { headers });
    if (res.ok) setPerformance(await res.json());
  }, [token, perfSort]);

  const fetchGroupDetail = useCallback(async (siGroupId: string) => {
    if (groupDetails[siGroupId]) return;
    const res = await fetch(`${BASE_URL}/api/admin/groups/${siGroupId}`, { headers });
    if (res.ok) {
      const data = await res.json();
      setGroupDetails((prev) => ({ ...prev, [siGroupId]: data }));
    }
  }, [token, groupDetails]);

  const fetchFoodRequests = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/food/requests`, { headers });
      if (res.ok) setFoodRequests(await res.json());
    } catch { /* ignore */ }
  }, [token]);

  const fetchFoodPins = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/food/map-pins`, { headers });
      if (res.ok) setFoodPins(await res.json());
    } catch { /* ignore */ }
  }, [token]);

  const fetchMapOnly = useCallback(async () => {
    if (!token) return;
    try {
      const rolesParam = [...mapRoles].join(",");
      const r = await fetch(`${BASE_URL}/api/admin/live-map?roles=${rolesParam}`, { headers });
      if (r.ok) setMapData(await r.json());
    } catch { /* offline */ }
  }, [token, mapRoles]);

  // ── Effects (all before conditional return) ───────────────────────────────

  useEffect(() => {
    let cancelled = false;
    const schedule = async () => {
      await fetchAll();
      if (!cancelled) {
        const delay = 30_000;
        setTimeout(schedule, delay);
      }
    };
    schedule();
    return () => { cancelled = true; };
  }, [fetchAll]);

  // Re-fetch immediately when role filter changes, then keep polling every 60s
  useEffect(() => {
    fetchMapOnly();
    const iv = setInterval(fetchMapOnly, 15_000);
    return () => clearInterval(iv);
  }, [fetchMapOnly]);

  const fetchOfficers = useCallback(async () => {
    if (!token) return;
    const res = await fetch(`${BASE_URL}/api/admin/search-officers?q=`, { headers });
    if (res.ok) setOfficers(await res.json());
  }, [token]);

  const fetchTrails = useCallback(async (liveOfficers: OfficerLocation[]) => {
    if (!token || liveOfficers.length === 0) return;
    const ids = liveOfficers.map((o) => o.personnel_id).join(",");
    try {
      const res = await fetch(`${BASE_URL}/api/map/officer-trails?personnel_ids=${ids}&hours=8`, { headers });
      if (res.ok) setOfficerTrails(await res.json());
    } catch { /* offline */ }
  }, [token]);

  const fetchBroadcastHistory = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/admin/broadcast-history`, { headers });
      if (res.ok) setBroadcastHistory(await res.json());
    } catch { /* offline */ }
  }, [token]);

  const fetchSosAlerts = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${BASE_URL}/api/admin/sos-alerts`, { headers });
      if (res.ok) setSosAlerts(await res.json());
    } catch { /* offline */ }
  }, [token]);

  const fetchPersonDetail = useCallback(async (pid: string) => {
    setSelectedPersonId(pid);
    setPersonDetailLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/admin/person-detail/${pid}`, { headers });
      if (res.ok) setPersonDetail(await res.json());
    } finally { setPersonDetailLoading(false); }
  }, [token]);

  // Fetch group details for groups not yet loaded.
  // Uses a ref (not groupDetails state) so adding one group never triggers
  // a re-render loop that re-fires this for all remaining groups.
  const fetchAllGroupDetails = useCallback(async (grps: any[]) => {
    if (!token) return;
    for (const g of grps) {
      if (g.si_group_id && !loadedGroupIdsRef.current.has(g.si_group_id)) {
        const res = await fetch(`${BASE_URL}/api/admin/groups/${g.si_group_id}`, { headers });
        if (res.ok) {
          const data = await res.json();
          loadedGroupIdsRef.current.add(g.si_group_id);
          setGroupDetails((prev) => ({ ...prev, [g.si_group_id]: data }));
        }
      }
    }
  }, [token]); // no groupDetails dep — ref tracks loaded state instead

  useEffect(() => {
    if (tab === "performance") fetchPerformance();
    if (tab === "food") fetchFoodRequests();
    if (tab === "alerts") fetchSosAlerts();
    if (tab === "map") { if (mapData.length > 0) fetchTrails(mapData); fetchFoodPins(); }
    if (tab === "overview" && groups.length > 0) fetchAllGroupDetails(groups);
    if (tab === "broadcast") { fetchBroadcastHistory(); if (officers.length === 0) fetchOfficers(); }
  }, [tab, fetchPerformance, fetchFoodRequests, fetchFoodPins, fetchSosAlerts, fetchTrails, fetchAllGroupDetails, fetchBroadcastHistory, fetchOfficers, mapData, groups, officers.length]);

  // ── Desktop guard (after ALL hooks) ──────────────────────────────────────

  if (!isDesktop) {
    return (
      <div className="fixed inset-0 bg-[#003087] text-white flex items-center justify-center p-8">
        <div className="text-center max-w-sm">
          <p className="text-4xl mb-4">🖥️</p>
          <h1 className="text-xl font-bold mb-2">{t("admin.desktopRequired")}</h1>
          <p className="text-blue-200">{t("admin.desktopMessage")}</p>
        </div>
      </div>
    );
  }

  // ── Helpers ───────────────────────────────────────────────────────────────

  const handleExport = async () => {
    if (!token) return;
    setExportLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/api/admin/export-excel`, { headers });
      if (res.ok) {
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "bandobust_report.xlsx";
        a.click();
        URL.revokeObjectURL(url);
      }
    } finally {
      setExportLoading(false);
    }
  };

  const resolveAlert = async (alertId: string) => {
    await fetch(`${BASE_URL}/api/admin/resolve-alert/${alertId}`, { method: "POST", headers });
    setSosAlerts((prev) => prev.filter((a) => a.alert_id !== alertId));
  };

  const updateFoodStatus = async (id: string, status: string) => {
    await fetch(`${BASE_URL}/api/food/requests/${id}/status`, {
      method: "PATCH",
      headers: { ...headers, "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    fetchFoodRequests();
  };

  // Build sector hierarchy: DSP → (CI →) SI groups
  const ZONE_COLORS = ["#003087", "#C0392B", "#27AE60", "#8E44AD", "#E67E22", "#1ABC9C"];
  const dspMap = new Map<string, { dspName: string; color: string; siGroups: any[] }>();
  let colorIdx = 0;
  for (const group of groups) {
    const key = group.dsp_name || group.ci_name || "Unknown DSP";
    if (!dspMap.has(key)) {
      dspMap.set(key, { dspName: key, color: ZONE_COLORS[colorIdx++ % ZONE_COLORS.length], siGroups: [] });
    }
    dspMap.get(key)!.siGroups.push(group);
  }

  const ROLE_FILTERS = [
    { key: "ALL",       label: "All",        bg: "bg-[#003087]", ring: "ring-[#003087]" },
    { key: "CI",        label: "CI",         bg: "bg-teal-600",  ring: "ring-teal-600" },
    { key: "SI",        label: "SI",         bg: "bg-purple-600",ring: "ring-purple-600" },
    { key: "CONSTABLE", label: "Constable",  bg: "bg-orange-600",ring: "ring-orange-600" },
  ];

  const FOOD_STATUS_COLORS: Record<string, string> = {
    PENDING: "bg-yellow-100 text-yellow-800",
    PREPARING: "bg-blue-100 text-blue-800",
    DELIVERED: "bg-green-100 text-green-800",
    CANCELLED: "bg-gray-100 text-gray-500",
  };

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <header className="bg-[#003087] text-white px-4 py-2.5 flex items-center justify-between sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="AP Police" className="h-8 w-8 object-contain rounded-full bg-white/10 p-0.5" />
          <span className="font-bold text-sm sm:text-base">Smart Bandobust</span>
          <span className={`text-xs px-2 py-0.5 rounded-full ${isOnline ? "bg-green-500" : "bg-red-500"}`}>
            {isOnline ? t("admin.online") : t("admin.offline")}
          </span>
        </div>
        <div className="flex items-center gap-2 sm:gap-3">
          <LanguageSelector />
          <button onClick={logout} className="text-xs bg-white/20 px-2 py-1 rounded hover:bg-white/30">
            {t("auth.logout")}
          </button>
        </div>
      </header>

      {/* Tab bar */}
      <div className="bg-white border-b px-2 sm:px-6 flex gap-0 sm:gap-1 overflow-x-auto">
        {(["overview", "map", "import", "performance", "food", "alerts", "broadcast"] as Tab[]).map((t_) => (
          <button
            key={t_}
            onClick={() => handleTabChange(t_)}
            className={`px-3 sm:px-4 py-3 text-xs sm:text-sm font-medium border-b-2 whitespace-nowrap transition-colors ${
              tab === t_
                ? "border-[#003087] text-[#003087]"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            {t_ === "overview" ? t("admin.overview") :
             t_ === "map" ? t("admin.liveMap") :
             t_ === "import" ? t("admin.import") :
             t_ === "performance" ? t("admin.performance") :
             t_ === "food" ? t("admin.foodSupply") :
             t_ === "broadcast" ? "📢 Broadcast" :
             t_ === "alerts" ? (
               <>
                 {t("admin.alerts")}
                 {sosAlerts.length > 0 && (
                   <span className="ml-1 bg-red-500 text-white text-xs rounded-full px-1.5 py-0.5">
                     {sosAlerts.length}
                   </span>
                 )}
               </>
             ) : t("admin.alerts")}
          </button>
        ))}
        <button
          onClick={handleExport}
          disabled={exportLoading}
          className="ml-auto px-3 sm:px-4 py-3 text-xs sm:text-sm text-[#003087] font-medium hover:bg-gray-50 disabled:opacity-50 whitespace-nowrap"
        >
          {exportLoading ? t("admin.exporting") : t("admin.exportExcel")}
        </button>
      </div>

      <div className="p-4 sm:p-6">
        {/* Overview */}
        {tab === "overview" && (
          <div className="max-w-5xl mx-auto space-y-4">
            {overview && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4 mb-6">
                {[
                  { label: t("admin.totalPersonnel"), value: overview.total_personnel },
                  { label: t("admin.activeDuties"), value: overview.active_duties },
                  { label: t("admin.violationsToday"), value: overview.violations_today },
                  { label: t("admin.groups"), value: groups.length },
                ].map((kpi) => (
                  <div key={kpi.label} className="bg-white rounded-xl shadow p-4 text-center">
                    <p className="text-2xl font-bold text-[#003087]">{kpi.value ?? "—"}</p>
                    <p className="text-xs text-gray-500 mt-1">{kpi.label}</p>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <div className="flex items-center gap-2">
                {ROLE_FILTERS.map((rf) => (
                  <button
                    key={rf.key}
                    onClick={() => setGroupFilter(rf.key)}
                    className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all duration-200 ${
                      groupFilter === rf.key
                        ? `${rf.bg} text-white shadow-md ring-2 ${rf.ring} ring-offset-1`
                        : "bg-white text-gray-600 border border-gray-300 hover:border-gray-400 hover:shadow-sm"
                    }`}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>
              <div className="ml-auto">
                <OfficerSearch onSelect={(r) => {
                  setHighlightedOfficer(r.personnel_id);
                  handleTabChange("map");
                }} />
              </div>
            </div>

            {/* ALL — full hierarchy */}
            {groupFilter === "ALL" && (
              <>
                {Array.from(dspMap.values()).map((dsp) => {
                  if (dsp.siGroups.length === 0) return null;
                  return (
                    <SectorCard
                      key={dsp.dspName}
                      dspName={dsp.dspName}
                      zoneColorHex={dsp.color}
                      onPersonClick={fetchPersonDetail}
                      siGroups={dsp.siGroups.map((g) => ({
                        si_group_id: g.si_group_id,
                        si_name: g.si_name,
                        ci_name: g.ci_name || "",
                        si_personnel_id: groupDetails[g.si_group_id]?.si?.personnel_id,
                        zone_color_hex: g.zone_color_hex,
                        constables: groupDetails[g.si_group_id]?.constables || [],
                        alerts: groupDetails[g.si_group_id]?.recent_alerts || [],
                      }))}
                    />
                  );
                })}
              </>
            )}


            {/* CI — accordion hierarchy: CI → SI Groups → Constables */}
            {groupFilter === "CI" && (() => {
              // Build CI → SI groups map
              const ciMap = new Map<string, { ciName: string; color: string; siGroups: any[] }>();
              for (const dsp of Array.from(dspMap.values())) {
                for (const g of dsp.siGroups) {
                  const ciKey = g.ci_name || "Unassigned CI";
                  if (!ciMap.has(ciKey)) {
                    ciMap.set(ciKey, { ciName: ciKey, color: dsp.color, siGroups: [] });
                  }
                  ciMap.get(ciKey)!.siGroups.push(g);
                }
              }
              return (
                <div className="space-y-3">
                  {Array.from(ciMap.values()).map((ci) => {
                    const isCIOpen = expandedCI === ci.ciName;
                    const totalConstables = ci.siGroups.reduce((acc, g) => acc + (g.constable_count || 0), 0);
                    return (
                      <div key={ci.ciName} className="bg-white rounded-xl shadow border-l-4 border-teal-500">
                        {/* CI Card Header — click to expand/collapse */}
                        <div
                          className="flex items-center justify-between p-5 cursor-pointer hover:bg-teal-50 transition-colors rounded-xl"
                          onClick={() => {
                            setExpandedCI(isCIOpen ? null : ci.ciName);
                            setExpandedSI(null);
                          }}
                        >
                          <div className="flex items-center gap-3">
                            <span className="w-5 h-5 rounded-full bg-teal-500 flex-shrink-0" />
                            <div>
                              <h3 className="font-bold text-base text-gray-800">{ci.ciName}</h3>
                              <span className="inline-block text-xs font-semibold bg-teal-100 text-teal-700 px-2 py-0.5 rounded-full">CI</span>
                            </div>
                          </div>
                          <div className="flex items-center gap-4">
                            <div className="text-right text-xs text-gray-500">
                              <span className="font-bold text-teal-700 text-sm">{ci.siGroups.length}</span> SI &nbsp;·&nbsp;
                              <span className="font-bold text-teal-700 text-sm">{totalConstables}</span> Constables
                            </div>
                            <span className="text-gray-400 text-lg">{isCIOpen ? "▲" : "▼"}</span>
                          </div>
                        </div>

                        {/* SI Groups — shown when CI is expanded */}
                        {isCIOpen && (
                          <div className="border-t border-gray-100 px-4 pb-3 pt-2 space-y-2">
                            {ci.siGroups.map((g) => {
                              const isSIOpen = expandedSI === g.si_group_id;
                              const detail = groupDetails[g.si_group_id];
                              const constables = detail?.constables || [];
                              // Trigger load if not yet loaded
                              if (!detail && g.si_group_id) {
                                fetchGroupDetail(g.si_group_id);
                              }
                              return (
                                <div key={g.si_group_id} className="bg-white rounded-xl shadow border-l-4 border-purple-500">
                                  {/* SI Card Header — click to expand/collapse */}
                                  <div
                                    className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-purple-50 transition-colors rounded-xl"
                                    onClick={() => setExpandedSI(isSIOpen ? null : g.si_group_id)}
                                  >
                                    <div className="flex items-center gap-2">
                                      <span className="w-4 h-4 rounded-full bg-purple-500 flex-shrink-0" />
                                      <div>
                                        <p className="font-semibold text-sm text-gray-800">{g.si_name}</p>
                                        <div className="flex items-center gap-2">
                                          <span className="text-xs font-semibold bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded-full">SI</span>
                                          <span className="text-xs font-mono bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">{g.si_group_id}</span>
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-3">
                                      <div className="text-right text-xs text-gray-500">
                                        <span className="font-bold text-purple-700">{g.constable_count || constables.length}</span> Constables
                                      </div>
                                      <span className="text-gray-400">{isSIOpen ? "▲" : "▼"}</span>
                                    </div>
                                  </div>

                                  {/* Constables — shown when SI is expanded */}
                                  {isSIOpen && (
                                    <div className="border-t border-gray-100 px-4 pb-3 pt-2 space-y-1">
                                      {constables.length === 0 && (
                                        <p className="text-xs text-gray-400 text-center py-2">
                                          {detail ? "No constables in this group" : "Loading…"}
                                        </p>
                                      )}
                                      {constables.map((c: any) => (
                                        <div
                                          key={c.personnel_id}
                                          className="bg-white rounded-xl shadow p-4 hover:shadow-lg transition-shadow cursor-pointer border-l-4 border-orange-400"
                                          onClick={() => fetchPersonDetail(c.personnel_id)}
                                        >
                                          <div className="flex items-center justify-between mb-2">
                                            <div>
                                              <p className="font-semibold text-sm text-gray-800">{c.name}</p>
                                              <p className="text-xs text-gray-400 font-mono">#{c.badge_id}</p>
                                            </div>
                                            <span className="text-xs font-semibold bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full">Constable</span>
                                          </div>
                                          <div className="flex items-center gap-3 text-xs">
                                            <span className={`px-2 py-0.5 rounded-full ${c.is_inside ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                                              {c.is_inside ? "INSIDE" : "OUTSIDE"}
                                            </span>
                                            {c.battery_level != null && (
                                              <span className={c.battery_level < 20 ? "text-red-500" : "text-gray-500"}>
                                                🔋 {c.battery_level}%
                                              </span>
                                            )}
                                            {c.gps_enabled != null && (
                                              <span className={c.gps_enabled ? "text-green-600" : "text-red-500"}>
                                                {c.gps_enabled ? "📍 GPS" : "📍 OFF"}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* SI — accordion hierarchy: SI → Constables */}
            {groupFilter === "SI" && (() => {
              return (
                <div className="space-y-3">
                  {groups.map((g) => {
                    const isSIOpen = expandedSI === g.si_group_id;
                    const detail = groupDetails[g.si_group_id];
                    const constables = detail?.constables || [];
                    // Trigger load if not yet loaded
                    if (!detail && g.si_group_id) {
                      fetchGroupDetail(g.si_group_id);
                    }
                    return (
                      <div key={g.si_group_id} className="bg-white rounded-xl shadow border-l-4 border-purple-500">
                        {/* SI Card Header — click to expand/collapse */}
                        <div
                          className="flex items-center justify-between px-4 py-3 cursor-pointer hover:bg-purple-50 transition-colors rounded-xl"
                          onClick={() => setExpandedSI(isSIOpen ? null : g.si_group_id)}
                        >
                          <div className="flex items-center gap-2">
                            <span className="w-4 h-4 rounded-full bg-purple-500 flex-shrink-0" />
                            <div>
                              <p className="font-semibold text-sm text-gray-800">{g.si_name}</p>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold bg-purple-100 text-purple-700 px-1.5 py-0.5 rounded-full">SI</span>
                                <span className="text-xs font-mono bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">{g.si_group_id}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="text-right text-xs text-gray-500">
                              <span className="font-bold text-purple-700">{g.constable_count || constables.length}</span> Constables
                            </div>
                            <span className="text-gray-400">{isSIOpen ? "▲" : "▼"}</span>
                          </div>
                        </div>

                        {/* Constables — shown when SI is expanded */}
                        {isSIOpen && (
                          <div className="border-t border-gray-100 px-4 pb-3 pt-2 space-y-1">
                            {constables.length === 0 && (
                              <p className="text-xs text-gray-400 text-center py-2">
                                {detail ? "No constables in this group" : "Loading…"}
                              </p>
                            )}
                            {constables.map((c: any) => (
                              <div
                                key={c.personnel_id}
                                className="bg-white rounded-xl shadow p-4 hover:shadow-lg transition-shadow cursor-pointer border-l-4 border-orange-400"
                                onClick={() => fetchPersonDetail(c.personnel_id)}
                              >
                                <div className="flex items-center justify-between mb-2">
                                  <div>
                                    <p className="font-semibold text-sm text-gray-800">{c.name}</p>
                                    <p className="text-xs text-gray-400 font-mono">#{c.badge_id}</p>
                                  </div>
                                  <span className="text-xs font-semibold bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full">Constable</span>
                                </div>
                                <div className="flex items-center gap-3 text-xs">
                                  <span className={`px-2 py-0.5 rounded-full ${c.is_inside ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                                    {c.is_inside ? "INSIDE" : "OUTSIDE"}
                                  </span>
                                  {c.battery_level != null && (
                                    <span className={c.battery_level < 20 ? "text-red-500" : "text-gray-500"}>
                                      🔋 {c.battery_level}%
                                    </span>
                                  )}
                                  {c.gps_enabled != null && (
                                    <span className={c.gps_enabled ? "text-green-600" : "text-red-500"}>
                                      {c.gps_enabled ? "📍 GPS" : "📍 OFF"}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })()}

            {/* CONSTABLE — flat list of all constables */}
            {groupFilter === "CONSTABLE" && (() => {
              const allConstables: { constable: any; siGroupId: string; siName: string }[] = [];
              for (const g of groups) {
                const detail = groupDetails[g.si_group_id];
                if (detail?.constables) {
                  for (const c of detail.constables) {
                    allConstables.push({ constable: c, siGroupId: g.si_group_id, siName: g.si_name });
                  }
                }
              }
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {allConstables.map((item) => (
                    <div
                      key={item.constable.personnel_id}
                      className="bg-white rounded-xl shadow p-4 hover:shadow-lg transition-shadow cursor-pointer border-l-4 border-orange-400"
                      onClick={() => fetchPersonDetail(item.constable.personnel_id)}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div>
                          <p className="font-semibold text-sm text-gray-800">{item.constable.name}</p>
                          <p className="text-xs text-gray-400 font-mono">#{item.constable.badge_id}</p>
                        </div>
                        <span className="text-xs font-semibold bg-orange-100 text-orange-700 px-2 py-0.5 rounded-full">Constable</span>
                      </div>
                      <div className="flex items-center gap-2 text-xs mb-2">
                        <span className="font-mono bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">{item.siGroupId}</span>
                        <span className="text-gray-500">{item.siName}</span>
                      </div>
                      <div className="flex items-center gap-3 text-xs">
                        <span className={`px-2 py-0.5 rounded-full ${item.constable.is_inside ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                          {item.constable.is_inside ? "INSIDE" : "OUTSIDE"}
                        </span>
                        {item.constable.battery_level != null && (
                          <span className={`${item.constable.battery_level < 20 ? "text-red-500" : "text-gray-500"}`}>
                            🔋 {item.constable.battery_level}%
                          </span>
                        )}
                        {item.constable.gps_enabled != null && (
                          <span className={item.constable.gps_enabled ? "text-green-600" : "text-red-500"}>
                            {item.constable.gps_enabled ? "📍 GPS" : "📍 OFF"}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  {allConstables.length === 0 && (
                    <p className="text-sm text-gray-400 text-center py-8 col-span-full">No constable data loaded yet</p>
                  )}
                </div>
              );
            })()}

            {groups.length === 0 && (
              <p className="text-sm text-gray-400 text-center py-8">
                {t("admin.noGroupsFound")}
              </p>
            )}

          </div>
        )}

        {tab === "map" && (
          <LiveMap
            officers={mapData}
            officerTrails={officerTrails}
            foodPins={foodPins}
            isOffline={!isOnline}
            height="calc(100vh - 220px)"
            highlightedOfficerId={highlightedOfficer}
            activeRoles={mapRoles}
            onRoleToggle={toggleMapRole}
            availableRoles={["CONSTABLE", "SI", "CI", "DSP"]}
          />
        )}

        {tab === "import" && <ImportDuties />}

        {tab === "performance" && (
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="flex items-center gap-3 flex-wrap">
              <label className="text-sm font-medium">{t("admin.sortBy")}</label>
              <select
                value={perfSort}
                onChange={(e) => setPerfSort(e.target.value)}
                className="border rounded px-2 py-1 text-sm"
              >
                <option value="auto_rating">{t("admin.rating", "Rating")}</option>
                <option value="compliance_score">{t("admin.complianceScore")}</option>
                <option value="violations">{t("admin.violations")}</option>
                <option value="rating">Supervisor Rating</option>
              </select>
              <span className="text-xs text-gray-400">{performance.length} officers</span>
            </div>
            {performance.length === 0 && (
              <p className="text-center py-10 text-gray-400 text-sm">{t("admin.noPerformanceData")}</p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {performance.map((p, i) => {
                const ar = p.auto_rating ?? 0;
                const ratingColor = ar >= 4 ? "text-green-600" : ar >= 2.5 ? "text-amber-600" : "text-red-600";
                const roleBadge =
                  p.role === "SI"  ? "bg-purple-100 text-purple-700" :
                  p.role === "CI"  ? "bg-teal-100 text-teal-700" :
                  p.role === "DSP" ? "bg-blue-100 text-blue-700" :
                                     "bg-gray-100 text-gray-700";
                return (
                  <div key={i} className="bg-white rounded-xl shadow p-4 space-y-3 border border-gray-100">
                    <div className="flex items-start justify-between">
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-[#003087] truncate">{p.name || "—"}</p>
                        <p className="text-xs text-gray-400 font-mono">{p.badge_id || "—"}</p>
                      </div>
                      <div className="flex flex-col items-end gap-0.5 flex-shrink-0 ml-2">
                        <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${roleBadge}`}>{p.role}</span>
                        {p.si_group_id && (
                          <span className="text-xs font-mono text-blue-500">{p.si_group_id}</span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className={`text-2xl font-bold ${ratingColor}`}>★ {ar.toFixed(1)}</span>
                      <span className="text-xs text-gray-400">auto-rating</span>
                      {p.supervisor_rating && (
                        <span className="ml-auto text-xs bg-yellow-50 text-yellow-700 border border-yellow-200 px-2 py-0.5 rounded-full">
                          Supervisor: ★ {p.supervisor_rating}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 text-xs">
                      <div className="bg-gray-50 rounded-lg p-2 text-center">
                        <p className="text-gray-400">Compliance</p>
                        <p className="font-bold text-green-700">
                          {p.avg_compliance_score != null ? `${p.avg_compliance_score}%` : "—"}
                        </p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-2 text-center">
                        <p className="text-gray-400">Violations</p>
                        <p className={`font-bold ${p.total_violations > 0 ? "text-red-600" : "text-gray-600"}`}>
                          {p.total_violations}
                        </p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-2 text-center">
                        <p className="text-gray-400">Alerts</p>
                        <p className={`font-bold ${p.bad_alert_count > 0 ? "text-orange-600" : "text-gray-600"}`}>
                          {p.bad_alert_count}
                        </p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-2 text-center">
                        <p className="text-gray-400">Late</p>
                        <p className={`font-bold ${p.late_checkin_count > 0 ? "text-orange-600" : "text-gray-600"}`}>
                          {p.late_checkin_count}x
                        </p>
                      </div>
                      <div className="bg-gray-50 rounded-lg p-2 text-center col-span-2">
                        <p className="text-gray-400">Duties Done</p>
                        <p className="font-bold text-gray-700">{p.duty_count}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "food" && (
          <div className="max-w-5xl mx-auto space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <h2 className="font-semibold">{t("admin.foodRequests")}</h2>
              <button
                onClick={fetchFoodRequests}
                className="text-sm text-[#003087] underline"
              >
                {t("admin.refresh")}
              </button>
            </div>
            <div className="bg-white rounded-xl shadow overflow-x-auto">
              {foodRequests.length === 0 ? (
                <p className="text-center py-6 text-gray-400 text-sm">{t("admin.noFoodRequests")}</p>
              ) : (
                <table className="w-full text-sm">
                  <thead className="bg-[#003087] text-white">
                    <tr>
                      <th className="text-left px-4 py-3 whitespace-nowrap">{t("admin.officerLocation")}</th>
                      <th className="text-left px-4 py-3 whitespace-nowrap">{t("admin.type")}</th>
                      <th className="text-left px-4 py-3 whitespace-nowrap">{t("admin.people")}</th>
                      <th className="text-left px-4 py-3 whitespace-nowrap">{t("admin.status")}</th>
                      <th className="text-left px-4 py-3 whitespace-nowrap">{t("admin.time")}</th>
                      <th className="text-left px-4 py-3 whitespace-nowrap">{t("admin.actions")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {foodRequests.map((r) => (
                      <tr key={r.id} className="border-b hover:bg-gray-50">
                        <td className="px-4 py-2">
                          <p className="font-medium">{r.officer_name || r.officer_id?.slice(0,8)}</p>
                          <p className="text-xs text-gray-500">{r.location_name}</p>
                        </td>
                        <td className="px-4 py-2 capitalize">{r.food_type}</td>
                        <td className="px-4 py-2">{r.num_people}</td>
                        <td className="px-4 py-2">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${FOOD_STATUS_COLORS[r.status] || ""}`}>
                            {r.status}
                          </span>
                        </td>
                        <td className="px-4 py-2 text-xs text-gray-500">
                          {new Date(r.created_at).toLocaleTimeString()}
                        </td>
                        <td className="px-4 py-2">
                          {r.status === "PENDING" && (
                            <button
                              onClick={() => updateFoodStatus(r.id, "PREPARING")}
                              className="text-xs bg-blue-600 text-white px-2 py-1 rounded mr-1"
                            >
                              {t("admin.prepare")}
                            </button>
                          )}
                          {r.status === "PREPARING" && (
                            <button
                              onClick={() => updateFoodStatus(r.id, "DELIVERED")}
                              className="text-xs bg-green-600 text-white px-2 py-1 rounded"
                            >
                              {t("admin.deliveredBtn")}
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}

        {tab === "alerts" && (
          <div className="max-w-2xl mx-auto space-y-4">
            {/* SOS Emergency alerts — most urgent */}
            {sosAlerts.length > 0 && (
              <div className="space-y-2">
                <h2 className="font-bold text-red-700 text-sm flex items-center gap-2">
                  🆘 Active Emergency SOS ({sosAlerts.length})
                </h2>
                {sosAlerts.map((a: any) => (
                  <div key={a.alert_id} className="bg-red-50 border-2 border-red-400 rounded-xl p-4 space-y-2 shadow">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-red-800 text-sm">{a.name}
                          <span className="ml-2 font-mono text-xs bg-red-200 text-red-800 px-1.5 rounded">{a.badge_id}</span>
                        </p>
                        <p className="text-sm text-red-700 mt-0.5">{a.message}</p>
                        {a.phone && (
                          <a href={`tel:${a.phone}`} className="text-sm font-bold text-blue-700 mt-1 block">
                            📞 {a.phone}
                          </a>
                        )}
                        <p className="text-xs text-gray-400 mt-1">{new Date(a.created_at).toLocaleString()}</p>
                      </div>
                      <button
                        onClick={() => resolveAlert(a.alert_id)}
                        className="flex-shrink-0 px-3 py-1.5 bg-green-600 text-white text-xs font-bold rounded-lg hover:bg-green-700"
                      >
                        ✅ Resolve
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {/* All recent alerts */}
            <AlertFeed alerts={overview?.recent_alerts || []} />
          </div>
        )}

        {tab === "broadcast" && (() => {
          const PREDEFINED = [
            { label: "VIP Alert",      icon: "🚨", type: "VIP_HIGH_ALERT", message: "VIP movement in area — all units maintain assigned positions.",             color: "bg-red-600" },
            { label: "High Alert",     icon: "⚠️", type: "HIGH_ALERT",     message: "High alert issued — all units on standby.",                                color: "bg-orange-500" },
            { label: "Assemble Now",   icon: "📢", type: "HIGH_ALERT",     message: "Immediate assembly required at command point.",                            color: "bg-amber-500" },
            { label: "Duty Start",     icon: "🏁", type: "DUTY_ASSIGNED",  message: "Bandobust duty has commenced — all officers report to assigned positions.", color: "bg-blue-600" },
            { label: "Duty End",       icon: "✅", type: "DUTY_ASSIGNED",  message: "Bandobust duty concluded. Thank you for your service.",                    color: "bg-green-600" },
            { label: "Weather Alert",  icon: "🌧", type: "HIGH_ALERT",     message: "Weather advisory in effect — take necessary precautions.",                 color: "bg-sky-600" },
            { label: "Medical",        icon: "🚑", type: "SOS",            message: "Medical emergency reported — contact nearest facility immediately.",        color: "bg-rose-700" },
            { label: "Stay Position",  icon: "📍", type: "HIGH_ALERT",     message: "All units: maintain current positions until further notice.",               color: "bg-gray-600" },
          ];
          const ALERT_TYPE_OPTIONS = [
            { value: "VIP_HIGH_ALERT", label: "VIP High Alert" },
            { value: "HIGH_ALERT",     label: "High Alert" },
            { value: "DUTY_ASSIGNED",  label: "Duty Update" },
            { value: "SOS",            label: "Emergency / SOS" },
            { value: "NO_MOVEMENT",    label: "Check Movement" },
            { value: "BATTERY_LOW",    label: "Battery Warning" },
          ];
          const sendBroadcast = async (alertType: string, message: string) => {
            if (!message.trim()) return;
            if (bcastTarget !== "ALL" && !bcastTargetId) return;
            setBcastLoading(true);
            try {
              const res = await fetch(`${BASE_URL}/api/admin/broadcast`, {
                method: "POST",
                headers: { ...headers, "Content-Type": "application/json" },
                body: JSON.stringify({
                  alert_type: alertType,
                  message: message.trim(),
                  target_type: bcastTarget,
                  target_id: bcastTarget !== "ALL" ? bcastTargetId : null,
                }),
              });
              if (res.ok) {
                setBcastMessage("");
                setBcastSent(true);
                setTimeout(() => setBcastSent(false), 3000);
                fetchBroadcastHistory();
              }
            } finally { setBcastLoading(false); }
          };
          const dsps = officers.filter((o: any) => o.role === "DSP");

          return (
            <div className="max-w-3xl mx-auto space-y-5">

              {/* Target selector */}
              <div className="bg-white rounded-xl shadow p-4 space-y-3">
                <h2 className="font-semibold text-[#003087] text-sm">Target</h2>
                <div className="flex flex-wrap gap-2">
                  {[
                    { key: "ALL",      label: "All Officers on Duty" },
                    { key: "GROUP",    label: "SI Group" },
                    { key: "DSP_TEAM", label: "DSP Team" },
                  ].map(({ key, label }) => (
                    <button
                      key={key}
                      onClick={() => { setBcastTarget(key); setBcastTargetId(""); }}
                      className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                        bcastTarget === key
                          ? "bg-[#003087] text-white border-[#003087]"
                          : "bg-white text-gray-600 border-gray-300 hover:border-[#003087]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {bcastTarget === "GROUP" && (
                  <select
                    value={bcastTargetId}
                    onChange={(e) => setBcastTargetId(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="">— Select SI Group —</option>
                    {groups.map((g: any) => (
                      <option key={g.si_group_id} value={g.si_group_id}>
                        {g.si_group_id} — {g.si_name} ({g.constable_count} constables)
                      </option>
                    ))}
                  </select>
                )}
                {bcastTarget === "DSP_TEAM" && (
                  <select
                    value={bcastTargetId}
                    onChange={(e) => setBcastTargetId(e.target.value)}
                    className="w-full border rounded-lg px-3 py-2 text-sm"
                  >
                    <option value="">— Select DSP —</option>
                    {dsps.map((o: any) => (
                      <option key={o.personnel_id} value={o.personnel_id}>
                        {o.name} ({o.badge_id})
                      </option>
                    ))}
                  </select>
                )}
                {bcastTarget !== "ALL" && !bcastTargetId && (
                  <p className="text-xs text-amber-600">Select a {bcastTarget === "GROUP" ? "group" : "DSP"} to target</p>
                )}
              </div>

              {/* Quick predefined alerts */}
              <div className="bg-white rounded-xl shadow p-4 space-y-3">
                <h2 className="font-semibold text-[#003087] text-sm">⚡ Quick Alerts</h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PREDEFINED.map((preset) => (
                    <button
                      key={preset.label}
                      onClick={() => sendBroadcast(preset.type, preset.message)}
                      disabled={bcastLoading || (bcastTarget !== "ALL" && !bcastTargetId)}
                      className={`${preset.color} text-white rounded-xl p-3 text-left transition-opacity disabled:opacity-40 hover:opacity-90`}
                    >
                      <div className="text-xl mb-1">{preset.icon}</div>
                      <div className="text-xs font-semibold">{preset.label}</div>
                      <div className="text-xs opacity-75 mt-0.5 line-clamp-2 leading-tight">{preset.message}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom message */}
              <div className="bg-white rounded-xl shadow p-4 space-y-3">
                <h2 className="font-semibold text-[#003087] text-sm">✏️ Custom Message</h2>
                <select
                  value={bcastType}
                  onChange={(e) => setBcastType(e.target.value)}
                  className="w-full border rounded-lg px-3 py-2 text-sm"
                >
                  {ALERT_TYPE_OPTIONS.map((a) => (
                    <option key={a.value} value={a.value}>{a.label}</option>
                  ))}
                </select>
                <textarea
                  value={bcastMessage}
                  onChange={(e) => setBcastMessage(e.target.value)}
                  placeholder="Type your broadcast message here…"
                  rows={3}
                  className="w-full border rounded-lg px-3 py-2 text-sm resize-none focus:outline-none focus:ring-2 focus:ring-[#003087]"
                />
                <button
                  onClick={() => sendBroadcast(bcastType, bcastMessage)}
                  disabled={bcastLoading || !bcastMessage.trim() || (bcastTarget !== "ALL" && !bcastTargetId)}
                  className="w-full py-3 bg-[#003087] text-white rounded-xl font-semibold text-sm disabled:opacity-50 hover:bg-[#002070] transition-colors"
                >
                  {bcastLoading ? "Sending…" : "Send Broadcast"}
                </button>
                {bcastSent && (
                  <p className="text-green-600 text-sm text-center font-medium">✅ Broadcast sent successfully!</p>
                )}
              </div>

              {/* History */}
              <div className="bg-white rounded-xl shadow p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-semibold text-[#003087] text-sm">🕒 Recent Broadcasts</h2>
                  <button onClick={fetchBroadcastHistory} className="text-xs text-[#003087] underline">Refresh</button>
                </div>
                {broadcastHistory.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">No broadcasts sent yet</p>
                ) : (
                  <div className="space-y-2">
                    {broadcastHistory.map((b: any) => {
                      const typeColor =
                        b.alert_type === "VIP_HIGH_ALERT" ? "bg-red-100 text-red-700" :
                        b.alert_type === "HIGH_ALERT"     ? "bg-orange-100 text-orange-700" :
                        b.alert_type === "SOS"            ? "bg-rose-100 text-rose-700" :
                        b.alert_type === "DUTY_ASSIGNED"  ? "bg-blue-100 text-blue-700" :
                                                            "bg-gray-100 text-gray-600";
                      const targetLabel =
                        b.target_type === "ALL"      ? "All Officers" :
                        b.target_type === "GROUP"    ? `Group: ${b.target_id}` :
                        b.target_type === "DSP_TEAM" ? `DSP Team: ${b.target_id?.slice(0, 8)}…` :
                        b.target_type;
                      return (
                        <div key={b.msg_id} className="border rounded-lg p-3 space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`text-xs font-bold px-2 py-0.5 rounded ${typeColor}`}>
                              {b.alert_type.replace(/_/g, " ")}
                            </span>
                            <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
                              {targetLabel}
                            </span>
                            <span className="text-xs text-gray-400 ml-auto">
                              {new Date(b.created_at).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-sm text-gray-800">{b.message}</p>
                          <p className="text-xs text-gray-400">by {b.sender_name || "Admin"}</p>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* ── Database Reset ─────────────────────────────────────── */}
              <div className="bg-white rounded-xl shadow p-4 border-2 border-red-200">
                <h2 className="font-semibold text-red-700 text-sm mb-1">⚠️ Reset Database</h2>
                <p className="text-xs text-gray-500 mb-3">
                  Deletes <strong>all officers, duties, locations, alerts, violations</strong> and everything else.
                  Only your Admin login is kept. Use before loading a fresh Excel import.
                </p>
                {resetDone ? (
                  <p className="text-green-600 text-sm font-medium text-center py-2">✅ Database cleared. Ready for fresh import.</p>
                ) : (
                  <button
                    onClick={async () => {
                      if (!window.confirm("DELETE ALL DATA? This cannot be undone.\n\nOnly your admin credentials will remain.")) return;
                      if (!window.confirm("FINAL WARNING: This wipes every officer, duty, location, alert and broadcast from the database.\n\nPress OK to confirm.")) return;
                      setResetLoading(true);
                      try {
                        const r = await fetch(`${BASE_URL}/api/admin/reset-data`, { method: "POST", headers });
                        if (r.ok) {
                          setResetDone(true);
                          setOverview(null); setGroups([]); setMapData([]); setPerformance([]);
                          setBroadcastHistory([]);
                        } else {
                          const err = await r.json().catch(() => ({}));
                          window.alert(`Reset failed: ${err.detail || r.status}`);
                        }
                      } catch (e: any) {
                        window.alert(`Network error: ${e.message}`);
                      } finally { setResetLoading(false); }
                    }}
                    disabled={resetLoading}
                    className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm font-bold disabled:opacity-50"
                  >
                    {resetLoading ? "Deleting…" : "🗑️ Clear All Data (Keep Admin Only)"}
                  </button>
                )}
              </div>
            </div>
          );
        })()}
      </div>

      {/* Person detail slide-out panel */}
      {selectedPersonId && (
        <div className="fixed inset-0 z-50 flex" onClick={() => { setSelectedPersonId(null); setPersonDetail(null); }}>
          <div className="flex-1" />
          <div
            className="w-full max-w-sm bg-white shadow-2xl h-full overflow-y-auto border-l"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Panel header */}
            <div className="bg-[#003087] text-white px-4 py-3 flex items-center justify-between sticky top-0 z-10">
              <p className="font-bold text-sm">Officer Details</p>
              <button onClick={() => { setSelectedPersonId(null); setPersonDetail(null); }} className="text-white/70 hover:text-white text-xl leading-none">×</button>
            </div>

            {personDetailLoading ? (
              <div className="flex items-center justify-center h-40">
                <div className="w-6 h-6 border-2 border-[#003087]/30 border-t-[#003087] rounded-full animate-spin" />
              </div>
            ) : personDetail ? (
              <div className="p-4 space-y-4">
                {/* Identity */}
                <div className="bg-gray-50 rounded-xl p-4 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="font-bold text-base text-[#003087]">{personDetail.name}</p>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-bold ${
                      personDetail.role === "SI"  ? "bg-purple-100 text-purple-700" :
                      personDetail.role === "CI"  ? "bg-teal-100 text-teal-700" :
                      personDetail.role === "DSP" ? "bg-blue-100 text-blue-700" :
                      "bg-gray-100 text-gray-700"
                    }`}>{personDetail.role}</span>
                  </div>
                  <p className="text-xs text-gray-500 font-mono">#{personDetail.badge_id}</p>
                  {personDetail.si_group_id && <p className="text-xs text-blue-600 font-mono">[{personDetail.si_group_id}]</p>}
                  {personDetail.phone && (
                    <a href={`tel:${personDetail.phone}`} className="text-sm font-bold text-blue-700 block mt-1">📞 {personDetail.phone}</a>
                  )}
                </div>

                {/* Device status */}
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Live Device Status</p>
                  <div className="grid grid-cols-3 gap-2 text-xs text-center">
                    <div className={`rounded-lg p-2 ${personDetail.gps_enabled === true ? "bg-green-50" : "bg-gray-100"}`}>
                      <p className="text-gray-400 mb-0.5">GPS</p>
                      <p className={`font-bold ${personDetail.gps_enabled === true ? "text-green-700" : "text-gray-400"}`}>
                        {personDetail.gps_enabled === true ? "ON" : personDetail.gps_enabled === false ? "OFF" : "—"}
                      </p>
                    </div>
                    <div className={`rounded-lg p-2 ${personDetail.battery_level === null ? "bg-gray-100" : personDetail.battery_level < 20 ? "bg-red-50" : "bg-green-50"}`}>
                      <p className="text-gray-400 mb-0.5">Battery</p>
                      <p className={`font-bold ${personDetail.battery_level === null ? "text-gray-400" : personDetail.battery_level < 20 ? "text-red-700" : "text-green-700"}`}>
                        {personDetail.battery_level === null ? "—" : `${personDetail.battery_level}%`}
                      </p>
                    </div>
                    <div className={`rounded-lg p-2 ${personDetail.network_connected === null ? "bg-gray-100" : personDetail.network_connected ? "bg-green-50" : "bg-red-50"}`}>
                      <p className="text-gray-400 mb-0.5">Network</p>
                      <p className={`font-bold ${personDetail.network_connected === null ? "text-gray-400" : personDetail.network_connected ? "text-green-700" : "text-red-700"}`}>
                        {personDetail.network_connected === null ? "—" : personDetail.network_connected ? "On" : "Off"}
                      </p>
                    </div>
                  </div>
                  {personDetail.last_status_at && (
                    <p className="text-[10px] text-gray-400 text-center mt-2">
                      Updated: {new Date(personDetail.last_status_at).toLocaleString()}
                    </p>
                  )}
                </div>

                {/* Duty */}
                {personDetail.duty ? (
                  <div className="bg-blue-50 rounded-xl p-4">
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">Current Duty</p>
                    <p className="font-semibold text-sm text-[#003087]">{personDetail.duty.location_name}</p>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium mt-1 inline-block ${
                      personDetail.duty.status === "ACTIVE" ? "bg-green-100 text-green-700" :
                      personDetail.duty.status === "ASSIGNED" ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"
                    }`}>{personDetail.duty.status}</span>
                    {personDetail.duty.duty_start && (
                      <p className="text-xs text-gray-500 mt-1">
                        {new Date(personDetail.duty.duty_start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} — {personDetail.duty.duty_end ? new Date(personDetail.duty.duty_end).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                      </p>
                    )}
                  </div>
                ) : (
                  <div className="bg-gray-50 rounded-xl p-4 text-center text-xs text-gray-400">No active duty assigned</div>
                )}

                {/* Check-in / Check-out */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-green-50 rounded-xl p-3 text-center">
                    <p className="text-xs text-gray-500 mb-1">Last Check-In</p>
                    <p className="text-sm font-bold text-green-700">
                      {personDetail.last_checkin ? new Date(personDetail.last_checkin).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                    </p>
                  </div>
                  <div className="bg-red-50 rounded-xl p-3 text-center">
                    <p className="text-xs text-gray-500 mb-1">Last Check-Out</p>
                    <p className="text-sm font-bold text-red-700">
                      {personDetail.last_checkout ? new Date(personDetail.last_checkout).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                    </p>
                  </div>
                </div>

                {/* Last position */}
                {personDetail.last_location && (
                  <div className="bg-gray-50 rounded-xl p-3">
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-1">Last Known Position</p>
                    <p className={`text-sm font-bold ${personDetail.last_location.is_inside ? "text-green-700" : "text-red-700"}`}>
                      {personDetail.last_location.is_inside ? "✅ Inside Zone" : "🔴 Outside Zone"}
                    </p>
                    <p className="text-[10px] text-gray-400 font-mono mt-0.5">
                      {personDetail.last_location.latitude?.toFixed(5)}, {personDetail.last_location.longitude?.toFixed(5)}
                    </p>
                    {personDetail.last_location.timestamp && (
                      <p className="text-[10px] text-gray-400 mt-0.5">
                        {new Date(personDetail.last_location.timestamp).toLocaleString()}
                      </p>
                    )}
                  </div>
                )}

                {/* Performance */}
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-3">Performance</p>
                  <div className="flex items-center gap-2 mb-3">
                    <span className={`text-2xl font-black ${
                      personDetail.performance.auto_rating >= 4 ? "text-green-600" :
                      personDetail.performance.auto_rating >= 2.5 ? "text-amber-600" : "text-red-600"
                    }`}>★ {personDetail.performance.auto_rating.toFixed(1)}</span>
                    <span className="text-xs text-gray-400">auto-rating</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {[
                      { label: "Duties Done", value: personDetail.performance.total_duties },
                      { label: "Violations", value: personDetail.performance.total_violations, red: personDetail.performance.total_violations > 0 },
                      { label: "Bad Alerts", value: personDetail.performance.bad_alerts, red: personDetail.performance.bad_alerts > 0 },
                      { label: "Late Check-ins", value: personDetail.performance.late_checkins, red: personDetail.performance.late_checkins > 0 },
                      { label: "Compliance", value: personDetail.performance.avg_compliance_score != null ? `${personDetail.performance.avg_compliance_score}%` : "—" },
                      { label: "Sup. Rating", value: personDetail.performance.supervisor_rating ? `★ ${personDetail.performance.supervisor_rating}` : "—" },
                    ].map((s) => (
                      <div key={s.label} className="bg-white rounded-lg p-2 text-center">
                        <p className="text-gray-400">{s.label}</p>
                        <p className={`font-bold ${(s as any).red ? "text-red-600" : "text-gray-700"}`}>{s.value}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Recent Violations */}
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">
                    Violations ({personDetail.recent_violations?.length || 0})
                  </p>
                  {personDetail.recent_violations?.length > 0 ? (
                    <div className="space-y-1.5">
                      {personDetail.recent_violations.map((v: any) => (
                        <div key={v.violation_id} className="flex items-center justify-between bg-red-50 border border-red-100 rounded-lg px-3 py-2">
                          <div>
                            <p className="text-xs font-semibold text-red-700">
                              {v.violation_type?.replace(/_/g, " ") || "VIOLATION"}
                            </p>
                            <p className="text-[10px] text-gray-400 mt-0.5">
                              {v.created_at ? new Date(v.created_at).toLocaleString() : "—"}
                            </p>
                          </div>
                          {v.violation_count > 1 && (
                            <span className="text-xs font-bold bg-red-100 text-red-700 px-2 py-0.5 rounded-full">
                              ×{v.violation_count}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-400 text-center py-2">No violations recorded</p>
                  )}
                </div>

                {/* Recent Alerts */}
                <div className="bg-gray-50 rounded-xl p-4">
                  <p className="text-xs font-bold text-gray-500 uppercase tracking-wide mb-2">
                    Recent Alerts ({personDetail.recent_alerts?.length || 0})
                  </p>
                  {personDetail.recent_alerts?.length > 0 ? (
                    <div className="space-y-1.5">
                      {personDetail.recent_alerts.map((a: any) => {
                        const isBad = ["ZONE_EXIT","GEOFENCE_BREACH","NO_MOVEMENT","GPS_OFF","LATE_CHECKIN","BATTERY_LOW"].includes(a.alert_type);
                        return (
                          <div key={a.alert_id} className={`rounded-lg px-3 py-2 border ${isBad ? "bg-red-50 border-red-100" : "bg-blue-50 border-blue-100"}`}>
                            <div className="flex items-center justify-between gap-2">
                              <p className={`text-xs font-semibold ${isBad ? "text-red-700" : "text-blue-700"}`}>
                                {a.alert_type.replace(/_/g, " ")}
                              </p>
                              <span className={`text-[10px] px-1.5 rounded font-medium ${
                                a.alert_status === "ACTIVE" ? "bg-red-100 text-red-600" :
                                a.alert_status === "ACKNOWLEDGED" ? "bg-green-100 text-green-600" :
                                "bg-gray-100 text-gray-500"
                              }`}>{a.alert_status}</span>
                            </div>
                            <p className="text-[11px] text-gray-600 mt-0.5 leading-tight">{a.message}</p>
                            <p className="text-[10px] text-gray-400 mt-0.5">
                              {a.created_at ? new Date(a.created_at).toLocaleString() : "—"}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-xs text-gray-400 text-center py-2">No alerts recorded</p>
                  )}
                </div>

              </div>
            ) : (
              <div className="p-4 text-center text-gray-400 text-sm">No data available</div>
            )}
          </div>
        </div>
      )}

      {/* Constable detail modal */}
      {selectedConstable && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setSelectedConstable(null)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-[#003087]">{selectedConstable.name}</h3>
              <button onClick={() => setSelectedConstable(null)} className="text-gray-400 hover:text-gray-600 text-2xl leading-none">×</button>
            </div>
            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-xs text-gray-400 mb-1">Badge</p>
                <p className="font-mono font-bold">{selectedConstable.badge_id || "—"}</p>
              </div>
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-xs text-gray-400 mb-1">Group</p>
                <p className="font-mono font-bold text-purple-700">{selectedConstable.si_group_id || "—"}</p>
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
            {(selectedConstable.last_seen || selectedConstable.last_status_at) && (
              <p className="text-xs text-gray-400 text-center">
                Last GPS: {new Date(selectedConstable.last_seen || selectedConstable.last_status_at).toLocaleString()}
              </p>
            )}
            <button
              onClick={() => { setSelectedConstable(null); setHighlightedOfficer(selectedConstable.personnel_id); handleTabChange("map"); }}
              className="w-full py-2 bg-[#003087] text-white rounded-xl text-sm font-medium hover:bg-[#002066]"
            >
              📍 Track on Map
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
