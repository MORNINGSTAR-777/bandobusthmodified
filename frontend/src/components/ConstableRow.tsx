/**
 * ConstableRow — one constable in SI/DSP/Admin dashboard.
 * Shows: name, badge, phone, device status badges, zone status.
 * Tap/click opens detail view via onClick.
 */
import { DeviceStatusBadge } from "./DeviceStatusBadge";

interface ConstableRowProps {
  personnelId: string;
  name: string;
  badgeId: string;
  phone?: string;
  siGroupId: string | null;
  gpsEnabled: boolean | null;
  networkConnected: boolean | null;
  batteryLevel: number | null;
  isInside: boolean | null;
  lastStatusAt: string | null;
  onClick?: () => void;
}

export function ConstableRow({
  name,
  badgeId,
  phone,
  siGroupId,
  gpsEnabled,
  networkConnected,
  batteryLevel,
  isInside,
  lastStatusAt,
  onClick,
}: ConstableRowProps) {
  const statusColor =
    gpsEnabled === false
      ? "border-l-red-500"
      : batteryLevel !== null && batteryLevel < 20
      ? "border-l-amber-500"
      : gpsEnabled === null
      ? "border-l-gray-300"
      : "border-l-green-500";

  return (
    <div
      className={`flex items-center justify-between p-3 bg-white border-l-4 ${statusColor} rounded shadow-sm ${onClick ? "cursor-pointer hover:bg-gray-50 active:bg-gray-100" : ""}`}
      onClick={onClick}
    >
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-sm truncate">{name}</span>
          <span className="text-xs text-gray-500">#{badgeId}</span>
          {siGroupId && (
            <span className="text-xs bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-mono">
              {siGroupId}
            </span>
          )}
        </div>
        {phone && (
          <a
            href={`tel:${phone}`}
            onClick={(e) => e.stopPropagation()}
            className="text-xs text-blue-600 hover:underline mt-0.5 block"
          >
            📞 {phone}
          </a>
        )}
        {lastStatusAt && (
          <p className="text-xs text-gray-400 mt-0.5">
            Last: {new Date(lastStatusAt).toLocaleTimeString()}
          </p>
        )}
      </div>
      <div className="flex-shrink-0 ml-2">
        <DeviceStatusBadge
          gpsEnabled={gpsEnabled}
          networkConnected={networkConnected}
          batteryLevel={batteryLevel}
          isInside={isInside}
        />
      </div>
      {onClick && (
        <span className="text-gray-300 ml-2 text-lg leading-none">›</span>
      )}
    </div>
  );
}
