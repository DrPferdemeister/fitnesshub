import Foundation
import XCTest
@testable import FitnessHubCore

final class ModelTests: XCTestCase {
    let berlin = TimeZone(identifier: "Europe/Berlin")!
    func testCalendarLocalDateAndLeapYear() {
        let date = ISO8601DateFormatter().date(from: "2024-02-29T23:15:00Z")!
        XCTAssertEqual(MonthWindow.dayKey(date, timeZone: berlin), "2024-03-01")
        let march = MonthWindow(containing: date, timeZone: berlin)
        XCTAssertEqual(march.days.count, 31)
        XCTAssertEqual(march.first, "2024-03-01")
        XCTAssertEqual(march.last, "2024-03-31")
        let feb = march.shifted(-1, timeZone: berlin)
        XCTAssertEqual(feb.days.count, 29)
        XCTAssertEqual(feb.last, "2024-02-29")
        XCTAssertEqual(feb.shifted(-2, timeZone: berlin).first, "2023-12-01")
    }
    func testDraftValidationAndTrimming() {
        XCTAssertTrue(ActivityDraft(name: " Dehnen ", color: "#3FB950").isValid)
        XCTAssertEqual(ActivityDraft(name: " Dehnen ", color: "#3FB950").normalizedName, "Dehnen")
        XCTAssertFalse(ActivityDraft(name: "  ", color: "#ABCDEF").isValid)
        XCTAssertFalse(ActivityDraft(name: String(repeating: "a", count: 101), color: "#ABCDEF").isValid)
        XCTAssertFalse(ActivityDraft(name: "Sport", color: "red").isValid)
    }
    func testUniqueCheckinsAndWorkoutTotals() {
        let habit = Activity(id: UUID(), name: "Lesen", color: "#3FB950")
        let first = Checkin(activityID: habit.id, day: "2026-12-28")
        let second = Checkin(activityID: habit.id, day: "2026-12-29")
        let snapshot = DashboardSnapshot(activities: [habit], checkins: Set([first, first, second]),
            workouts: [.init(id: UUID(), day: "2026-12-29", minutes: 25),
                       .init(id: UUID(), day: "2026-12-30", minutes: 45)])
        XCTAssertEqual(snapshot.completed("2026-12-28"), 1)
        XCTAssertTrue(snapshot.hasCheckin(habit.id, "2026-12-29"))
        XCTAssertFalse(snapshot.hasCheckin(habit.id, "2026-12-30"))
        XCTAssertEqual(snapshot.activeDays, 3)
        XCTAssertEqual(snapshot.trainingMinutes, 70)
        XCTAssertEqual(snapshot.workoutsOn("2026-12-29").count, 1)
    }
    func testCheckinDecodingSnakeCase() throws {
        let id = UUID()
        let input = "{\"activity_id\":\"\(id.uuidString)\",\"day\":\"2026-12-29\"}"
        let row = try JSONDecoder().decode(Checkin.self, from: Data(input.utf8))
        XCTAssertEqual(row.activityID, id)
        XCTAssertEqual(row.day, "2026-12-29")
    }
}
