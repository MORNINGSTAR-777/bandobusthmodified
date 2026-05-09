// Firebase Cloud Messaging Service Worker
// Handles background push notifications for Smart Bandobust

importScripts("https://www.gstatic.com/firebasejs/10.14.0/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.0/firebase-messaging-compat.js");

// Firebase config is injected at runtime via postMessage from the app
// (keeps API keys out of the SW file)
let messaging = null;

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "FIREBASE_CONFIG") {
    if (!messaging) {
      firebase.initializeApp(event.data.config);
      messaging = firebase.messaging();

      messaging.onBackgroundMessage((payload) => {
        const { title, body, icon } = payload.notification || {};
        self.registration.showNotification(title || "Smart Bandobust Alert", {
          body: body || "",
          icon: icon || "/logo.png",
          badge: "/logo.png",
          tag: payload.data?.alert_type || "bandobust-alert",
          data: payload.data || {},
          requireInteraction: payload.data?.priority === "CRITICAL",
        });
      });
    }
  }
});

// Notification click — focus or open the app
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (client.url.includes(self.location.origin) && "focus" in client) {
            return client.focus();
          }
        }
        return clients.openWindow("/");
      }),
  );
});
