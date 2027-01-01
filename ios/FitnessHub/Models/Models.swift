import Foundation

struct Activity: Codable, Identifiable, Hashable, Sendable {
    let id: UUID
    let name: String
    let color: String
}

struct Checkin: Codable, Hashable, Sendable {
    let activityID: UUID
    let day: String
    enum CodingKeys: String, CodingKey {
        case activityID = "activity_id"
        case day
    }
}

struct WorkoutSummary: Codable, Sendable {
    let id: UUID
    let day: String
    let minutes: Int
}

struct Account: Equatable, Sendable {
    let id: UUID
    let email: String
}

struct ActivityDraft: Equatable, Sendable {
    var name: String
    var color: String
    var normalizedName: String { name.trimmingCharacters(in: .whitespacesAndNewlines) }
    var isValid: Bool {
        !normalizedName.isEmpty && normalizedName.unicodeScalars.count <= 100
        && color.range(of: "^#[0-9a-fA-F]{6}$", options: .regularExpression) != nil
    }
    static let palette = ["#3FB950", "#58A6FF", "#D29922", "#DB61A2", "#A371F7", "#F85149", "#39C5CF", "#8B949E"]
}

// Database 'date' values use local calendar days, not UTC timestamps.
struct MonthWindow: Equatable, Sendable {
    let start: Date
    let days: [String]
    let title: String
    var first: String { days.first ?? "" }
    var last: String { days.last ?? "" }

    init(containing date: Date, timeZone: TimeZone = .current) {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        start = calendar.dateInterval(of: .month, for: date)?.start ?? date
        let count = calendar.range(of: .day, in: .month, for: start)?.count ?? 1
        days = (0..<count).compactMap { offset in
            calendar.date(byAdding: .day, value: offset, to: start).map {
                Self.dayKey($0, timeZone: timeZone)
            }
        }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "de_DE")
        formatter.timeZone = timeZone
        formatter.calendar = calendar
        formatter.dateFormat = "LLLL yyyy"
        title = formatter.string(from: start)
    }

    func shifted(_ offset: Int, timeZone: TimeZone = .current) -> MonthWindow {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        return MonthWindow(containing: calendar.date(byAdding: .month, value: offset, to: start) ?? start,
                           timeZone: timeZone)
    }

    static func dayKey(_ date: Date = Date(), timeZone: TimeZone = .current) -> String {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = timeZone
        let parts = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", parts.year ?? 0, parts.month ?? 0, parts.day ?? 0)
    }
}

struct DashboardSnapshot: Sendable {
    var activities: [Activity] = []
    var checkins: Set<Checkin> = []
    var workouts: [WorkoutSummary] = []

    func completed(_ day: String) -> Int {
        let ids = Set(activities.map(\.id))
        return checkins.filter { $0.day == day && ids.contains($0.activityID) }.count
    }

    func hasCheckin(_ activity: UUID, _ day: String) -> Bool {
        checkins.contains(Checkin(activityID: activity, day: day))
    }

    func workoutsOn(_ day: String) -> [WorkoutSummary] {
        workouts.filter { $0.day == day }
    }

    var activeDays: Int {
        Set(checkins.map(\.day)).union(workouts.map(\.day)).count
    }

    var trainingMinutes: Int { workouts.reduce(0) { $0 + $1.minutes } }
}
