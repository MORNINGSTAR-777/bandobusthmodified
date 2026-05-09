import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.appolice.bandobust",
  appName: "Smart Bandobust",
  webDir: "dist",
  server: {
    androidScheme: "https",
  },
  plugins: {
    // Background geolocation foreground-service notification (Android)
    BackgroundGeolocation: {
      notificationTitle: "Smart Bandobust",
      notificationText: "Location tracking active for duty monitoring",
      notificationIconColor: "#1a56db",
      distanceFilter: 25,
      stopOnTerminate: false,
      startOnBoot: false,
      debug: false,
    },
    // Geolocation permission prompts
    Geolocation: {
      // no extra config needed
    },
  },
};

export default config;
