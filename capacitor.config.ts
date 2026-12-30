// Capacitor configuration for wrapping Zorvia Notes as a native Android APK
// Install @capacitor/core @capacitor/cli @capacitor/android when packaging native builds.
const config = {
  appId: "com.zorvia.notes",
  appName: "Zorvia Notes",
  webDir: "out",
  bundledWebRuntime: false,
  server: {
    url: "https://zorvia-notes.vercel.app",
    cleartext: false,
    androidScheme: "https",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: "#05030D",
      androidScaleType: "CENTER_CROP",
      showSpinner: false,
    },
    StatusBar: {
      style: "DARK",
      backgroundColor: "#05030D",
    },
  },
};

export default config;
