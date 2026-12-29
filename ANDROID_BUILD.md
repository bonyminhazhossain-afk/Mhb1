# Build an Android APK Locally (Capacitor + Android Studio)

This project is pre-configured with `capacitor.config.json` (`webDir: "dist"`, `appId: "com.dontstop.impossible"`).

## Prerequisites
- **Node.js 20+**
- **Android Studio** (includes JDK and Android SDK)

## Steps

1. Export/clone this repository to your computer and open a terminal inside the project folder.
2. Install dependencies and build the web app:
   ```bash
   npm install
   npm run build
   ```
3. Install Capacitor and generate the Android project:
   ```bash
   npm install @capacitor/core @capacitor/android
   npm install -D @capacitor/cli
   npx cap add android
   npx cap sync android
   ```
4. Open the Android project in Android Studio:
   ```bash
   npx cap open android
   ```
5. In Android Studio, wait for Gradle sync to finish, then click:
   **Build → Build Bundle(s) / APK(s) → Build APK(s)**
6. Your APK will be saved at:
   `android/app/build/outputs/apk/debug/app-debug.apk`

## Optional: Custom Launcher Icon & Fullscreen
- You can use `public/pwa-512x512.png` in Android Studio's **Resource Manager → Image Asset** to update the launcher icon.
- For a Google Play release build, use **Build → Generate Signed Bundle / APK** and choose **Android App Bundle (.aab)** or **APK**.
- Note: For Google Sign-In on Android WebView / Capacitor, register your app's SHA-1 fingerprint and domain in your Firebase project settings.
