/**
 * OfflineBanner — yellow persistent banner when offline.
 * Green success banner when sync completes.
 * Shows queued count + Sync Now button.sound
 */
import { useEffect, useState } from "react";
import { getQueueCounts } from "@/utils/offlineDB";

interface OfflineBannerProps {
  isOnline: boolean;
  syncing: boolean;
  lastSyncedCount: number;
  onSyncNow: () => void;
}

export function OfflineBanner({
  isOnline,
  syncing,
  lastSyncedCount,
  onSyncNow,
}: OfflineBannerProps) {
  const [counts, setCounts] = useState({ locations: 0, violations: 0 });
  const [showSuccess, setShowSuccess] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      const interval = setInterval(async () => {
        const c = await getQueueCounts();
        setCounts(c);
      }, 3000);
      getQueueCounts().then(setCounts);
      return () => clearInterval(interval);
    }
  }, [isOnline]);

  useEffect(() => {
    if (lastSyncedCount > 0) {
      setShowSuccess(true);
      const t = setTimeout(() => setShowSuccess(false), 5000);
      return () => clearTimeout(t);
    }
  }, [lastSyncedCount]);

  if (isOnline && !syncing && !showSuccess) return null;

  if (showSuccess && isOnline && !syncing) {
    return (
      <div className="fixed top-0 left-0 right-0 z-50 bg-green-600 text-white px-4 py-2 text-sm font-medium text-center">
        ✅ Synced {lastSyncedCount} records
      </div>
    );
  }

  if (syncing) {
    return (
      <div className="fixed top-0 left-0 right-0 z-50 bg-yellow-500 text-black px-4 py-2 text-sm font-medium text-center">
        Syncing offline data… ({counts.locations + counts.violations} records remaining)
      </div>
    );
  }

  return (
    <div className="fixed top-0 left-0 right-0 z-50 bg-yellow-400 text-black px-4 py-2 flex items-center justify-between text-sm font-medium">
      <span>
        ⚠️ Offline Mode | Queued: {counts.locations} pings, {counts.violations} violations
      </span>
      <button
        onClick={onSyncNow}
        className="ml-4 px-3 py-1 bg-black text-yellow-400 rounded text-xs font-bold"
      >
        Sync Now
      </button>
    </div>
  );
}
