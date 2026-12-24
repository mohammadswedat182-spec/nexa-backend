# NEXA CONTROL

Arabic-first Android voice assistant.

## Included
- Arabic (Jordan) speech input and Arabic spoken responses.
- Quick launch buttons for YouTube, Facebook, Google, Maps, Camera, Wi-Fi settings, Bluetooth settings, and Home Assistant.
- Voice commands for opening supported apps/settings and searching Google.
- Opens installed apps when available and falls back to their web pages where configured.
- Requests microphone permission only when the voice feature is used.

## Important
This release automates supported app launches and Android settings screens. It does not silently toggle protected system settings, make calls, or control smart-home devices by itself. Home Assistant device control requires the Home Assistant app/server to be configured by the device owner.

## Build
Use Android Studio or run `gradle assembleDebug` from this directory with JDK 17 and Gradle 8.9. GitHub Actions builds the debug APK on every change under `nexa-control/`.

Minimum Android version: Android 8.0 (API 26).
