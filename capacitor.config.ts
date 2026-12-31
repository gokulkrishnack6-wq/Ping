/**
 * Capacitor configuration for building the installable Ping Android APK.
 * Install packages first with:
 *   npm install @capacitor/core @capacitor/cli @capacitor/android
 *   npx cap add android
 */
const config = {
  appId: 'app.ping.sos',
  appName: 'Ping',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    backgroundColor: '#F8F7F6',
  },
};

export default config;
