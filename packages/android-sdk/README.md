# Nexa Android SDK

Android Kotlin client source for Nexa Backend.

## Add to an Android project

Include this directory as a Gradle module, then add:

```kotlin
implementation(project(":nexa-android-sdk"))
```

The module requires Android Gradle Plugin 8.7+, Kotlin 2.0+, minSdk 23+, OkHttp 4.12 and kotlinx-coroutines.

## Example

```kotlin
val nexa = NexaClient("https://api.example.com/api/v1")
val session = nexa.login("person@example.com", "your-password")
nexa.accessToken = session.accessToken
val projects = nexa.projects()
val records = nexa.listDocuments(projects.first().id, "profiles")
```

The client keeps tokens only in memory. Persist refresh tokens only through platform-protected storage (Android Keystore-backed encryption); never put administrative keys in an app. Use HTTPS in production. Current Android SDK covers authentication, profile, projects and core database operations, plus file upload.
