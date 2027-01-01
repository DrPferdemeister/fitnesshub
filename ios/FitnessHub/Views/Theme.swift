import SwiftUI

enum HubTheme {
    static let background = Color(red: 0.051, green: 0.067, blue: 0.09)
    static let panel = Color(red: 0.086, green: 0.106, blue: 0.133)
    static let border = Color(red: 0.188, green: 0.212, blue: 0.239)
    static let emptyCell = Color(red: 0.129, green: 0.161, blue: 0.196)
    static let accent = Color(red: 0.247, green: 0.725, blue: 0.314)
    static let secondary = Color(red: 0.62, green: 0.65, blue: 0.7)

    static func color(_ hex: String) -> Color {
        guard hex.count == 7, hex.hasPrefix("#"), let rgb = UInt64(hex.dropFirst(), radix: 16) else { return accent }
        return Color(red: Double((rgb >> 16) & 255) / 255,
                     green: Double((rgb >> 8) & 255) / 255,
                     blue: Double(rgb & 255) / 255)
    }
}

struct Panel<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 12) { content }
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(HubTheme.panel, in: RoundedRectangle(cornerRadius: 16))
            .overlay { RoundedRectangle(cornerRadius: 16).stroke(HubTheme.border, lineWidth: 1) }
    }
}

struct HubLogo: View {
    var body: some View {
        HStack(spacing: 10) {
            Image(systemName: "waveform.path.ecg")
                .font(.title2.bold())
                .foregroundStyle(HubTheme.accent)
                .frame(width: 42, height: 42)
                .background(HubTheme.panel, in: RoundedRectangle(cornerRadius: 12))
            Text("fitness") + Text("hub").foregroundColor(HubTheme.accent)
        }
        .font(.title.bold())
        .accessibilityLabel("FitnessHub")
    }
}
