# Building the Ping Android APK (True Background Listening)

Web browsers block microphone access once a tab is fully closed. Use this Capacitor Android wrapper to build an installable APK with a persistent **Foreground Service** (`microphone|location`) that keeps listening even when the app is minimized or the screen is off.

## 1. Install Capacitor & Add Android Platform

Run in PowerShell inside `echo-sos/`:

```powershell
cd "c:\Users\GOKUL KRISHNA\Desktop\Hackathons\hack-mas\echo-sos"
npm install @capacitor/core @capacitor/cli @capacitor/android
npm run build
npx cap add android
npx cap sync android
```

## 2. Copy the Native Background Service Files

Copy the two Kotlin files from `android-native/` into the generated Android project:

```powershell
Copy-Item "android-native\PingForegroundService.kt" "android\app\src\main\java\app\ping\sos\PingForegroundService.kt"
Copy-Item "android-native\PingBootReceiver.kt" "android\app\src\main\java\app\ping\sos\PingBootReceiver.kt"
```

Then merge the `<uses-permission>`, `<service>`, and `<receiver>` entries from `android-native\AndroidManifest.permissions.xml` into `android\app\src\main\AndroidManifest.xml`.

## 3. Open in Android Studio & Build APK

```powershell
npx cap open android
```

In Android Studio:
1. Wait for Gradle sync to complete.
2. Go to **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
3. Install the generated APK on your Android phone.
4. On first launch, grant **Microphone**, **Exact Location**, and **Notifications**, and set **Battery → Unrestricted** so Android never kills `PingForegroundService`.
