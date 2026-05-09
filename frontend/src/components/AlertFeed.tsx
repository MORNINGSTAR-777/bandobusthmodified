/**
 * AlertFeed — displays alerts with offline sync tagging.
 * Offline alerts shown with [Offline Sync – HH:MM] label in amber.
 * Shows Telugu labels and messages when Telugu language is selected.
 */
import { useLangStore } from "@/store";

interface Alert {
  alert_id: string;
  alert_type: string;
  alert_status: string;
  message: string;
  message_telugu?: string;
  created_at: string;
  escalation_level?: number;
  is_offline_sync?: boolean;
  name?: string | null;
  badge_id?: string | null;
  phone?: string | null;
  role?: string | null;
}

interface AlertFeedProps {
  alerts: Alert[];
  onAcknowledge?: (alertId: string) => void;
}

const ALERT_COLORS: Record<string, string> = {
  ZONE_EXIT: "border-red-400 bg-red-50",
  GEOFENCE_BREACH: "border-red-400 bg-red-50",
  NO_MOVEMENT: "border-orange-400 bg-orange-50",
  BATTERY_LOW: "border-amber-400 bg-amber-50",
  GPS_OFF: "border-red-400 bg-red-50",
  LATE_CHECKIN: "border-yellow-400 bg-yellow-50",
  VIP_HIGH_ALERT: "border-red-600 bg-red-100",
  HIGH_ALERT: "border-red-600 bg-red-100",
  SOS: "border-red-600 bg-red-100",
  DUTY_ASSIGNED: "border-blue-400 bg-blue-50",
  FREE_TIME_APPROVED: "border-green-400 bg-green-50",
  FREE_TIME_DENIED: "border-gray-400 bg-gray-50",
  CHECKIN: "border-green-400 bg-green-50",
  CHECKOUT: "border-blue-400 bg-blue-50",
  VIOLATION: "border-red-400 bg-red-50",
};

const ALERT_TYPE_LABELS: Record<string, { en: string; te: string }> = {
  ZONE_EXIT:           { en: "Zone Exit",            te: "జోన్ నిష్క్రమణ" },
  GEOFENCE_BREACH:     { en: "Geofence Breach",      te: "జియోఫెన్స్ ఉల్లంఘన" },
  NO_MOVEMENT:         { en: "No Movement",           te: "కదలిక లేదు" },
  BATTERY_LOW:         { en: "Battery Low",           te: "బ్యాటరీ తక్కువగా ఉంది" },
  GPS_OFF:             { en: "GPS Off",               te: "జీపీఎస్ ఆఫ్" },
  LATE_CHECKIN:        { en: "Late Check-in",         te: "ఆలస్యంగా చెక్-ఇన్" },
  VIP_HIGH_ALERT:      { en: "VIP High Alert",        te: "వీఐపీ అధిక హెచ్చరిక" },
  HIGH_ALERT:          { en: "High Alert",            te: "అధిక హెచ్చరిక" },
  SOS:                 { en: "SOS",                   te: "అత్యవసరం" },
  DUTY_ASSIGNED:       { en: "Duty Assigned",         te: "విధి కేటాయించబడింది" },
  FREE_TIME_APPROVED:  { en: "Free Time Approved",    te: "విశ్రాంతి సమయం మంజూరు" },
  FREE_TIME_DENIED:    { en: "Free Time Denied",      te: "విశ్రాంతి సమయం తిరస్కరించబడింది" },
  CHECKIN:             { en: "Check-in",              te: "చెక్-ఇన్" },
  CHECKOUT:            { en: "Check-out",             te: "చెక్-అవుట్" },
  VIOLATION:           { en: "Violation",             te: "ఉల్లంఘన" },
};

export function AlertFeed({ alerts, onAcknowledge }: AlertFeedProps) {
  const { language } = useLangStore();
  const isTe = language === "te";

  if (alerts.length === 0) {
    return (
      <p className="text-sm text-gray-400 text-center py-4">
        {isTe ? "కొత్త హెచ్చరికలు లేవు" : "No alerts"}
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {alerts.map((a) => {
        const colors = ALERT_COLORS[a.alert_type] || "border-gray-300 bg-gray-50";
        const time = new Date(a.created_at);
        const timeLabel = a.is_offline_sync
          ? `[${isTe ? "ఆఫ్‌లైన్ సమకాలీకరణ" : "Offline Sync"} – ${time.getHours().toString().padStart(2, "0")}:${time.getMinutes().toString().padStart(2, "0")}]`
          : time.toLocaleTimeString();

        const typeLabel = ALERT_TYPE_LABELS[a.alert_type]
          ? (isTe ? ALERT_TYPE_LABELS[a.alert_type].te : ALERT_TYPE_LABELS[a.alert_type].en)
          : a.alert_type.replace(/_/g, " ");

        const messageText = isTe && a.message_telugu ? a.message_telugu : a.message;

        return (
          <div key={a.alert_id} className={`border-l-4 rounded p-3 ${colors}`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold uppercase tracking-wide">
                    {typeLabel}
                  </span>
                  {a.escalation_level && (
                    <span className="text-xs bg-gray-200 px-1.5 rounded">
                      L{a.escalation_level}
                    </span>
                  )}
                  {a.is_offline_sync && (
                    <span className="text-xs bg-amber-200 text-amber-800 px-1.5 rounded font-medium">
                      {isTe ? "ఆఫ్‌లైన్ సమకాలీకరణ" : "OFFLINE SYNC"}
                    </span>
                  )}
                </div>
                {(a.name || a.badge_id) && (
                  <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                    {a.name && (
                      <span className="text-xs font-semibold text-gray-800">{a.name}</span>
                    )}
                    {a.badge_id && (
                      <span className="text-xs font-mono bg-gray-200 text-gray-700 px-1.5 rounded">#{a.badge_id}</span>
                    )}
                    {a.role && (
                      <span className={`text-xs px-1.5 rounded font-medium ${
                        a.role === "SI" ? "bg-purple-100 text-purple-700" :
                        a.role === "DSP" ? "bg-blue-100 text-blue-700" :
                        "bg-gray-100 text-gray-600"
                      }`}>{a.role}</span>
                    )}
                    {a.phone && (
                      <a href={`tel:${a.phone}`} className="text-xs text-blue-600 hover:underline">📞 {a.phone}</a>
                    )}
                  </div>
                )}
                <p className="text-sm mt-0.5 text-gray-700">{messageText}</p>
                <p className="text-xs text-gray-400 mt-1">{timeLabel}</p>
              </div>
              {onAcknowledge && a.alert_status === "ACTIVE" && (
                <button
                  onClick={() => onAcknowledge(a.alert_id)}
                  className="text-xs bg-white border px-2 py-1 rounded hover:bg-gray-50 flex-shrink-0"
                >
                  {isTe ? "గుర్తించు" : "Ack"}
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
