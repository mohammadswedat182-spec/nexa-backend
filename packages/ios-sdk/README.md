# Nexa iOS SDK

Swift Package for iOS 15+ using URLSession and Swift concurrency.

Add this package in Xcode using the repository URL and select the `packages/ios-sdk` directory when using a local checkout (or copy this Swift package into its own repository for direct Swift Package Manager URL integration).

## Example

```swift
let api = NexaClient(baseURL: URL(string: "https://api.example.com/api/v1")!)
let session = try await api.login(email: "person@example.com", password: "your-password")
api.accessToken = session.accessToken
let projects = try await api.projects()
```

Tokens are held in memory only. Use Keychain for refresh-token storage in an application, HTTPS in production, and never embed administrative credentials.
