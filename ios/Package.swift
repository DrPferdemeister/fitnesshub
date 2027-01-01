// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "FitnessHubCore",
    platforms: [.macOS(.v13), .iOS(.v17)],
    products: [.library(name: "FitnessHubCore", targets: ["FitnessHubCore"])],
    targets: [
        .target(name: "FitnessHubCore", path: "FitnessHub/Models"),
        .testTarget(name: "FitnessHubCoreTests", dependencies: ["FitnessHubCore"])
    ]
)
