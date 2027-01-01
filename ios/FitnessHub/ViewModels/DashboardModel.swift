import Foundation
import Combine

@MainActor
final class DashboardModel: ObservableObject {
    @Published private(set) var month = MonthWindow(containing: Date())
    @Published private(set) var selectedDay = MonthWindow.dayKey()
    @Published private(set) var data = DashboardSnapshot()
    @Published private(set) var isBusy = false
    @Published private(set) var hasLoaded = false
    @Published var errorMessage: String?
    private let userID: UUID
    private let repository: any ActivityRepository

    init(userID: UUID, repository: any ActivityRepository) {
        self.userID = userID
        self.repository = repository
    }

    func selectDay(_ day: String) {
        guard month.days.contains(day) else { return }
        selectedDay = day
    }

    func refresh() async {
        guard !isBusy else { return }
        isBusy = true
        defer { isBusy = false }
        do {
            try await reload()
        } catch is CancellationError {
            return
        } catch {
            if !Task.isCancelled { errorMessage = "Daten konnten nicht geladen werden. Prüfe deine Verbindung und versuche es erneut." }
        }
    }

    private func reload() async throws {
        let newData = try await repository.load(userID: userID, month: month)
        try Task.checkCancellation()
        data = newData
        hasLoaded = true
        errorMessage = nil
    }

    func changeMonth(_ offset: Int) async {
        guard !isBusy else { return }
        let newMonth = month.shifted(offset)
        guard newMonth.first <= MonthWindow(containing: Date()).first else { return }
        month = newMonth
        selectedDay = newMonth.days.contains(MonthWindow.dayKey()) ? MonthWindow.dayKey() : newMonth.first
        data = DashboardSnapshot()
        hasLoaded = false
        await refresh()
    }

    func goToday() async {
        guard !isBusy else { return }
        let today = MonthWindow.dayKey()
        if month.days.contains(today) { selectedDay = today; return }
        month = MonthWindow(containing: Date())
        selectedDay = today
        data = DashboardSnapshot()
        hasLoaded = false
        await refresh()
    }

    func toggle(_ activity: Activity, day: String) async {
        guard month.days.contains(day), day <= MonthWindow.dayKey(), hasLoaded else { return }
        let done = !data.hasCheckin(activity.id, day)
        await mutate {
            try await self.repository.setCheckin(userID: self.userID, activityID: activity.id, day: day, done: done)
        }
    }

    func save(id: UUID, existing: Bool, draft: ActivityDraft) async -> Bool {
        guard draft.isValid else { return false }
        return await mutate {
            if existing {
                try await self.repository.update(userID: self.userID, id: id, draft: draft)
            } else {
                try await self.repository.create(userID: self.userID, id: id, draft: draft)
            }
        }
    }

    func delete(_ activity: Activity) async {
        await mutate { try await self.repository.delete(userID: self.userID, id: activity.id) }
    }

    @discardableResult
    private func mutate(_ operation: () async throws -> Void) async -> Bool {
        guard !isBusy, hasLoaded else { return false }
        isBusy = true
        defer { isBusy = false }
        errorMessage = nil
        do {
            try await operation()
        } catch {
            if !Task.isCancelled { errorMessage = "Speicherung nicht bestätigt. Bitte aktualisieren, bevor du es erneut versuchst." }
            return false
        }
        // The write succeeded. Don't retry a confirmed write if only refresh fails.
        do { try await reload() }
        catch { if !Task.isCancelled { errorMessage = "Gespeichert, aber die Aktualisierung ist fehlgeschlagen. Bitte neu laden."; hasLoaded = false } }
        return true
    }
}
