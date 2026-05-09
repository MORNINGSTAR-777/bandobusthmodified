/**
 * SectorCard — collapsible DSP → SI Group → Constable hierarchy card.
 * Clicking a constable or SI calls onPersonClick(personnel_id).
 */
import { useState } from "react";
import { ConstableRow } from "./ConstableRow";

interface Constable {
  personnel_id: string;
  name: string;
  badge_id: string;
  phone?: string;
  si_group_id: string | null;
  gps_enabled: boolean | null;
  network_connected: boolean | null;
  battery_level: number | null;
  is_inside: boolean | null;
  last_status_at: string | null;
}

interface GroupAlert {
  alert_id: string;
  alert_type: string;
  status: string;
  message?: string;
  created_at?: string;
  name?: string;
  badge_id?: string;
  role?: string;
  phone?: string;
}

interface SIGroupCardProps {
  siGroupId: string;
  siName: string;
  ciName?: string;
  siPersonnelId?: string;
  constables: Constable[];
  alerts?: GroupAlert[];
  zoneColorHex?: string;
  onPersonClick?: (personnelId: string) => void;
}

function SIGroupCard({ siGroupId, siName, siPersonnelId, constables, alerts = [], zoneColorHex = "#003087", onPersonClick }: SIGroupCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border rounded-lg overflow-hidden mb-2">
      <div className="w-full flex items-center justify-between px-4 py-3 bg-gray-50">
        <button
          className="flex items-center gap-2 flex-1 text-left hover:opacity-80"
          onClick={() => setExpanded((v) => !v)}
        >
          <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: zoneColorHex }} />
          <span className="font-mono text-xs font-bold text-blue-800 bg-blue-100 px-2 py-0.5 rounded">[{siGroupId}]</span>
          <span className="font-medium text-sm">{siName}</span>
          <span className="text-xs text-gray-500">— {constables.length} constables</span>
        </button>
        <div className="flex items-center gap-2">
          {siPersonnelId && onPersonClick && (
            <button
              onClick={() => onPersonClick(siPersonnelId)}
              className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-lg font-semibold hover:bg-purple-200"
            >
              SI Details
            </button>
          )}
          <span className="text-gray-400 text-sm cursor-pointer" onClick={() => setExpanded((v) => !v)}>{expanded ? "▲" : "▼"}</span>
        </div>
      </div>

      {expanded && (
        <div className="px-4 py-2 space-y-2 bg-white">
          {constables.map((c) => (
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
              onClick={onPersonClick ? () => onPersonClick(c.personnel_id) : undefined}
            />
          ))}
          {alerts.length > 0 && (
            <div className="mt-3 space-y-1.5">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">
                Recent Alerts ({alerts.length})
              </p>
              {alerts.slice(0, 10).map((a) => {
                const isBad = ["sos","geofence_breach","no_movement","gps_off","late_checkin","battery_low","zone_exit"].includes(a.alert_type?.toLowerCase());
                const isActive = a.status === "ACTIVE";
                return (
                  <div key={a.alert_id} className={`rounded-lg px-3 py-2 border-l-4 ${
                    a.alert_type?.toLowerCase() === "sos" ? "bg-red-50 border-red-500" :
                    isBad ? "bg-orange-50 border-orange-400" : "bg-blue-50 border-blue-400"
                  }`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        {/* Officer identity */}
                        {(a.name || a.badge_id) && (
                          <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                            {a.name && <span className="text-xs font-bold text-gray-800">{a.name}</span>}
                            {a.badge_id && <span className="text-[10px] font-mono bg-gray-200 text-gray-600 px-1 rounded">#{a.badge_id}</span>}
                            {a.role && (
                              <span className={`text-[10px] px-1 rounded font-medium ${
                                a.role === "SI" ? "bg-purple-100 text-purple-700" : "bg-blue-100 text-blue-700"
                              }`}>{a.role}</span>
                            )}
                          </div>
                        )}
                        {/* Alert type */}
                        <span className={`text-xs font-semibold uppercase ${
                          a.alert_type?.toLowerCase() === "sos" ? "text-red-700" :
                          isBad ? "text-orange-700" : "text-blue-700"
                        }`}>{a.alert_type?.replace(/_/g, " ")}</span>
                        {/* Message */}
                        {a.message && <p className="text-[11px] text-gray-600 mt-0.5 leading-tight truncate">{a.message}</p>}
                        {/* Time */}
                        {a.created_at && (
                          <p className="text-[10px] text-gray-400 mt-0.5">
                            {new Date(a.created_at).toLocaleString([], { month:"short", day:"numeric", hour:"2-digit", minute:"2-digit" })}
                          </p>
                        )}
                      </div>
                      {/* Status badge */}
                      <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium flex-shrink-0 ${
                        isActive ? "bg-red-100 text-red-700" :
                        a.status === "ACKNOWLEDGED" ? "bg-green-100 text-green-700" :
                        "bg-gray-100 text-gray-500"
                      }`}>{a.status}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface DSPSectorCardProps {
  dspName: string;
  dspPersonnelId?: string;
  zoneColorHex: string;
  siGroups: Array<{
    si_group_id: string;
    si_name: string;
    ci_name?: string;
    si_personnel_id?: string;
    constables: Constable[];
    alerts?: GroupAlert[];
    zone_color_hex?: string;
  }>;
  onPersonClick?: (personnelId: string) => void;
}

// Expandable CI card — wraps its SI groups
function CICard({
  ciName,
  siGroups,
  zoneColorHex,
  onPersonClick,
}: {
  ciName: string;
  siGroups: DSPSectorCardProps["siGroups"];
  zoneColorHex: string;
  onPersonClick?: (personnelId: string) => void;
}) {
  const [expanded, setExpanded] = useState(true);

  const totalConstables = siGroups.reduce((sum, g) => sum + g.constables.length, 0);

  return (
    <div className="border border-teal-200 rounded-xl overflow-hidden mb-3">
      {/* CI header */}
      <div
        className="w-full flex items-center justify-between px-4 py-3 bg-teal-50 cursor-pointer select-none"
        onClick={() => setExpanded((v) => !v)}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <span className="w-3 h-3 rounded-full bg-teal-500 flex-shrink-0" />
          <span className="text-xs font-bold text-teal-800 uppercase tracking-wide">CI</span>
          <span className="font-semibold text-sm text-teal-700 truncate">{ciName}</span>
          <span className="text-xs text-teal-500 flex-shrink-0">
            {siGroups.length} SI group{siGroups.length !== 1 ? "s" : ""} · {totalConstables} constable{totalConstables !== 1 ? "s" : ""}
          </span>
        </div>
        <span className="text-teal-500 text-sm ml-2">{expanded ? "▲" : "▼"}</span>
      </div>

      {/* SI groups nested inside CI */}
      {expanded && (
        <div className="px-4 py-3 space-y-2 bg-white">
          {siGroups.map((g) => (
            <SIGroupCard
              key={g.si_group_id}
              siGroupId={g.si_group_id}
              siName={g.si_name}
              siPersonnelId={g.si_personnel_id}
              constables={g.constables}
              alerts={g.alerts}
              zoneColorHex={g.zone_color_hex || zoneColorHex}
              onPersonClick={onPersonClick}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function SectorCard({ dspName, dspPersonnelId, zoneColorHex, siGroups, onPersonClick }: DSPSectorCardProps) {
  const [expanded, setExpanded] = useState(true);

  // Group SI groups by CI name for hierarchical display
  const ciGroupMap = new Map<string, typeof siGroups>();
  for (const g of siGroups) {
    const ciKey = g.ci_name || "__no_ci__";
    if (!ciGroupMap.has(ciKey)) ciGroupMap.set(ciKey, []);
    ciGroupMap.get(ciKey)!.push(g);
  }
  const hasCi = ciGroupMap.size > 1 || !ciGroupMap.has("__no_ci__");

  return (
    <div className="border-2 rounded-xl overflow-hidden mb-4" style={{ borderColor: zoneColorHex }}>
      <div className="w-full flex items-center justify-between px-5 py-4" style={{ backgroundColor: zoneColorHex + "22" }}>
        <button className="flex items-center gap-3 flex-1 text-left" onClick={() => setExpanded((v) => !v)}>
          <span className="w-4 h-4 rounded-full flex-shrink-0" style={{ backgroundColor: zoneColorHex }} />
          <span className="font-bold text-base">{dspName}</span>
          <span className="text-xs text-gray-600">DSP — {siGroups.length} SI groups</span>
        </button>
        <div className="flex items-center gap-2">
          {dspPersonnelId && onPersonClick && (
            <button
              onClick={() => onPersonClick(dspPersonnelId)}
              className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-lg font-semibold hover:bg-blue-200"
            >
              DSP Details
            </button>
          )}
          <span className="text-gray-500 cursor-pointer" onClick={() => setExpanded((v) => !v)}>{expanded ? "▲" : "▼"}</span>
        </div>
      </div>

      {expanded && (
        <div className="px-4 py-3 space-y-2">
          {Array.from(ciGroupMap.entries()).map(([ciKey, ciSiGroups]) => (
            hasCi && ciKey !== "__no_ci__"
              ? (
                // CI is now an expandable accordion card
                <CICard
                  key={ciKey}
                  ciName={ciKey}
                  siGroups={ciSiGroups}
                  zoneColorHex={zoneColorHex}
                  onPersonClick={onPersonClick}
                />
              )
              : (
                // No CI grouping — render SI groups directly
                <div key={ciKey}>
                  {ciSiGroups.map((g) => (
                    <SIGroupCard
                      key={g.si_group_id}
                      siGroupId={g.si_group_id}
                      siName={g.si_name}
                      siPersonnelId={g.si_personnel_id}
                      constables={g.constables}
                      alerts={g.alerts}
                      zoneColorHex={g.zone_color_hex || zoneColorHex}
                      onPersonClick={onPersonClick}
                    />
                  ))}
                </div>
              )
          ))}
        </div>
      )}
    </div>
  );
}
