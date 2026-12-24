# NEXA CONTROL

An Arabic-first Android voice assistant starter app.

## Features
- Arabic speech recognition and spoken responses.
- Opens supported apps and websites using Android intents.
- Opens Home Assistant when installed; smart-home control itself requires a configured, authorized integration.
- No passwords or API tokens are stored in source code.

## Build
Open this folder in Android Studio, or run `gradle assembleDebug` with Gradle 8.9 and JDK 17.

The GitHub Actions workflow at `.github/workflows/build-nexa-control.yml` builds a debug APK and uploads it as an artifact.

## Requirements
Android 8.0 (API 26) or newer. Microphone permission is requested only when you tap the voice button.
