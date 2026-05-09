/**
 * useDeviceGuard — enforces desktop-only access for ADMIN role.
 * Admin panel requires ≥1024px. Initializes from current window size (no flash).
 */
import { useState, useEffect } from "react";

export function useDeviceGuard(role: string | null): boolean {
  const [isAllowed, setIsAllowed] = useState<boolean>(() => {
    // Initialize synchronously from current window width — no flash/flicker
    if (role === "ADMIN") {
      return typeof window !== "undefined" ? window.innerWidth >= 1024 : true;
    }
    return true;
  });

  useEffect(() => {
    const check = () => {
      if (role === "ADMIN") {
        setIsAllowed(window.innerWidth >= 1024);
      } else {
        setIsAllowed(true);
      }
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, [role]);

  return isAllowed;
}
