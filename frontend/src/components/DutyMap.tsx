import {
  MapContainer,
  TileLayer,
  Circle,
  Marker,
  Polyline,
  Polygon,
  Popup,
  Tooltip,
  useMapEvents,
  useMap,
} from "react-leaflet";
import * as L from "leaflet";
import { useDutyStore, GeofenceStatus } from "@/store";
import { heatmapData } from "@/data/mockData";
import { useEffect, useRef, useState, useCallback } from "react";
// ── Inline route-geofence helpers (zero external deps, works offline) ─────────
const _DRIFT_M = 8; // GPS tolerance in metres

function _ptToSeg(
  pLat: number, pLng: number,
  aLat: number, aLng: number,
  bLat: number, bLng: number,
): { dist: number; cLat: number; cLng: number } {
  const lat0 = (pLat + aLat + bLat) / 3;
  const lS = 111_320, gS = 111_320 * Math.cos((lat0 * Math.PI) / 180);
  const px = (pLng - aLng) * gS, py = (pLat - aLat) * lS;
  const bx = (bLng - aLng) * gS, by = (bLat - aLat) * lS;
  const sq = bx * bx + by * by;
  const t  = sq === 0 ? 0 : Math.max(0, Math.min(1, (px * bx + py * by) / sq));
  return { dist: Math.hypot(px - t * bx, py - t * by), cLat: aLat + t * (bLat - aLat), cLng: aLng + t * (bLng - aLng) };
}

function nearestEntryPoint(lat: number, lng: number, wps: [number, number][]): [number, number] | null {
  if (!wps || wps.length < 2) return null;
  let best = Infinity, cLat = wps[0][0], cLng = wps[0][1];
  for (let i = 0; i < wps.length - 1; i++) {
    const r = _ptToSeg(lat, lng, wps[i][0], wps[i][1], wps[i+1][0], wps[i+1][1]);
    if (r.dist < best) { best = r.dist; cLat = r.cLat; cLng = r.cLng; }
  }
  return [cLat, cLng];
}

function checkRouteDeviation(lat: number, lng: number, wps: [number, number][], width = 30): boolean {
  if (!wps || wps.length < 2) return false;
  let best = Infinity;
  for (let i = 0; i < wps.length - 1; i++) best = Math.min(best, _ptToSeg(lat, lng, wps[i][0], wps[i][1], wps[i+1][0], wps[i+1][1]).dist);
  return best > width + _DRIFT_M;
}
import { Plus } from "lucide-react";

// Andhra Pradesh geographic centre
const AP_CENTER: [number, number] = [15.9129, 79.7400];

// Full Andhra Pradesh bounding box (SW → NE)
const AP_BOUNDS: [[number, number], [number, number]] = [
  [12.5, 76.5],  // SW — past Chittoor/Tirupati
  [20.5, 85.5],  // NE — past Srikakulam/Vizag coast
];

// ─── Geofence elapsed time in milliseconds ────────────────────────────────────
function getElapsedMs(outsideGeofenceSince?: string): number {
  if (!outsideGeofenceSince) return 0;
  return Date.now() - new Date(outsideGeofenceSince).getTime();
}

// ─── Canonical geofence status ────────────────────────────────────────────────
// inside = within geofence radius OR outside < 5 min (grace period)
// gray   = outside 5 – < 20 min
// red    = outside ≥ 20 min
function resolveGeofenceStatus(loc?: {
  outsideGeofenceSince?: string;
  insideGeofence?: boolean;
}): GeofenceStatus {
  if (!loc || loc.insideGeofence !== false) return "inside";
  const elapsed = getElapsedMs(loc.outsideGeofenceSince);
  if (elapsed >= 20 * 60 * 1000) return "red";
  if (elapsed >= 5 * 60 * 1000) return "gray";
  return "inside";
}

// ─── Duration label ───────────────────────────────────────────────────────────
function outsideLabel(outsideGeofenceSince?: string): string {
  if (!outsideGeofenceSince) return "";
  const totalSec = Math.floor(
    (Date.now() - new Date(outsideGeofenceSince).getTime()) / 1000
  );
  if (totalSec < 60) return `${totalSec}s outside`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0 ? `${mins}m ${secs}s outside` : `${mins}m outside`;
}

// ─── Circle style ─────────────────────────────────────────────────────────────
function circleStyle(status: GeofenceStatus) {
  switch (status) {
    case "inside":
      return { color: "#16a34a", fillColor: "#16a34a", fillOpacity: 0.08, weight: 3, dashArray: undefined };
    case "gray":
      return { color: "#6b7280", fillColor: "#6b7280", fillOpacity: 0.08, weight: 3, dashArray: "8 5" };
    case "red":
      return { color: "#dc2626", fillColor: "#dc2626", fillOpacity: 0.14, weight: 3, dashArray: "8 4" };
  }
}

// ─── Nearest point on circle boundary toward an outside officer ───────────────
// Returns the point on the circumference that lies along the line from center → officer
function nearestCircleEdge(
  center: [number, number],  // [lat, lng] of duty
  radiusM: number,
  officer: [number, number]  // [lat, lng] of officer
): [number, number] {
  const dLat = officer[0] - center[0];
  const dLng = officer[1] - center[1];
  // Convert degrees → metres (approximate)
  const latScale = 111320;
  const lngScale = 111320 * Math.cos((center[0] * Math.PI) / 180);
  const dLatM = dLat * latScale;
  const dLngM = dLng * lngScale;
  const dist = Math.sqrt(dLatM * dLatM + dLngM * dLngM);
  if (dist === 0) return center;
  const scale = radiusM / dist;
  return [center[0] + dLat * scale, center[1] + dLng * scale];
}

// ─── Officer dot icon ─────────────────────────────────────────────────────────
const officerIcon = (status: GeofenceStatus) => {
  const colors = { inside: "#16a34a", gray: "#6b7280", red: "#dc2626" };
  const bg = colors[status];
  const pulse =
    status !== "inside"
      ? `box-shadow:0 0 0 5px ${bg}44,0 0 10px ${bg}66`
      : "box-shadow:0 0 6px rgba(0,0,0,0.4)";
  return L.divIcon({
    className: "",
    html: `<div style="background:${bg};width:16px;height:16px;border-radius:50%;border:2.5px solid white;${pulse}"></div>`,
    iconSize: [16, 16],
    iconAnchor: [8, 8],
  });
};

// ─── Food request icon ────────────────────────────────────────────────────────
const foodIcon = L.divIcon({
  className: "",
  html: `<div style="background:#f97316;color:white;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:14px;border:2.5px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.3);cursor:pointer">🍽️</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

const plusIcon = L.divIcon({
  className: "",
  html: `<div style="background:#2563eb;color:white;width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:20px;font-weight:bold;border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);cursor:pointer">+</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
});

// ─── Heatmap Layer ────────────────────────────────────────────────────────────
function HeatmapLayer({ data }: { data: [number, number, number][] }) {
  const mapRef = useMapEvents({});
  const layerRef = useRef<any>(null);

  useEffect(() => {
    if (!mapRef) return;
    // @ts-ignore
    if (typeof L.heatLayer === "function") {
      if (layerRef.current) mapRef.removeLayer(layerRef.current);
      // @ts-ignore
      layerRef.current = L.heatLayer(data, {
        radius: 30, blur: 20, maxZoom: 17,
        gradient: { 0.4: "green", 0.6: "orange", 0.8: "red", 1: "darkred" },
      });
      layerRef.current.addTo(mapRef);
    }
    return () => { if (layerRef.current) mapRef.removeLayer(layerRef.current); };
  }, [mapRef, data]);

  return null;
}

// ─── Map click handler ────────────────────────────────────────────────────────
function ClickHandler({ onMapClick }: { onMapClick?: (lat: number, lng: number) => void }) {
  useMapEvents({ click(e) { onMapClick?.(e.latlng.lat, e.latlng.lng); } });
  return null;
}

// ─── Fly to my location ───────────────────────────────────────────────────────
function FlyToMe({ position, trigger }: { position: [number, number] | null | undefined; trigger: number }) {
  const map = useMap();
  useEffect(() => {
    if (trigger > 0 && position) map.flyTo(position, 18, { animate: true, duration: 1.2 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger]);
  return null;
}

// ─── Auto-center: snap to officer's real GPS on first fix, then follow ────────
function AutoCenter({ position }: { position: [number, number] | null | undefined }) {
  const map = useMap();
  const firstFix = useRef(false);
  const prevPos = useRef<[number, number] | null>(null);

  useEffect(() => {
    if (!position) return;

    // First real GPS fix → zoom in tight
    if (!firstFix.current) {
      firstFix.current = true;
      map.setView(position, 17, { animate: true });
      prevPos.current = position;
      return;
    }

    // Subsequent fixes → pan only if moved > 10 m (avoids jitter)
    if (prevPos.current) {
      const dLat = (position[0] - prevPos.current[0]) * 111320;
      const dLng = (position[1] - prevPos.current[1]) * 111320 * Math.cos((position[0] * Math.PI) / 180);
      const moved = Math.hypot(dLat, dLng);
      if (moved > 10) {
        map.panTo(position, { animate: true, duration: 0.5 });
        prevPos.current = position;
      }
    }
  }, [position]);
  return null;
}

// ─── Props ────────────────────────────────────────────────────────────────────
interface DutyMapProps {
  showHeatmap?: boolean;
  showTrails?: boolean;
  showGeofence?: boolean;
  showOfficers?: boolean;
  showAssignButtons?: boolean;
  showFood?: boolean;
  onAssignClick?: (lat: number, lng: number) => void;
  selectedOfficerId?: string | null;
  height?: string;
  myLocation?: [number, number] | null;
  myAccuracy?: number | null;
}

// ─── Route guide polyline (officer → nearest point on route) ─────────────────
// Extracted as a named component so JSX compiles without the IIFE anti-pattern.
function RouteGuidePolyline({
  myLocation,
  waypoints,
}: {
  myLocation: [number, number];
  waypoints: [number, number][];
}) {
  const entry = nearestEntryPoint(myLocation[0], myLocation[1], waypoints);
  if (!entry) return null;
  return (
    <Polyline
      positions={[myLocation, entry]}
      pathOptions={{ color: "#f97316", weight: 2.5, opacity: 0.9, dashArray: "10 6" }}
    />
  );
}

export default function DutyMap({
  showHeatmap = false,
  showTrails = false,
  showGeofence = true,
  showOfficers = true,
  showAssignButtons = false,
  showFood = false,
  onAssignClick,
  selectedOfficerId,
  height = "100%",
  myLocation,
  myAccuracy,
}: DutyMapProps) {
  const { duties, myDuty, liveLocations, liveMapData, movementHistory, foodRequests, myRoute, zones, officerRoutes } = useDutyStore();

  // Merge officer's own duty into the circle list so officer can see their zone
  const allDuties = (() => {
    if (!myDuty || myDuty.status !== "ACTIVE") return duties;
    const alreadyIncluded = duties.some((d: any) => d.id === myDuty.id);
    return alreadyIncluded ? duties : [...duties, myDuty];
  })();
  const [assignMode, setAssignMode] = useState(false);
  const [flyTrigger, setFlyTrigger] = useState(0);

  // Tick every 5 s so elapsed-time labels and red/gray transitions are live
  const [, forceUpdate] = useState(0);
  useEffect(() => {
    const id = setInterval(() => forceUpdate((n) => n + 1), 5000);
    return () => clearInterval(id);
  }, []);

  const getOfficerName = useCallback(
    (officerId: string) =>
      liveMapData.find((l: any) => l.officer_id === officerId)?.officer_name || officerId.slice(0, 8),
    [liveMapData]
  );
  const getOfficerBadge = useCallback(
    (officerId: string) =>
      liveMapData.find((l: any) => l.officer_id === officerId)?.badge_id || "",
    [liveMapData]
  );

  return (
    <div style={{ height, width: "100%", position: "relative" }}>
      {/* Assign-mode toggle */}
      {showAssignButtons && (
        <button
          onClick={() => setAssignMode(!assignMode)}
          className={`absolute top-3 right-3 z-[1000] p-2.5 rounded-full shadow-lg transition-colors ${
            assignMode ? "bg-orange-500 text-white" : "bg-blue-600 text-white hover:bg-blue-700"
          }`}
          title={assignMode ? "Exit assign mode" : "Click map to assign duty"}
        >
          <Plus className="w-6 h-6" />
        </button>
      )}

      {/* Fly-to-my-location button */}
      {myLocation && (
        <button
          onClick={() => setFlyTrigger((n) => n + 1)}
          className="absolute bottom-14 right-3 z-[1000] bg-white border-2 border-blue-500 text-blue-600 rounded-full w-10 h-10 flex items-center justify-center shadow-lg hover:bg-blue-50 transition-colors"
          title="Go to my location"
        >
          📍
        </button>
      )}

      {/* Legend */}
      <div className="absolute bottom-4 left-3 z-[1000] bg-white/95 rounded-xl shadow-lg border border-slate-200 p-2.5 text-[10px] font-semibold space-y-1.5 pointer-events-none">
        <p className="text-slate-600 font-black text-[11px] uppercase tracking-wide mb-1.5">Legend</p>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-green-600 inline-block" />Inside Zone
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-gray-500 inline-block" />Outside 5–20 min
        </div>
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-red-600 inline-block" />Outside ≥ 20 min
        </div>
        {showFood && (
          <div className="flex items-center gap-2">
            <span className="text-xs">🍽️</span>Food Request
          </div>
        )}
      </div>

      <MapContainer
        center={AP_CENTER}
        zoom={7}
        minZoom={6}
        maxZoom={18}
        maxBounds={AP_BOUNDS}
        maxBoundsViscosity={0.8}
        style={{ height: "100%", width: "100%" }}
        zoomControl={true}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <AutoCenter position={myLocation} />
        {assignMode && <ClickHandler onMapClick={onAssignClick} />}
        {showHeatmap && <HeatmapLayer data={heatmapData} />}

        {/* ── Geofence Circles ── */}
        {showGeofence &&
          allDuties
            .filter((d: any) => d.status === "ACTIVE")
            .map((duty: any) => {
              const loc = liveLocations.find((l: any) => l.personnelId === duty.officer_id);
              const status = resolveGeofenceStatus(loc);
              const style = circleStyle(status);
              const officerName = getOfficerName(duty.officer_id);
              const elapsed = loc ? outsideLabel(loc.outsideGeofenceSince) : "";

              return (
                <Circle
                  key={`circle-${duty.id}`}
                  center={[duty.latitude, duty.longitude]}
                  radius={duty.geofence_radius}
                  pathOptions={style}
                >
                  <Tooltip permanent direction="center" offset={[0, 0]} className="!bg-transparent !border-0 !shadow-none !p-0">
                    <div className="text-center pointer-events-none select-none">
                      <div className="bg-white/90 border border-slate-300 rounded-lg px-2 py-1 shadow-sm inline-block">
                        <p className="text-[10px] font-black text-slate-800 leading-tight">
                          {duty.event_name || duty.location_name}
                        </p>
                        <p className="text-[9px] text-slate-500 leading-tight">{officerName}</p>
                        {elapsed && (
                          <p className={`text-[9px] font-bold leading-tight ${status === "red" ? "text-red-600" : "text-gray-500"}`}>
                            {elapsed}
                          </p>
                        )}
                      </div>
                    </div>
                  </Tooltip>

                  <Popup>
                    <div className="text-sm min-w-[180px]">
                      <p className="font-black text-slate-900">{duty.event_name || duty.location_name}</p>
                      {duty.event_name && <p className="text-xs text-slate-500">{duty.location_name}</p>}
                      {duty.event_name_telugu && <p className="text-xs text-slate-400">{duty.event_name_telugu}</p>}
                      <hr className="my-1.5" />
                      <p className="text-xs"><span className="font-semibold">Officer:</span> {officerName}</p>
                      <p className="text-xs"><span className="font-semibold">Badge:</span> {getOfficerBadge(duty.officer_id)}</p>
                      <p className="text-xs"><span className="font-semibold">Radius:</span> {duty.geofence_radius} m</p>
                      {duty.check_in_time && (
                        <p className="text-xs">
                          <span className="font-semibold">Checked in:</span>{" "}
                          {new Date(duty.check_in_time).toLocaleTimeString()}
                        </p>
                      )}
                      <p className={`text-xs font-bold mt-1 ${
                        status === "inside" ? "text-green-600" : status === "red" ? "text-red-600" : "text-gray-600"
                      }`}>
                        {status === "inside" ? "✅ Inside Zone" : status === "red" ? "🔴 Outside ≥ 20 min" : "⚠️ Outside 5–20 min"}
                      </p>
                      {loc?.outsideGeofenceSince && (
                        <p className="text-xs text-slate-500 mt-0.5">{elapsed}</p>
                      )}
                    </div>
                  </Popup>
                </Circle>
              );
            })}

        {/* ── Officer Markers (skip own ID if myLocation is set — blue dot handles it) ── */}
        {showOfficers &&
          liveLocations
          .filter((loc: any) => !(myLocation && loc.personnelId === selectedOfficerId))
          .map((loc: any) => {
            const mapEntry = liveMapData.find((l: any) => l.officer_id === loc.personnelId);
            const duty = duties.find((d: any) => d.officer_id === loc.personnelId && d.status === "ACTIVE");
            const status = resolveGeofenceStatus(loc);
            const isSelected = selectedOfficerId === loc.personnelId;
            const elapsed = outsideLabel(loc.outsideGeofenceSince);
            const officerName = mapEntry?.officer_name || loc.personnelId.slice(0, 8);

            return (
              <Marker key={loc.personnelId} position={[loc.lat, loc.lng]} icon={officerIcon(status)}>
                <Tooltip
                  permanent={isSelected || !selectedOfficerId}
                  direction="top"
                  offset={[0, -10]}
                  className="!bg-transparent !border-0 !shadow-none !p-0"
                >
                  <div className="pointer-events-none select-none">
                    <div className={`px-1.5 py-0.5 rounded-md text-white text-[9px] font-bold shadow-md inline-block ${
                      status === "inside" ? "bg-green-600/90" : status === "red" ? "bg-red-600/90" : "bg-gray-600/90"
                    }`}>
                      {officerName.split(" ").slice(-1)[0]}
                      {elapsed && ` · ${elapsed}`}
                    </div>
                  </div>
                </Tooltip>

                <Popup>
                  <div className="text-sm min-w-[200px]">
                    <div className="mb-2">
                      <p className="font-black text-slate-900">{officerName}</p>
                      <p className="text-xs text-slate-500">{mapEntry?.badge_id}</p>
                    </div>
                    {duty && (
                      <>
                        <hr className="my-1.5" />
                        <p className="text-xs"><span className="font-semibold">Event:</span> {duty.event_name || "—"}</p>
                        <p className="text-xs"><span className="font-semibold">Location:</span> {duty.location_name}</p>
                        <p className="text-xs"><span className="font-semibold">Radius:</span> {duty.geofence_radius} m</p>
                      </>
                    )}
                    <p className={`text-xs font-bold mt-1.5 ${
                      status === "inside" ? "text-green-600" : status === "red" ? "text-red-600" : "text-gray-600"
                    }`}>
                      {status === "inside" ? "✅ Inside Zone" : status === "red" ? "🔴 Outside ≥ 20 min" : "⚠️ Outside 5–20 min"}
                    </p>
                    {loc.outsideGeofenceSince && (
                      <p className="text-xs text-slate-400">{elapsed}</p>
                    )}
                    <p className="text-xs text-slate-400 mt-1">
                      Speed: {((loc.speed || 0) * 3.6).toFixed(1)} km/h
                    </p>
                  </div>
                </Popup>
              </Marker>
            );
          })}

        {/* ── Movement Trails ── */}
        {showTrails &&
          Object.entries(movementHistory).map(([pid, trail]: [string, any]) => {
            if (selectedOfficerId && pid !== selectedOfficerId) return null;
            if (trail.length < 2) return null;
            return (
              <Polyline
                key={pid}
                positions={trail.map((p: any) => [p.lat, p.lng] as [number, number])}
                pathOptions={{ color: "#FF9933", weight: 2, opacity: 0.7 }}
              />
            );
          })}

        {/* ── Guide Paths: officer → nearest circle edge when outside ── */}
        {showGeofence &&
          allDuties
            .filter((d: any) => d.status === "ACTIVE")
            .map((duty: any) => {
              const loc = liveLocations.find((l: any) => l.personnelId === duty.officer_id);
              if (!loc || loc.insideGeofence !== false) return null;
              const status = resolveGeofenceStatus(loc);
              if (status === "inside") return null;
              const officerPos: [number, number] = [loc.lat, loc.lng];
              const circleCenter: [number, number] = [duty.latitude, duty.longitude];
              const edgePoint = nearestCircleEdge(circleCenter, duty.geofence_radius, officerPos);
              const color = status === "red" ? "#dc2626" : "#f97316";
              return (
                <Polyline
                  key={`guide-${duty.id}`}
                  positions={[officerPos, edgePoint]}
                  pathOptions={{
                    color,
                    weight: 2.5,
                    opacity: 0.85,
                    dashArray: "10 7",
                  }}
                />
              );
            })}

        {/* ── Officer's assigned patrol route (blue) ── */}
        {myRoute && myRoute.waypoints.length >= 2 && (
          <Polyline
            positions={myRoute.waypoints as [number, number][]}
            pathOptions={{ color: "#2563eb", weight: 4, opacity: 0.85 }}
          >
            <Tooltip permanent={false} direction="top">
              <b className="text-blue-700">{myRoute.name}</b>
              {" · "}corridor {myRoute.corridor_width}m
            </Tooltip>
          </Polyline>
        )}

        {/* Guide line: officer → nearest point on their route (when outside corridor) */}
        {myRoute && myRoute.waypoints.length >= 2 && myLocation && (
          <RouteGuidePolyline myLocation={myLocation} waypoints={myRoute.waypoints as [number, number][]} />
        )}

        {/* Supervisor view: all officers' routes (purple dashed) */}
        {(Object.entries(officerRoutes) as [string, import("@/api").RouteOut][]).map(([oid, route]) => {
          if (!route || route.waypoints.length < 2) return null;
          if (selectedOfficerId && oid !== selectedOfficerId) return null;
          return (
            <Polyline
              key={`route-${route.id}`}
              positions={route.waypoints as [number, number][]}
              pathOptions={{ color: "#7c3aed", weight: 3, opacity: 0.75, dashArray: "6 3" }}
            >
              <Tooltip permanent={false} direction="top">
                <b className="text-purple-700">{route.name}</b>
              </Tooltip>
            </Polyline>
          );
        })}

        {/* ── Zone Polygons (red dashed boundary) ── */}
        {(zones as import("@/api").ZoneOut[]).map((zone) => {
          if (!zone.coordinates || zone.coordinates.length < 3) return null;
          return (
            <Polygon
              key={`zone-${zone.id}`}
              positions={zone.coordinates as [number, number][]}
              pathOptions={{ color: "#dc2626", fillColor: "#dc2626", fillOpacity: 0.06, weight: 2, dashArray: "6 4" }}
            >
              <Tooltip permanent direction="center" className="!bg-transparent !border-0 !shadow-none !p-0">
                <div className="bg-red-50 border border-red-300 rounded-lg px-2 py-1 text-center pointer-events-none">
                  <p className="text-[10px] font-black text-red-700 uppercase">{zone.name}</p>
                  {zone.description && <p className="text-[9px] text-red-500">{zone.description}</p>}
                </div>
              </Tooltip>
              <Popup>
                <div className="text-sm font-bold text-red-700">{zone.name}</div>
                {zone.description && <div className="text-xs text-slate-500 mt-0.5">{zone.description}</div>}
              </Popup>
            </Polygon>
          );
        })}

        {/* ── Food Request Markers ── */}
        {showFood &&
          foodRequests
            .filter((f: any) => f.status === "PENDING" || f.status === "PREPARING")
            .map((req: any) => (
              <Marker key={`food-${req.id}`} position={[req.latitude, req.longitude]} icon={foodIcon}>
                <Popup>
                  <div className="text-sm min-w-[160px]">
                    <p className="font-black text-slate-900">🍽️ Food Request</p>
                    <p className="text-xs text-slate-600 mt-1">{req.food_type}</p>
                    <p className="text-xs text-slate-500">{req.num_people} people · {req.location_name}</p>
                    <p className={`text-xs font-bold mt-1 ${req.status === "PENDING" ? "text-orange-600" : "text-blue-600"}`}>
                      {req.status}
                    </p>
                  </div>
                </Popup>
              </Marker>
            ))}

        {/* ── Assign-mode duty pins ── */}
        {showAssignButtons &&
          allDuties
            .filter((d: any) => d.status === "ACTIVE")
            .map((duty: any) => (
              <Marker
                key={`assign-${duty.id}`}
                position={[duty.latitude, duty.longitude]}
                icon={plusIcon}
                eventHandlers={{ click: () => onAssignClick?.(duty.latitude, duty.longitude) }}
              />
            ))}

        {/* ── GPS Accuracy Circle (translucent blue ring) ── */}
        {myLocation && myAccuracy && myAccuracy > 5 && (
          <Circle
            center={myLocation}
            radius={myAccuracy}
            pathOptions={{ color: "#2563eb", fillColor: "#2563eb", fillOpacity: 0.08, weight: 1, dashArray: "4 3" }}
          />
        )}

        {/* ── My Location marker (blue pulsing dot) ── */}
        {myLocation && (
          <Marker
            position={myLocation}
            icon={L.divIcon({
              className: "",
              html: `
                <div style="position:relative;width:20px;height:20px;">
                  <div style="position:absolute;inset:0;border-radius:50%;background:rgba(37,99,235,0.25);animation:myLocPulse 1.8s ease-out infinite;"></div>
                  <div style="position:absolute;top:3px;left:3px;width:14px;height:14px;border-radius:50%;background:#2563eb;border:2.5px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.35);"></div>
                </div>
                <style>
                  @keyframes myLocPulse {
                    0%   { transform:scale(1);   opacity:0.8; }
                    70%  { transform:scale(2.6); opacity:0;   }
                    100% { transform:scale(2.6); opacity:0;   }
                  }
                </style>
              `,
              iconSize: [20, 20],
              iconAnchor: [10, 10],
            })}
          >
            <Popup>
              <div className="text-sm font-bold text-blue-700">
                📍 My Location
                <p className="text-xs font-normal text-slate-500 mt-0.5">
                  {myLocation[0].toFixed(6)}, {myLocation[1].toFixed(6)}
                </p>
              </div>
            </Popup>
          </Marker>
        )}

        <FlyToMe position={myLocation} trigger={flyTrigger} />
      </MapContainer>
    </div>
  );
}
