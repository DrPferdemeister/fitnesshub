import Foundation
import Combine
import Supabase

@MainActor
final class AppSession: ObservableObject {
    enum Phase: Equatable {
        case restoring, signedOut, signedIn(Account), locked
    }

    @Published private(set) var phase: Phase = .restoring
    @Published private(set) var isBusy = false
    @Published var errorMessage: String?
    @Published private(set) var announcement = ""
    private let client: SupabaseClient
    private let defaults: UserDefaults
    private var lastActivity = Date()
    private var lastPersistedActivity = Date.distantPast
    private var currentAccount: Account?
    private var finishingSignOut = false
    private let idleSeconds: TimeInterval = 30 * 60

    init(client: SupabaseClient, defaults: UserDefaults = .standard) {
        self.client = client
        self.defaults = defaults
    }

    // Only the timestamp is persisted in UserDefaults, never passwords or tokens.
    private func key(_ user: UUID) -> String { "fitnesshub.lastInteraction." + user.uuidString }

    func observe() async {
        for await (event, storedSession) in await client.auth.authStateChanges {
            if Task.isCancelled { break }
            switch event {
            case .initialSession:
                guard phase == .restoring else { continue }
                if storedSession == nil {
                    phase = .signedOut
                } else {
                    do {
                        let session = try await client.auth.session
                        await accept(session, restoring: true)
                    } catch {
                        // Never expose private data with an unverifiable session.
                        phase = .locked
                        errorMessage = "Sitzung konnte nicht bestätigt werden. Melde dich erneut an."
                    }
                }
            case .signedOut:
                if !finishingSignOut { clearAccount() }
            default:
                break
            }
        }
    }

    func signIn(email: String, password: String) async {
        guard phase == .signedOut, !isBusy else { return }
        isBusy = true
        errorMessage = nil
        defer { isBusy = false }
        do {
            let session = try await client.auth.signIn(email: email.trimmingCharacters(in: .whitespacesAndNewlines),
                                                       password: password)
            await accept(session, restoring: false)
        } catch {
            // Authentication failures are deliberately not echoed verbatim.
            errorMessage = "Anmeldung fehlgeschlagen. Prüfe E-Mail, Passwort und Internetverbindung."
        }
    }

    private func accept(_ session: Session, restoring: Bool) async {
        let account = Account(id: session.user.id, email: session.user.email ?? "")
        currentAccount = account
        let now = Date()
        if restoring, let previous = defaults.object(forKey: key(account.id)) as? Date {
            lastActivity = previous
            if now.timeIntervalSince(previous) >= idleSeconds || previous > now {
                phase = .locked
                await signOut()
                return
            }
        } else {
            lastActivity = now
        }
        // Persist only non-sensitive interaction time. The SDK manages session tokens in Keychain.
        defaults.set(lastActivity, forKey: key(account.id))
        lastPersistedActivity = lastActivity
        phase = .signedIn(account)
    }

    func interact() {
        guard case .signedIn(let account) = phase else { return }
        let now = Date()
        // Do not let an interaction resurrect an expired session.
        guard now.timeIntervalSince(lastActivity) < idleSeconds, now >= lastActivity else {
            Task { await checkIdle() }
            return
        }
        lastActivity = now
        if now.timeIntervalSince(lastPersistedActivity) >= 5 {
            defaults.set(now, forKey: key(account.id))
            lastPersistedActivity = now
        }
    }

    func persistInteraction() {
        if let account = currentAccount, case .signedIn = phase {
            defaults.set(lastActivity, forKey: key(account.id))
        }
    }

    func checkIdle() async {
        guard case .signedIn = phase else { return }
        let elapsed = Date().timeIntervalSince(lastActivity)
        if elapsed >= idleSeconds || elapsed < 0 {
            await signOut()
        }
    }

    func signOut() async {
        guard !finishingSignOut else { return }
        finishingSignOut = true
        phase = .locked
        if let account = currentAccount {
            defaults.set(Date.distantPast, forKey: key(account.id))
        }
        announcement = ""
        errorMessage = nil
        defer { finishingSignOut = false }
        do {
            // Local scope preserves your web session and other devices.
            try await client.auth.signOut(scope: .local)
            clearAccount()
        } catch {
            // The locked view never shows private content, even on a network failure.
            errorMessage = "Abmeldung noch nicht bestätigt. Bitte erneut versuchen."
        }
    }

    private func clearAccount() {
        currentAccount = nil
        announcement = ""
        errorMessage = nil
        phase = .signedOut
    }

    func refreshAnnouncement(for account: Account) async {
        struct Settings: Decodable { let announcement: String }
        do {
            let result: Settings = try await client.from("fh_app_settings")
                .select("announcement").eq("id", value: 1).single().execute().value
            guard phase == .signedIn(account), !Task.isCancelled else { return }
            announcement = result.announcement
        } catch { /* Optional, non-sensitive banner. Never blocks the dashboard. */ }
    }
}
