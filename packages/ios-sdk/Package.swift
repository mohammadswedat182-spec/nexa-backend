// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "NexaSDK",
    platforms: [.iOS(.v15), .macOS(.v12)],
    products: [.library(name: "NexaSDK", targets: ["NexaSDK"])],
    targets: [.target(name: "NexaSDK", path: "Sources/NexaSDK")]
)
