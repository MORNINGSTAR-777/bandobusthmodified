/**
 * RatingModal — SI rates constable or DSP rates SI (1-5 stars + notes).
 * Triggered after checkout.
 */
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useAuthStore } from "@/store/auth";

const BASE_URL = "";

interface RatingModalProps {
  personnelId: string;
  personnelName: string;
  dutyId: string;
  rateEndpoint: string; // e.g. /api/si/rate-constable or /api/dsp/rate-si
  onClose: () => void;
  onSuccess: () => void;
}

export function RatingModal({
  personnelId,
  personnelName,
  dutyId,
  rateEndpoint,
  onClose,
  onSuccess,
}: RatingModalProps) {
  const { t } = useTranslation();
  const token = useAuthStore((s) => s.token);
  const [rating, setRating] = useState(0);
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async () => {
    if (!token || rating === 0) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`${BASE_URL}${rateEndpoint}/${personnelId}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ duty_id: dutyId, rating, notes }),
      });
      if (res.ok) {
        onSuccess();
        onClose();
      } else {
        const d = await res.json();
        setError(d.detail || "Failed");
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
        <h2 className="text-lg font-bold mb-1">{t("performance.rateOfficer", "Rate Officer")}</h2>
        <p className="text-sm text-gray-500 mb-4">{personnelName}</p>

        {/* Star rating */}
        <div className="flex gap-2 mb-4 justify-center">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              key={star}
              onClick={() => setRating(star)}
              className={`text-3xl transition-colors ${
                star <= rating ? "text-yellow-400" : "text-gray-300"
              }`}
            >
              ★
            </button>
          ))}
        </div>

        <div>
          <label className="text-sm font-medium text-gray-700">
            {t("performance.notes", "Notes (optional)")}
          </label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            className="mt-1 w-full border rounded-lg px-3 py-2 text-sm resize-none"
          />
        </div>

        {error && <p className="mt-2 text-sm text-red-600">{error}</p>}

        <div className="mt-5 flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 py-2 border rounded-lg text-sm font-medium hover:bg-gray-50"
          >
            {t("common.skip", "Skip")}
          </button>
          <button
            onClick={submit}
            disabled={loading || rating === 0}
            className="flex-1 py-2 bg-[#003087] text-white rounded-lg text-sm font-medium disabled:opacity-50"
          >
            {loading ? "Saving…" : t("performance.submitRating", "Submit Rating")}
          </button>
        </div>
      </div>
    </div>
  );
}
