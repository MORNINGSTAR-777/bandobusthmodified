/**
 * LiveMap — React-Leaflet map with:
 * - Geofence circles (zone_color_hex)
 * - Live officer markers (green=inside, red=outside)
 * - Movement trail polylines (solid=online, dashed=offline)
 * - Heatmap layer (leaflet.heat)
 * - Circle tooltips: "Zone: <name> | Group: <si_group_id> | SI: <si_name>"
 * - Offline overlay when tiles unavailable
 *
 * CONSTABLE has NO access to this component.
 */
import { useEffect, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Circle,
  Marker,
  Popup,
  Polyline,
  Tooltip,
  useMap,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useTranslation } from "react-i18next";

// Fix Leaflet default icon
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// Reusable pin-shaped marker — teardrop SVG with officer image clipped inside.
// Color indicates status: green=inside, red=outside, yellow=highlighted.
function createPersonIcon(opts: {
  imageUrl: string;
  size?: number;
  highlighted?: boolean;
  isInside?: boolean | null;
}): L.DivIcon {

  const size = opts.size ?? 50;
  let pinColor = "#003087";
  let glowColor = "rgba(0,48,135,0.4)";

  // SEARCH / TRACK HIGHLIGHT
  if (opts.highlighted) {
    pinColor = "#facc15";
    glowColor = "rgba(250,204,21,0.9)";
  }
  // INSIDE GEOFENCE
  else if (opts.isInside === true) {
    pinColor = "#22c55e";
    glowColor = "rgba(34,197,94,0.6)";
  }
  // OUTSIDE GEOFENCE
  else if (opts.isInside === false) {
    pinColor = "#ef4444";
    glowColor = "rgba(239,68,68,0.6)";
  }

  // Unique ID for clip path to avoid collisions
  const clipId = `clip-${Math.random().toString(36).slice(2, 9)}`;

  return L.divIcon({
    html: `
    <img
      src="${opts.imageUrl}"
      style="
        width:100px;
        height:100px;
        object-fit:contain;
      "
    />
  `,
    className: "",
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

export interface OfficerLocation {
  personnel_id: string;
  name: string;
  phone?: string;
  role?: string;
  battery_level?: number | null;
  gps_enabled?: boolean | null;
  network_connected?: boolean | null;
  duty_id: string | null;
  si_group_id: string | null;
  location_name: string;
  duty_lat: number;
  duty_lng: number;
  geofence_radius_m: number;
  zone_color_hex: string;
  current_lat: number | null;
  current_lng: number | null;
  is_inside: boolean | null;
  status?: string | null;
  last_seen?: string | null;
  si_name?: string;
  violation_count?: number;
}

// Violation threshold to switch circle to gray
const HIGH_VIOLATION_COUNT = 3;

export interface TrailPoint {
  latitude: number;
  longitude: number;
  is_offline_sync: boolean;
}

export interface FoodPin {
  alert_id: string;
  latitude: number;
  longitude: number;
  officer_name: string;
  food_type: string;
  num_people: number;
  location_name: string;
  created_at?: string | null;
}

interface LiveMapProps {
  officers: OfficerLocation[];
  officerTrails?: Record<string, TrailPoint[]>;
  trailPoints?: TrailPoint[];
  onMapClick?: (lat: number, lng: number) => void;
  isOffline?: boolean;
  height?: string;
  foodPins?: FoodPin[];
  /** Highlight a specific officer (e.g. from search) — renders with a larger marker */
  highlightedOfficerId?: string | null;
  /** Controlled mode: parent manages filter state */
  activeRoles?: Set<string>;
  onRoleToggle?: (role: string) => void;
  /** Which role buttons to show — defaults to roles present in data */
  availableRoles?: string[];
}

function HeatmapLayer({ officers }: { officers: OfficerLocation[] }) {
  const map = useMap();
  const heatRef = useRef<any>(null);

  useEffect(() => {
    const L2 = L as any;
    if (!L2.heatLayer) return;
    const points = officers
      .filter((o) => o.current_lat && o.current_lng)
      .map((o) => [o.current_lat!, o.current_lng!, 0.7]);
    if (heatRef.current) {
      heatRef.current.setLatLngs(points);
    } else {
      heatRef.current = L2.heatLayer(points, {
        radius: 25,
        blur: 15,
        maxZoom: 17,
        gradient: { 0.3: "green", 0.6: "orange", 1.0: "red" },
      }).addTo(map);
    }
    return () => {
      if (heatRef.current) {
        map.removeLayer(heatRef.current);
        heatRef.current = null;
      }
    };
  }, [map, officers]);

  return null;
}

function MapClickHandler({ onClick }: { onClick?: (lat: number, lng: number) => void }) {
  const map = useMap();
  useEffect(() => {
    if (!onClick) return;
    const handler = (e: L.LeafletMouseEvent) => onClick(e.latlng.lat, e.latlng.lng);
    map.on("click", handler);
    return () => { map.off("click", handler); };
  }, [map, onClick]);
  return null;
}

function FitBounds({ officers }: { officers: OfficerLocation[] }) {
  const map = useMap();
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current) return;
    const points: [number, number][] = officers
      .flatMap(o => {
        const pts: [number, number][] = [];
        if (o.current_lat != null && o.current_lng != null) pts.push([o.current_lat, o.current_lng]);
        if (o.duty_lat != null && o.duty_lng != null) pts.push([o.duty_lat, o.duty_lng]);
        return pts;
      });
    if (points.length === 0) return;
    try {
      map.fitBounds(L.latLngBounds(points), { padding: [40, 40], maxZoom: 15 });
      fitted.current = true;
    } catch { /* ignore */ }
  }, [map, officers]);
  return null;
}

const foodIcon = new L.Icon({
  iconUrl: "https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-orange.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
});

const ROLE_FILTERS: { role: string; label: string; color: string }[] = [
  { role: "CONSTABLE", label: "Constable", color: "#003087" },
  { role: "SI", label: "SI", color: "#8E44AD" },
  { role: "CI", label: "CI", color: "#14B8A6" },
  { role: "DSP", label: "DSP", color: "#B45309" },
];

function getRoleBadgeColor(role?: string): string {
  switch (role) {
    case "SI": return "#8E44AD";
    case "CI": return "#14B8A6";
    case "DSP": return "#B45309";
    default: return "#003087";
  }
}

function getMarkerIcon(o: OfficerLocation, isHighlighted = false): L.DivIcon {

  const role = o.role ?? "CONSTABLE";

  // DSP
  if (role === "DSP") {
    return createPersonIcon({
      imageUrl: "/icons/dsp.png",
      size: 70,
      highlighted: isHighlighted,
      isInside: o.is_inside,
    });
  }

  // CI
  if (role === "CI") {
    return createPersonIcon({
      imageUrl: "/icons/ci.png",
      size: 65,
      highlighted: isHighlighted,
      isInside: o.is_inside,
    });
  }

  // SI
  if (role === "SI") {
    return createPersonIcon({
      imageUrl: "/icons/si.png",
      size: 60,
      highlighted: isHighlighted,
      isInside: o.is_inside,
    });
  }

  // CONSTABLE
  return createPersonIcon({
    imageUrl: "/icons/constable.png",
    size: 55,
    highlighted: isHighlighted,
    isInside: o.is_inside,
  });
}

export function LiveMap({
  officers,
  officerTrails = {},
  trailPoints = [],
  onMapClick,
  isOffline = false,
  height = "500px",
  foodPins = [],
  highlightedOfficerId,
  activeRoles: controlledRoles,
  onRoleToggle: controlledToggle,
  availableRoles,
}: LiveMapProps) {
  const { t } = useTranslation();

  // Internal filter state — only used when parent does NOT control filters
  const [internalRoles, setInternalRoles] = useState<Set<string>>(
    () => new Set(ROLE_FILTERS.map((r) => r.role))
  );
  const internalToggle = (role: string) =>
    setInternalRoles((prev) => {
      const next = new Set(prev);
      next.has(role) ? next.delete(role) : next.add(role);
      return next;
    });

  // Use controlled state if provided, else internal
  const activeRoles = controlledRoles ?? internalRoles;
  const toggleRole = controlledToggle ?? internalToggle;

  // Deduplicate by personnel_id — keep last entry per officer, then filter by active roles
  const seenIds = new Set<string>();
  const uniqueOfficers = [...officers].reverse().filter(o => {
    if (seenIds.has(o.personnel_id)) return false;
    seenIds.add(o.personnel_id);
    return true;
  }).reverse().filter(o => activeRoles.has(o.role ?? "CONSTABLE"));

  // Legacy single-officer trail
  const onlinePoints: [number, number][] = trailPoints
    .filter((p) => !p.is_offline_sync)
    .map((p) => [p.latitude, p.longitude]);
  const offlinePoints: [number, number][] = trailPoints
    .filter((p) => p.is_offline_sync)
    .map((p) => [p.latitude, p.longitude]);

  // Which roles to show in filter bar — use availableRoles prop if given, else derive from data
  const presentRoles = availableRoles
    ? new Set(availableRoles)
    : new Set(officers.map((o) => o.role ?? "CONSTABLE"));

  return (
    <div className="relative" style={{ height }}>
      {/* Role filter toggles — only show if more than one role available */}
      {presentRoles.size > 1 && (
        <div style={{
          position: "absolute", top: 10, right: 10, zIndex: 1000,
          background: "white", borderRadius: 8, padding: "6px 10px",
          boxShadow: "0 2px 8px rgba(0,0,0,0.2)", display: "flex", gap: 6, flexWrap: "wrap",
        }}>
          {ROLE_FILTERS.filter((rf) => presentRoles.has(rf.role)).map((rf) => (
            <button
              key={rf.role}
              onClick={() => toggleRole(rf.role)}
              style={{
                padding: "2px 10px", borderRadius: 12, fontSize: 12, fontWeight: 600, cursor: "pointer",
                border: `2px solid ${rf.color}`,
                background: activeRoles.has(rf.role) ? rf.color : "white",
                color: activeRoles.has(rf.role) ? "white" : rf.color,
                transition: "all 0.15s",
              }}
            >
              {rf.label} ({officers.filter(o => (o.role ?? "CONSTABLE") === rf.role).length})
            </button>
          ))}
        </div>
      )}
      <MapContainer
        center={[14.685564, 77.595406]}
        zoom={12}
        style={{ height: "100%", width: "100%", borderRadius: "8px" }}
        zoomControl={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapClickHandler onClick={onMapClick} />
        <FitBounds officers={uniqueOfficers} />
        <HeatmapLayer officers={uniqueOfficers} />

        {/* Geofence circles */}
        {uniqueOfficers.filter(o => o.duty_lat != null && o.duty_lng != null && o.geofence_radius_m > 0).map((o) => {
          const isOutside = o.is_inside === false && o.status === "ACTIVE";
          const isInside = o.is_inside === true && o.status === "ACTIVE";
          const highViolations = (o.violation_count ?? 0) >= HIGH_VIOLATION_COUNT;

          // Color priority: inside → green | high violations outside → gray | outside → red | default → team color
          const circleColor = isInside
            ? "#16a34a"
            : highViolations && isOutside
              ? "#6b7280"
              : isOutside
                ? "#ef4444"
                : o.zone_color_hex;

          const fillOpacity = isInside ? 0.25 : isOutside ? 0.22 : 0.12;
          const borderWeight = isInside ? 3 : isOutside ? 3 : 1.5;
          const borderDash = isInside ? undefined : isOutside ? undefined : "6 4";
          return (
            <Circle
              key={`circle-${o.duty_id || o.personnel_id}`}
              center={[o.duty_lat, o.duty_lng]}
              radius={o.geofence_radius_m}
              pathOptions={{
                color: circleColor,
                fillColor: circleColor,
                fillOpacity,
                weight: borderWeight,
                dashArray: borderDash,
              }}
            >
              {/* Hover tooltip — one-line summary */}
              <Tooltip>
                <span style={{ fontWeight: "bold" }}>{o.location_name}</span>
                {o.si_group_id ? ` · [${o.si_group_id}]` : ""}
                {isInside ? " ✅ INSIDE" : isOutside ? " 🔴 OUTSIDE" : " ○ Awaiting"}
              </Tooltip>

              {/* Click popup — full details */}
              <Popup minWidth={220} maxWidth={280}>
                <div style={{ fontSize: 13, lineHeight: 1.7 }}>
                  {/* Zone header */}
                  <div style={{ background: circleColor, color: "#fff", padding: "4px 8px", borderRadius: 4, marginBottom: 6 }}>
                    <strong style={{ fontSize: 14 }}>📍 {o.location_name}</strong>
                  </div>

                  {/* Status badge */}
                  <div style={{ marginBottom: 4 }}>
                    <span style={{
                      background: isInside ? "#16a34a" : highViolations && isOutside ? "#6b7280" : isOutside ? "#ef4444" : "#9ca3af",
                      color: "#fff", fontSize: 11, fontWeight: "bold",
                      padding: "1px 8px", borderRadius: 10,
                    }}>
                      {isInside ? "✅ INSIDE ZONE" : highViolations && isOutside ? `⚠️ HIGH VIOLATIONS (${o.violation_count})` : isOutside ? "🔴 OUTSIDE ZONE" : "⬜ NO DATA"}
                    </span>
                  </div>

                  {/* Officer */}
                  <div>
                    <strong>{o.name}</strong>
                    {o.role && (
                      <span style={{ marginLeft: 6, fontSize: 11, background: getRoleBadgeColor(o.role), color: "#fff", padding: "1px 6px", borderRadius: 4 }}>
                        {o.role}
                      </span>
                    )}
                  </div>
                  {o.phone && (
                    <div><a href={`tel:${o.phone}`} style={{ color: "#1d4ed8", fontSize: 12 }}>📞 {o.phone}</a></div>
                  )}

                  {/* Group / SI */}
                  {o.si_group_id && (
                    <div style={{ color: "#555", fontSize: 12 }}>Group: <strong>[{o.si_group_id}]</strong></div>
                  )}
                  {o.si_name && o.si_name !== "—" && (
                    <div style={{ color: "#555", fontSize: 12 }}>SI: <strong>{o.si_name}</strong></div>
                  )}

                  {/* Geofence radius */}
                  <div style={{ color: "#888", fontSize: 11 }}>Radius: {o.geofence_radius_m} m</div>

                  {/* Duty status */}
                  {o.status && (
                    <div style={{ fontSize: 11, color: o.status === "ACTIVE" ? "#16a34a" : "#6b7280" }}>
                      Duty: {o.status}
                    </div>
                  )}

                  {/* Device */}
                  <div style={{ marginTop: 4, display: "flex", gap: 8, flexWrap: "wrap", fontSize: 11 }}>
                    {o.battery_level != null && (
                      <span style={{ color: o.battery_level < 20 ? "red" : o.battery_level < 50 ? "orange" : "green" }}>
                        🔋 {o.battery_level}%
                      </span>
                    )}
                    {o.gps_enabled != null && (
                      <span style={{ color: o.gps_enabled ? "green" : "#9ca3af" }}>
                        {o.gps_enabled ? "📡 GPS" : "○ GPS Off"}
                      </span>
                    )}
                  </div>

                  {/* Last seen */}
                  {o.last_seen && (
                    <div style={{ color: "#aaa", fontSize: 10, marginTop: 4 }}>
                      Last seen: {new Date(o.last_seen).toLocaleTimeString()}
                    </div>
                  )}
                </div>
              </Popup>
            </Circle>
          );
        })}

        {/* Officer markers */}
        {uniqueOfficers.map((o) =>
          o.current_lat && o.current_lng ? (
            <Marker
              key={`marker-${o.personnel_id}`}
              position={[o.current_lat, o.current_lng]}
              icon={getMarkerIcon(o, o.personnel_id === highlightedOfficerId)}
            >
              <Popup minWidth={200}>
                <div style={{ fontSize: 13, lineHeight: 1.6 }}>
                  <strong>{o.name}</strong>
                  {o.role && <span style={{ marginLeft: 6, fontSize: 11, background: getRoleBadgeColor(o.role), color: "#fff", padding: "1px 6px", borderRadius: 4 }}>{o.role}</span>}
                  <br />
                  {o.phone && <><a href={`tel:${o.phone}`} style={{ color: "#1d4ed8" }}>📞 {o.phone}</a><br /></>}
                  {o.si_group_id && <><span style={{ color: "#666" }}>Group: [{o.si_group_id}]</span><br /></>}
                  <span style={{ color: "#555" }}>{o.location_name}</span><br />
                  <span style={{ color: o.is_inside === null ? "#888" : o.is_inside ? "green" : "red", fontWeight: "bold" }}>
                    {o.role === "SI" ? "SI Officer" : o.is_inside === null ? "📍 No geofence data" : o.is_inside ? "✅ Inside zone" : "🔴 Outside zone"}
                  </span><br />
                  {o.battery_level != null && (
                    <span style={{ color: o.battery_level < 20 ? "red" : o.battery_level < 50 ? "orange" : "green", fontSize: 11 }}>
                      🔋 {o.battery_level}% &nbsp;
                    </span>
                  )}
                  {o.gps_enabled != null && (
                    <span style={{ color: o.gps_enabled ? "green" : "red", fontSize: 11 }}>
                      {o.gps_enabled ? "📡 GPS" : "📵 GPS OFF"}
                    </span>
                  )}
                  {o.last_seen && (
                    <><br /><span style={{ color: "#888", fontSize: 11 }}>Last: {new Date(o.last_seen).toLocaleTimeString()}</span></>
                  )}
                </div>
              </Popup>
            </Marker>
          ) : null
        )}

        {/* Per-officer real GPS movement trails (solid = online, dashed = offline-synced) */}
        {Object.entries(officerTrails).map(([pid, points]) => {
          const officer = uniqueOfficers.find((o) => o.personnel_id === pid);
          const color = officer?.zone_color_hex || "#003087";
          const online: [number, number][] = points.filter((p) => !p.is_offline_sync).map((p) => [p.latitude, p.longitude]);
          const offline: [number, number][] = points.filter((p) => p.is_offline_sync).map((p) => [p.latitude, p.longitude]);
          return (
            <>
              {online.length > 1 && (
                <Polyline key={`trail-on-${pid}`} positions={online} pathOptions={{ color, weight: 2, opacity: 0.75 }} />
              )}
              {offline.length > 1 && (
                <Polyline key={`trail-off-${pid}`} positions={offline} pathOptions={{ color, weight: 2, opacity: 0.5, dashArray: "5, 8" }} />
              )}
            </>
          );
        })}

        {/* Legacy single-officer trail */}
        {onlinePoints.length > 1 && (
          <Polyline
            positions={onlinePoints}
            pathOptions={{ color: "#003087", weight: 3 }}
          />
        )}
        {offlinePoints.length > 1 && (
          <Polyline
            positions={offlinePoints}
            pathOptions={{ color: "#003087", weight: 3, dashArray: "5, 10" }}
          />
        )}

      </MapContainer>

      {/* Offline overlay */}
      {isOffline && (
        <div className="absolute bottom-2 left-2 right-2 bg-black/70 text-white text-xs text-center py-1.5 rounded pointer-events-none">
          {t("map.offlineTiles", "Map tiles may be outdated (Offline)")}
        </div>
      )}
    </div>
  );
}
