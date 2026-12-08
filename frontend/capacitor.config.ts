import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.getfit.app",
  appName: "GetFit",
  webDir: "dist",
  server: {
    // Serves the bundled web app on https://localhost inside Android WebView
    // so Camera (Barcode Scanner & MediaPipe Pose) and IndexedDB run in a secure context.
    androidScheme: "https",
    cleartext: true,
  },
  android: {
    // Allows local dev HTTP API calls (e.g. http://10.0.2.2:8000) from the https://localhost WebView.
    allowMixedContent: true,
  },
};

export default config;
