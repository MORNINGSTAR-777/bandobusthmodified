/**
 * useNetworkStatus — detects online/offline state.
 * Listens to window online/offline events + pings /api/health every 15s
 * to confirm true server reachability (not just LAN).
 * When isOnline transitions false → true: triggers syncOfflineQueue().
 */
import { useState, useEffect, useCallback, useRef } from "react";

const BASE_URL = "";
const HEALTH_INTERVAL_MS = 15_000;
const LS_KEY = "network_status";

export interface NetworkStatus {
  isOnline: boolean;
  wasOffline: boolean;
}

export function useNetworkStatus(onReconnect?: () => void): NetworkStatus {
  const [isOnline, setIsOnline] = useState<boolean>(
    () => {
      const stored = localStorage.getItem(LS_KEY);
      return stored ? stored === "true" : navigator.onLine;
    }
  );
  const [wasOffline, setWasOffline] = useState(false);
  const wasOfflineRef = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const checkHealth = useCallback(async () => {
    if (!navigator.onLine) {
      setIsOnline(false);
      localStorage.setItem(LS_KEY, "false");
      wasOfflineRef.current = true;
      setWasOffline(true);
      return;
    }
    try {
      const res = await fetch(`${BASE_URL}/api/health`, {
        method: "GET",
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        if (wasOfflineRef.current) {
          onReconnect?.();
          setWasOffline(true);
        }
        wasOfflineRef.current = false;
        setIsOnline(true);
        localStorage.setItem(LS_KEY, "true");
      } else {
        throw new Error("unhealthy");
      }
    } catch {
      setIsOnline(false);
      localStorage.setItem(LS_KEY, "false");
      wasOfflineRef.current = true;
      setWasOffline(true);
    }
  }, [onReconnect]);

  useEffect(() => {
    const handleOnline = () => checkHealth();
    const handleOffline = () => {
      setIsOnline(false);
      localStorage.setItem(LS_KEY, "false");
      wasOfflineRef.current = true;
      setWasOffline(true);
    };

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    // Initial check
    checkHealth();

    // Ping every 15 seconds
    intervalRef.current = setInterval(checkHealth, HEALTH_INTERVAL_MS);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [checkHealth]);

  return { isOnline, wasOffline };
}
