import { useState, useEffect } from "react";
import { useDutyStore } from "@/store";
import { UtensilsCrossed, Users, Plus, Minus, CheckCircle, Clock } from "lucide-react";

const STATUS_COLOR: Record<string, string> = {
  PENDING: "bg-orange-50 border-orange-200 text-orange-700",
  PREPARING: "bg-blue-50 border-blue-200 text-blue-700",
  DELIVERED: "bg-green-50 border-green-200 text-green-700",
  CANCELLED: "bg-slate-50 border-slate-200 text-slate-500",
};

function getMealType(): { type: string; te: string; emoji: string } {
  const h = new Date().getHours();
  if (h >= 5 && h < 10) return { type: "Breakfast", te: "అల్పాహారం", emoji: "🌅" };
  if (h >= 10 && h < 15) return { type: "Lunch", te: "భోజనం", emoji: "🍱" };
  if (h >= 15 && h < 19) return { type: "Snacks", te: "స్నాక్స్", emoji: "☕" };
  return { type: "Dinner", te: "రాత్రి భోజనం", emoji: "🌙" };
}

export default function FoodRequestPanel() {
  const { myDuty, myFoodRequests, fetchMyFoodRequests, createFoodRequest } = useDutyStore();

  const [numPeople, setNumPeople] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  const meal = getMealType();
  const locationName = myDuty?.location_name || "Current Location";
  const lat = myDuty?.latitude ?? 14.685564;
  const lng = myDuty?.longitude ?? 77.595406;

  useEffect(() => {
    fetchMyFoodRequests();
  }, [myDuty]);

  const handleSubmit = async () => {
    setSubmitting(true);
    setError("");
    const result = await createFoodRequest({
      location_name: locationName,
      latitude: lat,
      longitude: lng,
      num_people: numPeople,
      food_type: meal.type,
      duty_id: myDuty?.id,
    });
    setSubmitting(false);
    if (result) {
      setSubmitted(true);
      setNumPeople(1);
      setTimeout(() => setSubmitted(false), 4000);
    } else {
      setError("Failed to submit. Please try again.");
    }
  };

  return (
    <div className="w-full flex justify-center bg-slate-50 min-h-full">
      <div className="w-full max-w-2xl px-4 py-4 space-y-3 pb-6">

        {/* Header */}
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-orange-500 rounded-lg flex items-center justify-center shadow-sm flex-shrink-0">
            <UtensilsCrossed className="w-4 h-4 text-white" />
          </div>
          <div>
            <h2 className="text-base font-black text-slate-900">Request Refreshments</h2>
            <p className="text-xs text-slate-500">
              {myDuty ? `At: ${locationName}` : "No active duty"}
            </p>
          </div>
        </div>

        {submitted && (
          <div className="bg-green-50 border border-green-300 rounded-xl p-3 flex items-center gap-2 text-green-700 font-semibold text-sm">
            <CheckCircle className="w-4 h-4 flex-shrink-0" />
            Request submitted! Supervisor notified.
          </div>
        )}

        {error && (
          <div className="bg-red-50 border border-red-200 rounded-xl p-3 text-red-600 text-sm">
            ⚠️ {error}
          </div>
        )}

        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
          {/* Auto meal type */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center gap-3">
            <span className="text-2xl">{meal.emoji}</span>
            <div>
              <p className="font-black text-amber-800 text-sm">{meal.type}</p>
              <p className="text-xs text-amber-600">{meal.te} · Auto-selected by time</p>
            </div>
          </div>

          {/* Number of people */}
          <div>
            <label className="text-xs font-bold text-slate-600 uppercase tracking-wide block mb-2 flex items-center gap-1">
              <Users className="w-3.5 h-3.5" />Number of People
            </label>
            <div className="flex items-center gap-4">
              <button
                onClick={() => setNumPeople((p) => Math.max(1, p - 1))}
                className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center hover:bg-slate-200 transition-colors active:scale-95">
                <Minus className="w-4 h-4 text-slate-600" />
              </button>
              <span className="text-3xl font-black text-slate-900 w-12 text-center">{numPeople}</span>
              <button
                onClick={() => setNumPeople((p) => Math.min(200, p + 1))}
                className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center hover:bg-slate-200 transition-colors active:scale-95">
                <Plus className="w-4 h-4 text-slate-600" />
              </button>
              <span className="text-sm text-slate-400 font-semibold">officers</span>
            </div>
          </div>

          <button
            onClick={handleSubmit}
            disabled={submitting || !myDuty}
            className="w-full disabled:opacity-40 bg-orange-500 hover:bg-orange-600 text-white font-black py-4 rounded-xl text-sm tracking-wide transition-all active:scale-95 flex items-center justify-center gap-2 shadow-md shadow-orange-200">
            {submitting ? (
              <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />Submitting...</>
            ) : (
              <><UtensilsCrossed className="w-4 h-4" />{meal.emoji} Request {meal.type} for {numPeople}</>
            )}
          </button>

          {!myDuty && (
            <p className="text-center text-xs text-slate-400">You must have an active duty to request refreshments.</p>
          )}
        </div>

        {/* My requests history */}
        {myFoodRequests.length > 0 && (
          <div>
            <h3 className="text-xs font-black text-slate-600 uppercase tracking-wide mb-2">My Requests</h3>
            <div className="space-y-2">
              {myFoodRequests.slice(0, 5).map((req) => (
                <div key={req.id} className={`border rounded-xl p-3 ${STATUS_COLOR[req.status] || "bg-slate-50 border-slate-200"}`}>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <UtensilsCrossed className="w-3.5 h-3.5 flex-shrink-0" />
                      <div>
                        <p className="text-xs font-bold">{req.food_type}</p>
                        <p className="text-[10px] opacity-75 flex items-center gap-1">
                          <Users className="w-3 h-3" />{req.num_people} people
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="text-[10px] font-black uppercase tracking-wide">{req.status}</p>
                      <p className="text-[10px] opacity-60 flex items-center gap-0.5 justify-end">
                        <Clock className="w-2.5 h-2.5" />
                        {new Date(req.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}