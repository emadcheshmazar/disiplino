import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.disiplino",
  appName: "دیسیپلینو",
  webDir: "out",
  server: {
    androidScheme: "https",
  },
  plugins: {
    // Native HTTP bypasses WebView CORS so the APK can call disciplino.ir
    // even before Capacitor origins are added to server CORS.
    CapacitorHttp: {
      enabled: true,
    },
    PushNotifications: {
      presentationOptions: ["badge", "sound", "alert"],
    },
  },
};

export default config;
