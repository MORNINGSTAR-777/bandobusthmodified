/**
 * FreeTimeModal — officer requests free time (max 30 min).
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";

const BASE_URL = "";

interface FreeTimeModalProps {
  onClose: () => void;
  onSuccess: () => void;
}

export function FreeTimeModal({ onClose, onSuccess }: FreeTimeModalProps) {
  const { t } = useTranslation();
  const token = useAuthStore((s) => s.token);
  const [duration, setDuration] = useState(30);
  const [reason, setReason] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${BASE_URL}/api/officer/free-time-request`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ duration_minutes: duration, reason }),
      });
      if (res.ok) {
        onSuccess();
        onClose();
      } else {
        const d = await res.json();
        setError(d.detail || "Request failed");
      }
    } catch {
      setError("Network error");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-sm p-6">
        <h2 className="text-lg font-bold mb-4">{t("officer.requestFreeTime", "Request Free Time")}</h2>

        <div className="space-y-4">
          <div>
            <label className="text-sm font-medium text-gray-700">
              {t("officer.duration", "Duration (max 30 min)")}
            </label>
            <input
              type="number"
              min={5}
              max={30}
              value={duration}
              onChange={(e) => setDuration(Math.min(30, parseInt(e.target.value) || 30))}
              className="mt-1 w-full border rounded-lg px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-sm font-medium text-gray-700">
              {t("officer.reason", "Reason (optional)")}
            </label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              className="mt-1 w-full border rounded-lg px-3 py-2 text-sm resize-none"
              placeholder="e.g. Lunch"
            />
          </div>
        </div>

        {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

        <div className="mt-5 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2 border rounded-lg text-sm font-medium hover:bg-gray-50"
          >
            {t("common.cancel", "Cancel")}
          </button>
          <button
            onClick={submit}
            disabled={loading}
            className="flex-1 py-2 bg-[#003087] text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            {loading ? "Sending…" : t("officer.submitRequest", "Submit Request")}
          </button>
        </div>
      </div>
    </div>
  );
}
