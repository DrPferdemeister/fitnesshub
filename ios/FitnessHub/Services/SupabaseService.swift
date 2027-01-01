import Foundation
import Supabase

// The same public project configuration as the web frontend. No secret/service-role key.
enum FitnessHubBackend {
    static let projectURL = URL(string: "https://hdfvlmpezskekxbzeble.supabase.co")!
    static let publishableKey = "sb_publishable_CB2QJyfl7z8xZ-6tcUmjkQ_ZIH0hpAM"
    static let webURL = URL(string: "https://drpferdemeister.github.io/fitnesshub/")!
    // supabase-swift's default local storage on iOS is Keychain.
    static let client: SupabaseClient = {
        let config = URLSessionConfiguration.ephemeral
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        return SupabaseClient(supabaseURL: projectURL, supabaseKey: publishableKey,
                              options: SupabaseClientOptions(global: .init(session: URLSession(configuration: config))))
    }()
}

struct ActivityPayload: Encodable, Sendable {
    let name: String
    let color: String
}

struct ActivityInsert: Encodable, Sendable {
    let id: UUID
    let user_id: UUID
    let name: String
    let color: String
}

struct CheckinInsert: Encodable, Sendable {
    let activity_id: UUID
    let user_id: UUID
    let day: String
}

protocol ActivityRepository: Sendable {
    func load(userID: UUID, month: MonthWindow) async throws -> DashboardSnapshot
    func create(userID: UUID, id: UUID, draft: ActivityDraft) async throws
    func update(userID: UUID, id: UUID, draft: ActivityDraft) async throws
    func delete(userID: UUID, id: UUID) async throws
    func setCheckin(userID: UUID, activityID: UUID, day: String, done: Bool) async throws
}

struct SupabaseActivityRepository: ActivityRepository {
    let client: SupabaseClient
    private let pageSize = 500

    private func assertUser(_ id: UUID) async throws {
        let active = try await client.auth.session.user.id
        guard active == id else { throw RepositoryError.sessionChanged }
    }

    func load(userID: UUID, month: MonthWindow) async throws -> DashboardSnapshot {
        try await assertUser(userID)
        async let activities = fetchActivities(userID)
        async let checkins = fetchCheckins(userID, month)
        async let workouts = fetchWorkouts(userID, month)
        let (a, c, w) = try await (activities, checkins, workouts)
        let result = DashboardSnapshot(activities: a, checkins: Set(c), workouts: w)
        try await assertUser(userID)
        return result
    }

    private func fetchActivities(_ user: UUID) async throws -> [Activity] {
        var result: [Activity] = []
        while true {
            try Task.checkCancellation()
            let page: [Activity] = try await client.from("fh_personal_activities")
                .select("id,name,color").eq("user_id", value: user)
                .order("created_at", ascending: true).order("id", ascending: true)
                .range(from: result.count, to: result.count + pageSize - 1).execute().value
            result += page
            if page.isEmpty { return result }
        }
    }

    private func fetchCheckins(_ user: UUID, _ month: MonthWindow) async throws -> [Checkin] {
        var result: [Checkin] = []
        while true {
            try Task.checkCancellation()
            let page: [Checkin] = try await client.from("fh_checkins")
                .select("activity_id,day").eq("user_id", value: user)
                .gte("day", value: month.first).lte("day", value: month.last)
                .order("day", ascending: true).order("activity_id", ascending: true)
                .range(from: result.count, to: result.count + pageSize - 1).execute().value
            result += page
            if page.isEmpty { return result }
        }
    }

    private func fetchWorkouts(_ user: UUID, _ month: MonthWindow) async throws -> [WorkoutSummary] {
        var result: [WorkoutSummary] = []
        while true {
            try Task.checkCancellation()
            let page: [WorkoutSummary] = try await client.from("fh_workouts")
                .select("id,day,minutes").eq("user_id", value: user)
                .gte("day", value: month.first).lte("day", value: month.last)
                .order("day", ascending: true).order("id", ascending: true)
                .range(from: result.count, to: result.count + pageSize - 1).execute().value
            result += page
            if page.isEmpty { return result }
        }
    }

    func create(userID: UUID, id: UUID, draft: ActivityDraft) async throws {
        try await assertUser(userID)
        guard draft.isValid else { throw RepositoryError.invalidDraft }
        // Stable id for retries; a duplicate INSERT must not overwrite an existing activity.
        try await client.from("fh_personal_activities")
            .upsert(ActivityInsert(id: id, user_id: userID, name: draft.normalizedName, color: draft.color),
                    onConflict: "id", ignoreDuplicates: true).execute()
    }

    func update(userID: UUID, id: UUID, draft: ActivityDraft) async throws {
        try await assertUser(userID)
        guard draft.isValid else { throw RepositoryError.invalidDraft }
        let rows: [Activity] = try await client.from("fh_personal_activities")
            .update(ActivityPayload(name: draft.normalizedName, color: draft.color))
            .eq("id", value: id).eq("user_id", value: userID)
            .select("id,name,color").execute().value
        guard rows.count == 1 else { throw RepositoryError.notFound }
    }

    func delete(userID: UUID, id: UUID) async throws {
        try await assertUser(userID)
        try await client.from("fh_personal_activities").delete()
            .eq("id", value: id).eq("user_id", value: userID).execute()
    }

    func setCheckin(userID: UUID, activityID: UUID, day: String, done: Bool) async throws {
        try await assertUser(userID)
        if done {
            // fh_checkins is immutable; UPDATE is intentionally denied by the database.
            try await client.from("fh_checkins")
                .upsert(CheckinInsert(activity_id: activityID, user_id: userID, day: day),
                        onConflict: "activity_id,day", ignoreDuplicates: true).execute()
        } else {
            try await client.from("fh_checkins").delete()
                .eq("activity_id", value: activityID).eq("day", value: day)
                .eq("user_id", value: userID).execute()
        }
    }
}

enum RepositoryError: LocalizedError {
    case sessionChanged, invalidDraft, notFound
    var errorDescription: String? {
        switch self {
        case .sessionChanged: "Die Sitzung hat sich geändert. Bitte erneut anmelden."
        case .invalidDraft: "Bitte einen gültigen Namen und eine gültige Farbe wählen."
        case .notFound: "Die Aktivität wurde möglicherweise auf einem anderen Gerät gelöscht."
        }
    }
}
