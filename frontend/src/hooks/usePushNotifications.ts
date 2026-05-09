/**
 * usePushNotifications — registers for push notifications and saves FCM token.
 *
 * Android (Capacitor native): uses @capacitor/push-notifications
 *   → relies on google-services.json already in the Android project
 *
 * Web (browser): uses Firebase Web SDK getToken()
 *   → requires VITE_FIREBASE_VAPID_KEY env var
 *
 * Call once after login (in App.tsx useEffect or inside each dashboard).
 */
import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { useAuthStore } from "@/store/auth";

export function usePushNotifications() {
  const { isAuthenticated, updateFcmToken } = useAuthStore();

  useEffect(() => {
    if (!isAuthenticated) return;

    if (Capacitor.isNativePlatform()) {
      // ── Android native FCM via Capacitor ──────────────────────────────────
      initCapacitorPush(updateFcmToken);
    } else {
      // ── Web browser FCM via Firebase Web SDK ──────────────────────────────
      initWebPush(updateFcmToken);
    }
  }, [isAuthenticated, updateFcmToken]);
}

// ── Capacitor (Android) ───────────────────────────────────────────────────────
async function initCapacitorPush(updateFcmToken: (t: string) => Promise<void>) {
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");

    // Request permission
    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== "granted") return;

    // Register with FCM
    await PushNotifications.register();

    // Token received — send to backend
    await PushNotifications.addListener("registration", async (token) => {
      await updateFcmToken(token.value);
    });

    // Notification received while app is in foreground — show in-app alert
    await PushNotifications.addListener("pushNotificationReceived", (notification) => {
      const title = notification.title || "Smart Bandobust";
      const body  = notification.body  || "";
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification(title, { body, icon: "/logo.png" });
      }
    });

    // Notification tapped — can navigate if needed
    await PushNotifications.addListener("pushNotificationActionPerformed", (_action) => {
      // Future: navigate based on action.notification.data.alert_type
    });
  } catch (e) {
    console.warn("Capacitor push init failed:", e);
  }
}

// ── Web browser (Firebase Web SDK) ────────────────────────────────────────────
async function initWebPush(updateFcmToken: (t: string) => Promise<void>) {
  try {
    if (!("Notification" in window)) return;

    const permission = await Notification.requestPermission();
    if (permission !== "granted") return;

    const { initializeApp, getApps } = await import("firebase/app");
    const { getMessaging, getToken, onMessage } = await import("firebase/messaging");

    // Firebase web config — values from google-services.json / Firebase console
    const firebaseConfig = {
      apiKey:            "AIzaSyDpeCtDlLhTQnaiTUqRFBHYlq4DKuJonGo",
      authDomain:        "atp-notifications-2c32b.firebaseapp.com",
      projectId:         "atp-notifications-2c32b",
      storageBucket:     "atp-notifications-2c32b.firebasestorage.app",
      messagingSenderId: "360545505209",
      appId:             import.meta.env.VITE_FIREBASE_APP_ID || "",
    };

    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    const messaging = getMessaging(app);

    // Register service worker
    const swReg = await navigator.serviceWorker.register("/firebase-messaging-sw.js");

    // Send config to service worker
    swReg.active?.postMessage({ type: "FIREBASE_CONFIG", config: firebaseConfig });

    const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY;
    if (!vapidKey) {
      console.warn("VITE_FIREBASE_VAPID_KEY not set — web push token skipped");
      return;
    }

    const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: swReg });
    if (token) {
      await updateFcmToken(token);
    }

    // Foreground message handler
    onMessage(messaging, (payload) => {
      const title = payload.notification?.title || "Smart Bandobust";
      const body  = payload.notification?.body  || "";
      new Notification(title, { body, icon: "/logo.png" });
    });
  } catch (e) {
    console.warn("Web push init failed:", e);
  }
}
