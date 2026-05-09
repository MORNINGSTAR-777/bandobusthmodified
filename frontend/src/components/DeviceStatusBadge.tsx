/**
 * DeviceStatusBadge — real device state only.
 * null = device has never reported (no GPS fix received yet).
 * Never show fake/default values.
 */
interface DeviceStatusProps {
  gpsEnabled: boolean | null;
  networkConnected: boolean | null;
  batteryLevel: number | null;
  isInside: boolean | null;
}

export function DeviceStatusBadge({
  gpsEnabled,
  networkConnected,
  batteryLevel,
  isInside,
}: DeviceStatusProps) {
  const batteryColor =
    batteryLevel === null
      ? "text-gray-400"
      : batteryLevel >= 50
      ? "text-green-600"
      : batteryLevel >= 20
      ? "text-amber-500"
      : "text-red-600";

  return (
    <div className="flex items-center gap-2 text-xs flex-wrap">
      {/* GPS: green dot when ON, white/gray circle when off or unknown */}
      <span className="flex items-center gap-1">
        <span className={`inline-block w-2 h-2 rounded-full border ${
          gpsEnabled === true
            ? "bg-green-500 border-green-500"
            : "bg-white border-gray-400"
        }`} />
        <span className={gpsEnabled === true ? "text-green-600" : "text-gray-400"}>
          GPS
        </span>
      </span>
      <span className={
        networkConnected === null ? "text-gray-400" :
        networkConnected ? "text-green-600" : "text-red-600"
      }>
        Net {networkConnected === null ? "?" : networkConnected ? "●" : "✗"}
      </span>
      <span className={batteryColor}>
        Bat: {batteryLevel === null ? "—" : `${batteryLevel}%`}
      </span>
      <span className={`px-2 py-0.5 rounded-full font-medium ${
        isInside === null
          ? "bg-gray-100 text-gray-500"
          : isInside
          ? "bg-green-100 text-green-800"
          : "bg-red-100 text-red-800"
      }`}>
        {isInside === null ? "NO GPS" : isInside ? "INSIDE" : "OUTSIDE"}
      </span>
    </div>
  );
}
